import hmac
import json
import os
import re
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Literal

import httpx
from fastapi import FastAPI, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

import engine
import flow
import local_inputs
import passport
from ecosystem import router as sofia_router
from examples import examples
from retrieval import retrieve

ROOT = Path(__file__).resolve().parent
DB = Path(os.environ.get("SOFIA_DB", ROOT / "center.db"))
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


@contextmanager
def db():
    con = sqlite3.connect(DB, timeout=10)
    try:
        with con:
            yield con
    finally:
        con.close()


with db() as con:
    con.execute(
        "create table if not exists records(id integer primary key, kind text, body text, created text)"
    )


def save(kind, data, con):
    now = datetime.now().astimezone().isoformat(timespec="microseconds")
    cur = con.execute(
        "insert into records(kind,body,created) values(?,?,?)",
        (kind, json.dumps(data, ensure_ascii=False), now),
    )
    return dict(data, id=cur.lastrowid, created=now)


def get(con, kind, i):
    row = con.execute("select body from records where id=? and kind=?", (i, kind)).fetchone()
    if not row:
        raise HTTPException(404, "Запись не найдена")
    return json.loads(row[0])


@app.middleware("http")
async def local(request: Request, call_next):
    if request.method == "POST" and (
        request.headers.get("content-type", "").split(";")[0]
        != ("multipart/form-data" if request.url.path == "/api/extract" else "application/json")
        or request.headers.get("origin") not in (None, "http://" + request.headers["host"])
    ):
        return JSONResponse({"detail": "Ожидается локальный JSON-запрос"}, 403)
    return await call_next(request)


@app.exception_handler(httpx.HTTPError)
async def offline(request, exc):
    return JSONResponse(
        {
            "detail": "Локальная модель не ответила. Проверьте Qwen (18089) или Gemma (18088) и повторите."
        },
        503,
    )


@app.exception_handler(ValueError)
async def bad_result(request, exc):
    return JSONResponse({"detail": str(exc)[:300]}, 422)


@app.get("/api/health")
def health():
    def up(client):
        try:
            return client.get("/health", timeout=2).is_success
        except httpx.HTTPError:
            return False

    return {
        "online": up(engine.client),
        "gemma": up(engine.gemma),
        "whisper": local_inputs.WHISPER.exists(),
    }


@app.get("/api/state")
def state():
    data = {
        "meetings": [],
        "changes": [],
        "events": [],
        "briefs": [],
        "maps": [],
        "checks": [],
        "prompts": [],
        "reports": [],
        "cases": [],
        "runs": [],
        "evaluations": [],
        "examples": examples,
        "a": engine.A,
        "b": engine.B,
    }
    with db() as con:
        con.execute("begin")
        if con.execute(
            "select 1 from sqlite_master where type='table' and name='evaluations'"
        ).fetchone():
            data["evaluations"] = [
                json.loads(row[0])
                for row in con.execute(
                    "select payload from evaluations where suite='inspector-v1' order by n"
                )
            ]
        for i, k, b, t in con.execute("select id,kind,body,created from records order by id desc"):
            data[k].append(dict(json.loads(b), id=i, created=t))
    reports = {r["id"]: r for r in data["reports"]}
    for m in data["maps"]:
        r = reports[m["origin"]]
        m["stale"] = m.get("revision", 0) != sum(x["status"] == "accepted" for x in r["issues"])
    data["passports"] = passport.build(data)
    for person in data["passports"]:
        person["preview"] = preview_key(person["root"])
    data["categories"] = passport.LABELS
    data["pulse"] = flow.timeline(data)
    return data


