"""Stateless operations over a snapshot of the local workspace."""

import re
from datetime import datetime, timedelta

from pydantic import BaseModel

import engine


class Meeting(BaseModel):
    summary: str
    question: str
    step: str
    answer: str


class Retention(BaseModel):
    reason: str
    action: str
    message: str


class Edge(BaseModel):
    source: int
    explanation: str


class Impact(BaseModel):
    impact: str


def final_text(report):
    lines = report["report"].splitlines()
    lines = [x.strip() for x in lines if x.strip()]
    for issue in report["issues"]:
        if issue["status"] == "accepted":
            lines[issue["line"] - 1] = issue["fix"]
    return "\n".join(lines)


def consult(profile, transcript, stats):
    return engine.infer(
        Meeting,
        """Ты помогаешь специалисту в беседе. Напиши summary — конспект фактов новой реплики, question — один уточняющий вопрос клиенту, step — одно практическое действие как предложение, answer — обновлённую анкету от первого лица до 1700 знаков. Новое явно высказанное желание заменяет старое. Остальные факты сохрани. Не добавляй договорённостей от себя. Отличай слова консультанта от позиции клиента.""",
        {
            "Анкета": profile["answer"],
            "Фрагмент отчёта": final_text(profile)[:1600],
            "Новая реплика": transcript,
        },
        stats,
        1000,
    ).model_dump()


def chunks(text):
    """Keep stable line numbers across chunks; break oversized PDF paragraphs."""
    rows = []
    for line in text.splitlines():
        line = line.strip()
        while line:
            stop = len(line)
            if stop > 850:
                stop = max(line.rfind(". ", 0, 850) + 1, line.rfind(" ", 0, 850)) or 850
                if stop < 100:
                    stop = 850
            rows.append(line[:stop].strip())
            line = line[stop:].strip()
    return rows


def audit(answer, rows, stats, model=engine.MODEL):
    out = []
    offset = 0
    while offset < len(rows):
        part = []
        for row in rows[offset : offset + 12]:
            if part and sum(map(len, part)) + len(row) > 3600:
                break
            part.append(row)
        findings = engine.inspect_report(answer, "\n".join(part), stats, model)
        for item in findings:
            item["line"] += offset
            out.append(item)
        offset += len(part)
    return out


