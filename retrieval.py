"""Scoped lexical RAG. An ephemeral FTS index never contains other profiles."""

import json
import re
import sqlite3
from contextlib import closing
from pathlib import Path


def words(text):
    return re.findall(r"[a-zа-я0-9]+", text.casefold().replace("ё", "е"))


def search(query, docs, limit=3):
    terms = list(
        dict.fromkeys(
            w[:6]
            for w in words(query)
            if len(w) >= 4
            and w
            not in {
                "хочу",
                "очень",
                "чтобы",
                "только",
                "также",
                "когда",
                "теперь",
                "можно",
                "этого",
                "будет",
                "через",
                "нравится",
            }
        )
    )
    if not docs or not terms:
        return []
    with closing(sqlite3.connect(":memory:")) as con:
        con.execute("create virtual table idx using fts5(body)")
        con.executemany(
            "insert into idx(rowid,body) values(?,?)",
            ((i, " ".join(words(d["text"]))) for i, d in enumerate(docs, 1)),
        )
        expr = " OR ".join(t + "*" for t in terms[:96])
        rows = con.execute(
            "select rowid from idx where idx match ? order by bm25(idx),rowid limit ?",
            (expr, limit),
        )
        return [docs[i - 1] for (i,) in rows]


def retrieve(data, report, query, stage, *, demo=False, meeting=None):
    cards = json.loads((Path(__file__).parent / "data" / "guidance.json").read_text())
    guides = search(
        query, [{"title": "Памятка MVP · " + k, "text": v} for k, v in cards.items()], 2
    )
    if not report or demo:
        return guides
    root = report.get("root") or report["id"]
    lineage = []
    current = report
    while current:
        lineage.append(current)
        current = next(
            (
                r
                for r in data["reports"]
                if r["id"] == current.get("parent") and (r.get("root") or r["id"]) == root
            ),
            None,
        )
    allowed = {r.get("meeting") for r in lineage}
    if meeting:
        allowed.add(meeting)
    docs = []

    def add(title, text, route):
        for part in re.finditer(r"[^\n]{1,450}", text):
            docs.append({"title": title, "text": part.group(), "route": route})

    card = next(
        (
            x
            for x in data.get("passports", [])
            if x["root"] == root and (x["latest"] or x["root"]) == report["id"]
        ),
        None,
    )
    if card:
        for f in card["facts"]:
            if f["confirmed"]:
                add("Паспорт · подтверждено", f["text"], f"passport/{root}")
        if card["archive"] or card["dirty"]:
            # Conservative boundary: superseded statements may occur in older notes.
            return search(query, docs) + guides
    for m in data["meetings"]:
        if m["root"] == root and (
            m["id"] in allowed or (stage == "copilot" and m["origin"] == report["id"])
        ):
            add(f"Реплика №{m['id']}", m["text"], f"copilot/{m['origin']}")
    if stage == "pulse":
        for e in data["events"]:
            if e["root"] == root and e["kind"] in ("step", "reply", "visit") and e.get("note"):
                add(f"Заметка №{e['id']}", e["note"], f"pulse/{root}")
    for r in lineage:
        for issue in r["issues"]:
            if issue["status"] == "accepted":
                add(
                    f"Правка специалиста · отчёт №{r['id']}",
                    issue["fix"],
                    f"inspector/{r['id']}",
                )
    return search(query, docs) + guides