class Input(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class Profile(Input):
    name: str = Field(min_length=1, max_length=75)
    answer: str = Field(min_length=5, max_length=3500)
    report: str = Field(default="", max_length=240000)
    prompt_id: int | None = None
    meeting: int | None = None
    model: Literal["sofia-qwen", "sofia-gemma"] = "sofia-qwen"
    parent: int | None = None


class Start(Input):
    name: str = Field(min_length=1, max_length=75)


@app.post("/api/passports")
def start_passport(params: Start):
    with db() as con:
        return save("changes", {"action": "start", "name": params.name}, con)


def find_passport(data, key):
    p = next((p for p in data["passports"] if p["root"] == key), None)
    if not p:
        raise HTTPException(404, "Паспорт не найден.")
    return p


@app.post("/api/passports/{key}/change")
def change_passport(key: int, c: passport.Change):
    with db() as con:
        con.execute("begin immediate")
        data = state()
        p = find_passport(data, key)
        if c.meeting:
            m = get(con, "meetings", c.meeting)
            if m["root"] != key or c.text not in m["text"]:
                raise HTTPException(422, "Проверьте цитату и участника встречи.")
        return save("changes", passport.change(p, c), con)


class Publish(Input):
    revision: int


@app.post("/api/passports/{key}/publish")
def publish_passport(key: int, params: Publish):
    data = state()
    p = find_passport(data, key)
    if params.revision != p["revision"]:
        raise HTTPException(409, "Паспорт изменился. Обновите страницу.")
    if not 5 <= len(p["answer"]) <= 3500:
        raise HTTPException(422, "Для отчёта нужно от 5 до 3500 знаков в активных записях.")
    old = profile(p["latest"]) if p["latest"] else {}
    request = Profile(
        name=p["name"],
        answer=p["answer"],
        parent=p["latest"],
        model=old.get("model", engine.MODEL),
        prompt_id=old.get("prompt_id"),
    )
    return generate_report(request, p)


@app.post("/api/reports")
def create(p: Profile):
    return generate_report(p, None)


def generate_report(p, card):
    stats = {}
    with db() as con:
        parent = get(con, "reports", p.parent) if p.parent else {}
        if p.meeting and get(con, "meetings", p.meeting)["origin"] != p.parent:
            raise HTTPException(409, "Консультация относится к другой версии.")
        prompt = get(con, "prompts", p.prompt_id)["text"] if p.prompt_id else engine.B
    base = dict(parent, id=p.parent) if p.parent else None
    stats["sources"] = retrieve(
        state() if base else {}, base, p.answer, "studio", meeting=p.meeting
    )
    if card and not base:
        stats["sources"] = retrieve(state(), {"id": card["root"], "issues": []}, p.answer, "studio")
    report = p.report or engine.generate(p.answer, prompt, stats, p.model)
    lines = flow.chunks(report)
    if not lines:
        raise HTTPException(422, "В отчёте нет текста.")
    issues = flow.audit(p.answer, lines, stats)
    data = {
        "name": p.name,
        "answer": p.answer,
        "report": "\n".join(lines),
        "issues": issues,
        "stats": stats,
        "parent": p.parent,
        "model": p.model,
        "root": card["root"] if card else parent.get("root") or p.parent,
        "passport_revision": card["revision"] if card else None,
        "meeting": p.meeting,
        "prompt_id": p.prompt_id,
        "source": "Вставлен вручную"
        if p.report
        else ("Qwen3.5 · 9B" if p.model == engine.MODEL else "Gemma 3 · 4B"),
        "prompt": "" if p.report else prompt,
    }
    with db() as con:
        if card:
            con.execute("begin immediate")
            if find_passport(state(), card["root"])["revision"] != card["revision"]:
                raise HTTPException(409, "Во время расчёта паспорт изменился. Повторите расчёт.")
        return save("reports", data, con)


class Decision(Input):
    index: int
    action: Literal["accepted", "rejected"]
    fix: str = Field(default="", max_length=1500)
    excerpt: str = Field(default="", max_length=3500)
    expected: str = Field(default="", max_length=1500)


@app.post("/api/reports/{i}/review")
def review(i: int, d: Decision):
    with db() as con:
        con.execute("begin immediate")
        report = get(con, "reports", i)
        if not 0 <= d.index < len(report["issues"]):
            raise HTTPException(404, "Замечание не найдено")
        f = report["issues"][d.index]
        if f["status"] != "pending":
            raise HTTPException(409, "Решение уже принято. Обновите страницу.")
        if d.action == "accepted":
            if not d.fix or len(d.excerpt) < 5 or len(d.expected) < 5:
                raise HTTPException(422, "Заполните исправление, обезличенный ответ и критерий.")
            if any(
                re.search(r"@|\+?\d[\d ()-]{8,}\d", x) or report["name"].lower() in x.lower()
                for x in [d.excerpt, d.expected]
            ):
                raise HTTPException(422, "Уберите имя и контакты из тестового примера.")
            case = save(
                "cases",
                {
                    "answer": d.excerpt,
                    "expected": d.expected,
                    "category": f["kind"],
                    "origin": i,
                },
                con,
            )
            f.update(fix=d.fix, case=case["id"])
        f["status"] = d.action
        con.execute(
            "update records set body=? where id=?",
            (json.dumps(report, ensure_ascii=False), i),
        )
    return f


class Run(Input):
    case: int
    model_a: Literal["sofia-qwen", "sofia-gemma"] = "sofia-qwen"
    model_b: Literal["sofia-qwen", "sofia-gemma"] = "sofia-qwen"
    judge: Literal["sofia-qwen", "sofia-gemma"] = "sofia-qwen"
    planned: int = Field(default=1, ge=1, le=10000)
    a: str = Field(min_length=5, max_length=1200)
    b: str = Field(min_length=5, max_length=1200)
    batch: str = Field(max_length=60, min_length=1)


@app.post("/api/run")
def run(r: Run):
    if r.a == r.b and r.model_a == r.model_b:
        raise HTTPException(422, "Инструкции A и B должны отличаться.")
    with db() as con:
        case = get(con, "cases", r.case)

    def test(text, model):
        if model == r.judge == engine.MODEL:
            return engine.experiment(case, text)
        return engine.experiment(case, text, model, r.judge)

    a = test(r.a, r.model_a)
    b = test(r.b, r.model_b)
    with db() as con:
        return save("runs", dict(**r.model_dump(), left=a, right=b, model=r.model_a), con)


@app.post("/api/extract")
def extract(file: UploadFile):
    return local_inputs.extract(file)


class Meeting(Input):
    text: str = Field(min_length=3, max_length=15000)


class Event(Input):
    kind: Literal["step", "reply", "contact", "no_reply", "renewed", "left", "visit"]
    note: str = Field(default="", max_length=1500)
    brief: int | None = None


class Revision(Input):
    name: str = Field(min_length=1, max_length=65)
    text: str = Field(min_length=5, max_length=1200)


class Brief(Input):
    demo: bool = False


def profile(i):
    with db() as con:
        return dict(get(con, "reports", i), id=i)


@app.post("/api/prompts")
def revision(v: Revision):
    with db() as con:
        con.execute("begin immediate")
        prior = con.execute(
            "select id,body from records where kind='prompts' and json_extract(body,'$.name')=? order by id desc limit 1",
            (v.name,),
        ).fetchone()
        version = 1
        if prior:
            last = json.loads(prior[1])
            if last["text"] == v.text:
                raise HTTPException(409, "Эта версия уже сохранена.")
            version = last["version"] + 1
        return save(
            "prompts",
            {
                "name": v.name,
                "text": v.text,
                "version": version,
                "previous": prior[0] if prior else None,
            },
            con,
        )


@app.post("/api/reports/{i}/consult")
def consult(i: int, m: Meeting):
    r = profile(i)
    root = flow.root(r)
    stats = {}
    data = state()
    r = passport.context(data, r)
    stats["sources"] = retrieve(data, r, m.text + " " + r["answer"], "copilot")
    result = flow.consult(r, m.text, stats)
    with db() as con:
        return save(
            "meetings",
            dict(root=root, origin=i, text=m.text, stats=stats, **result),
            con,
        )


@app.post("/api/reports/{i}/map")
def explain(i: int):
    r = profile(i)
    stats = {}
    result = flow.explain(r, profile(r["parent"]) if r.get("parent") else None, stats)
    with db() as con:
        return save(
            "maps",
            dict(
                origin=i,
                revision=sum(x["status"] == "accepted" for x in r["issues"]),
                stats=stats,
                **result,
            ),
            con,
        )


@app.post("/api/reports/{i}/second")
def second(i: int):
    r = profile(i)
    stats = {}
    findings = flow.audit(r["answer"], r["report"].splitlines(), stats, engine.GEMMA)
    with db() as con:
        return save(
            "checks",
            {"origin": i, "stats": stats, "issues": findings, "model": engine.GEMMA},
            con,
        )


@app.post("/api/checks/{check_id}/flag/{line}")
def flag(check_id: int, line: int):
    """Promote only saved findings. No automatic edits or changes to benchmark labels."""
    with db() as con:
        con.execute("begin immediate")
        check = get(con, "checks", check_id)
        report = get(con, "reports", check["origin"])
        issue = next((x for x in check["issues"] if x["line"] == line), None)
        if issue is None:
            raise HTTPException(404, "Строка не найдена.")
        if any(x["line"] == line for x in report["issues"]):
            raise HTTPException(409, "Строка уже передана на проверку.")
        report["issues"].append(dict(issue, reviewer=engine.GEMMA, status="pending"))
        con.execute(
            "update records set body=? where id=?",
            (json.dumps(report, ensure_ascii=False), check["origin"]),
        )
    return {"origin": check["origin"], "index": len(report["issues"]) - 1}


@app.post("/api/reports/{i}/event")
def event(i: int, event: Event):
    r = profile(i)
    with db() as con:
        if event.brief:
            plan = get(con, "briefs", event.brief)
            if plan["demo"] or plan["root"] != flow.root(r) or event.kind != "contact":
                raise HTTPException(409, "План не относится к этому контакту.")
        return save("events", dict(root=flow.root(r), origin=i, **event.model_dump()), con)


@app.post("/api/reports/{i}/brief")
def brief(i: int, params: Brief):
    r = profile(i)
    root = flow.root(r)
    data = state()
    row = next(
        (x for x in data["pulse"] if x["root"] == root and x["demo"] == params.demo),
        None,
    )
    if row is None:
        raise HTTPException(404, "События не найдены.")
    if row["level"] == 3:
        raise HTTPException(409, "Участник отписался. Подготовка обращений приостановлена.")
    last = (
        next(
            (
                m["summary"]
                for m in data["meetings"]
                if m["root"] == root and (m["origin"] == i or m["id"] == r.get("meeting"))
            ),
            "",
        )
        if not params.demo
        else ""
    )
    stats = {}
    if not params.demo:
        r = passport.context(data, r)
        if not r["report"]:
            last = ""
    query = " ".join([r["answer"], last, *row["reasons"]])
    stats["sources"] = retrieve(data, r, query, "pulse", demo=params.demo)
    plan = flow.outreach(r, row, last, stats)
    with db() as con:
        return save(
            "briefs",
            dict(root=root, origin=i, demo=params.demo, stats=stats, **plan),
            con,
        )


# Demo preview handles are scoped to this server process, not a login system.
_preview_secret = secrets.token_bytes(32)


def preview_key(root):
    return hmac.new(_preview_secret, str(root).encode(), "sha256").hexdigest()


def personal_card(data, token):
    if token == "demo":
        original = next(
            (
                r
                for r in data["reports"]
                if not r.get("parent")
                and r["name"] == examples[0]["name"]
                and r["answer"] == examples[0]["answer"]
            ),
            None,
        )
        if original:
            return find_passport(data, flow.root(original))
    elif token.isascii():
        for person in data["passports"]:
            if hmac.compare_digest(preview_key(person["root"]), token):
                return person
    raise HTTPException(404, "Откройте участника из его карточки в кабинете команды.")


def personal_view(data, p):
    root = p["root"]
    reports = []
    for r in data["reports"]:
        if flow.root(r) != root:
            continue
        pending = {x["line"] for x in r["issues"] if x["status"] == "pending"}
        lines = [s.strip() for s in r["report"].splitlines() if s.strip()]
        for x in r["issues"]:
            if x["status"] == "accepted":
                lines[x["line"] - 1] = x["fix"]
        reports.append(
            {
                "id": r["id"],
                "created": r["created"],
                "review": bool(pending),
                "lines": [line for i, line in enumerate(lines, 1) if i not in pending],
            }
        )

    def public_fact(x):
        return {k: x[k] for k in ("key", "text", "category", "confirmed", "created")}

    steps = [
        {
            "origin": e["origin"],
            "created": e["created"],
            "note": e.get("note", "") if e.get("participant") else "",
        }
        for e in data["events"]
        if e["root"] == root and e["kind"] == "step"
    ]
    return {
        "name": p["name"],
        "root": root,
        "revision": p["revision"],
        "dirty": p["dirty"],
        "categories": passport.LABELS,
        "facts": [public_fact(x) for x in p["facts"]],
        "archive": [public_fact(x) for x in p["archive"]],
        "reports": reports,
        "steps": steps,
    }


@app.get("/api/personal/{token}")
def personal(token: str):
    data = state()
    return personal_view(data, personal_card(data, token))


@app.post("/api/personal/{token}/change")
def personal_change(token: str, c: passport.Change):
    if c.meeting is not None:
        raise HTTPException(422, "Используйте свои записи.")
    change_passport(personal_card(state(), token)["root"], c)
    return personal(token)


@app.post("/api/personal/{token}/publish")
def personal_publish(token: str, params: Publish):
    publish_passport(personal_card(state(), token)["root"], params)
    return personal(token)


class PersonalStep(Input):
    report: int
    note: str = Field(default="", max_length=900)


@app.post("/api/personal/{token}/step")
def personal_step(token: str, step: PersonalStep):
    with db() as con:
        con.execute("begin immediate")
        data = state()
        p = personal_card(data, token)
        view = personal_view(data, p)
        if (
            p["latest"] != step.report
            or p["dirty"]
            or not any(s.lower().startswith("первый шаг") for s in view["reports"][0]["lines"])
        ):
            raise HTTPException(409, "Рекомендация изменилась. Обновите страницу.")
        if not any(x["origin"] == step.report for x in view["steps"]):
            save(
                "events",
                {
                    "root": p["root"],
                    "origin": step.report,
                    "kind": "step",
                    "note": step.note,
                    "participant": True,
                },
                con,
            )
    return personal(token)


app.include_router(sofia_router)


@app.get("/")
def demo_home():
    return RedirectResponse("/sofia/motion.html?id=7#passport", status_code=302)


app.mount("/", StaticFiles(directory=ROOT / "web", html=True), name="web")