def explain(profile, parent, stats):
    answers = [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", profile["answer"]) if s.strip()]
    lines = final_text(profile).splitlines()[:12]
    sources = dict(enumerate(answers, 1))
    pending = {x["line"]: x for x in profile["issues"] if x["status"] == "pending"}
    links = []
    for index, line in enumerate(lines, 1):
        issue = pending.get(index)
        if issue:
            quote = issue.get("quote", "")
            reason = "Inspector · " + issue["reason"]
        elif re.match(r"^Первый шаг\s*[:—-]", line, re.IGNORECASE):
            quote = ""
            reason = "Предложение для обсуждения. Спросите участника, подходит ли ему это задание и срок."
        else:
            # Never ask a small model to align two arrays of similar numbered items.
            edge = engine.infer(
                Edge,
                "Сопоставь один вывод с анкетой. source — номер самого подходящего предложения анкеты от 1 или 0, если прямого подтверждения нет. В explanation кратко объясни смысловую связь. Не приписывай опыт, которого нет в ответах.",
                {"Анкета": sources, "Проверяемый вывод": line},
                stats,
                350,
            )
            quote = sources.get(edge.source, "")
            reason = edge.explanation
        links.append(
            {
                "text": line,
                "quote": quote if quote in profile["answer"] else "",
                "reason": reason,
            }
        )
    if not parent:
        count = sum(bool(item["quote"]) for item in links)
        impact = f"Исходная версия. Цитаты подобраны для {count} из {len(lines)} выводов. Проверьте, подтверждает ли каждая цитата вывод или противоречит ему."
    else:
        impact = engine.infer(
            Impact,
            "Кратко сравни два отчёта. В impact укажи, что изменилось в ответах и рекомендациях и что осталось прежним. Не придумывай причин.",
            {
                "Было": [parent["answer"], final_text(parent)[:2200]],
                "Стало": [profile["answer"], lines],
            },
            stats,
            550,
        ).impact
    return {"links": links, "impact": impact}


def root(report):
    return report.get("root") or report["id"]


def timeline(data):
    """Combine recorded actions with an explicitly separate training cohort."""
    now = datetime.now().astimezone()
    roots = {}
    for r in data["reports"]:
        key = root(r)
        row = roots.setdefault(
            key, {"root": key, "latest": r["id"], "name": r["name"], "events": []}
        )
        row["events"].append(
            {
                "kind": "profile" if not r.get("parent") else "update",
                "time": r["created"],
                "ref": r["id"],
            }
        )
    for item in data["meetings"]:
        if item["root"] in roots:
            roots[item["root"]]["events"].append(
                {"kind": "meeting", "time": item["created"], "ref": item["origin"]}
            )
    for entry in data.get("changes", []):
        if entry.get("root") in roots and entry["action"] != "confirm":
            roots[entry["root"]]["events"].append({"kind": "passport", "time": entry["created"]})
    for event in data["events"]:
        if event["root"] in roots:
            roots[event["root"]]["events"].append(
                {
                    "kind": event["kind"],
                    "time": event["created"],
                    "note": event.get("note", ""),
                    "brief": event.get("brief"),
                }
            )
    rows = []
    for row in roots.values():
        events = sorted(row["events"], key=lambda e: e["time"], reverse=True)
        rows.append(score(row, events, now, False))
    # Synthetic demo events are derived from suite indices, never included in observed engagement.
    for e in data["evaluations"]:
        i = e["number"]
        if e["origin"] not in roots:
            continue
        start = now - timedelta(days=14 + (i * 7) % 29)
        last = now - timedelta(days=(i * 13) % 14)
        names = ["profile"] + (["meeting"] if i % 4 else []) + (["step"] if i % 3 and i % 4 else [])
        demo = [
            {
                "kind": k,
                "time": (start + (last - start) * j / max(1, len(names) - 1)).isoformat(
                    timespec="seconds"
                ),
            }
            for j, k in enumerate(names)
        ]
        if i % 2 == 0:
            demo.append(
                {
                    "kind": "contact",
                    "time": (start + timedelta(days=2)).isoformat(timespec="seconds"),
                }
            )
            demo.append(
                {
                    "kind": ["reply", "no_reply", "renewed", "left", "reply"][(i // 2) % 5],
                    "time": (start + timedelta(days=3)).isoformat(timespec="seconds"),
                }
            )
        rows.append(
            score(
                roots[e["origin"]],
                sorted(demo, key=lambda x: x["time"], reverse=True),
                now,
                True,
            )
        )
    return rows


def score(profile, events, now, demo):
    activity = [e for e in events if e["kind"] not in ("contact", "no_reply")]
    days = max(0, (now - datetime.fromisoformat(activity[0]["time"])).days)
    kinds = {e["kind"] for e in events}
    reason = []
    if days >= 3:
        reason.append(f"{days} дн. без активности")
    if "meeting" not in kinds:
        reason.append("нет консультации")
    if "step" not in kinds:
        reason.append("нет выполненного шага")
    level = 2 if days >= 7 or (days >= 3 and "meeting" not in kinds) else 1 if days >= 3 else 0
    if events[0]["kind"] == "no_reply":
        level = 2
        reason.append("нет ответа")
    subscription = next((e["kind"] for e in events if e["kind"] in ("renewed", "left")), None)
    if subscription == "left":
        level = 3
        reason = ["участник отписался, обращения приостановлены"]
    return dict(
        **{k: profile[k] for k in ["root", "latest", "name"]},
        events=events,
        days=days,
        level=level,
        reasons=reason,
        demo=demo,
        cohort=datetime.fromisoformat(events[-1]["time"]).strftime("%G-W%V"),
    )


def outreach(profile, row, note, stats):
    return engine.infer(
        Retention,
        """Подготовь помощь участнику. reason — гипотеза о препятствии по событиям, action — одно конкретное действие куратора, message — короткий персональный вопрос клиенту на «вы» с одним посильным следующим шагом. Не приписывай клиенту причины ухода. Не упоминай риск, баллы и статистику. Начни message со слов «Здравствуйте!». Исключи «ты», «тебе», «твой». Не предполагай, что предложенный в отчёте шаг уже начат. Не проси записи разговоров, ссылки или скриншоты. Учитывай время, указанное в анкете. Приоритет у анкеты, при противоречии отбрось рекомендацию.""",
        {
            "Анкета": profile["answer"],
            "Рекомендация": "\n".join(
                line
                for i, line in enumerate(final_text(profile).splitlines(), 1)
                if not any(x["line"] == i and x["status"] == "pending" for x in profile["issues"])
            )[:1400],
            "Сигналы": row["reasons"],
            "События": row["events"][:8],
            "Последняя консультация": note,
        },
        stats,
        550,
    ).model_dump()
