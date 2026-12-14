"""Read model for one person's own statements. Reports and AI summaries are never facts."""

import re
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field

LABELS = {
    "about": "О себе",
    "interest": "Интересы",
    "skill": "Навыки и опыт",
    "goal": "Цели",
    "limit": "Условия",
    "progress": "Достижения",
}


class Change(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    action: Literal["add", "edit", "archive", "restore", "confirm"] = "add"
    category: Literal["auto", "about", "interest", "skill", "goal", "limit", "progress"] = "auto"
    text: str = Field(default="", max_length=3500)
    key: str = Field(default="", max_length=60)
    revision: int
    meeting: int | None = None


def category(s):
    s = s.casefold()
    for k, pattern in [
        (
            "limit",
            r"не хочу|не готов|избегаю|не интерес|только |не люблю|не могу|не больше|минут|по вечерам|нет опыта",
        ),
        ("progress", r"завершил|победил|защитил|получил|прош[её]л|сделал"),
        ("goal", r"хочу|мечтаю|цель|планирую|собираюсь|стремлюсь"),
        ("interest", r"люблю|интерес|нравит|нравят|увлека|хобби|нравил"),
        (
            "skill",
            r"умею|опыт|владею|работаю|знаю|занимаюсь|веду|снимаю|собираю|рисую|перевожу|фотографирую",
        ),
    ]:
        if re.search(pattern, s):
            return k
    return "about"


def norm(s):
    return " ".join(s.casefold().split()).rstrip(" .!?")


def split(s):
    return [a.strip() for a in re.split(r"(?<=[.!?])\s+|\n+", s) if a.strip()]


def build(data):
    people = {}
    for row in sorted([*data["reports"], *data.get("changes", [])], key=lambda x: x["id"]):
        key = row.get("root") or row["id"]
        p = people.setdefault(
            key,
            {"root": key, "latest": None, "facts": [], "archive": [], "history": []},
        )
        p.update(revision=row["id"], updated=row["created"])
        if "name" in row:
            p["name"] = row["name"]
        if "report" in row:
            p["latest"] = row["id"]
            old = p["facts"]
            same = row["answer"] == "\n".join(x["text"] for x in old)
            if same:
                p["history"].append(
                    {"created": row["created"], "action": "report", "origin": row["id"]}
                )
                continue
            keep = []
            # Match whole statements so participant-confirmed provenance survives regeneration.
            for i, text in enumerate(split(row["answer"])):
                if any(norm(x["text"]) == norm(text) for x in keep):
                    continue
                found = next((x for x in old if norm(x["text"]) == norm(text)), None)
                if found:
                    old.remove(found)
                    keep.append(found)
                else:
                    keep.append(
                        {
                            "key": f"{row['id']}.{i}",
                            "text": text,
                            "category": category(text),
                            "source": "meeting" if row.get("meeting") else "form",
                            "origin": row["id"],
                            "created": row["created"],
                            "confirmed": False,
                        }
                    )
            p["archive"].extend(old)
            p["facts"] = keep
            p["history"].append(
                {"created": row["created"], "action": "report", "origin": row["id"]}
            )
            continue
        if row["action"] == "start":
            continue
        position = len(p["facts"])
        if row.get("previous"):
            previous = row["previous"]
            pool = p["archive"] if row["action"] == "restore" else p["facts"]
            if row["action"] in ("confirm", "edit"):
                position = next(i for i, x in enumerate(pool) if x["key"] == previous["key"])
            pool[:] = [x for x in pool if x["key"] != previous["key"]]
            if row["action"] in ("archive", "edit"):
                p["archive"].append(previous)
        if row["action"] != "archive":
            item = {**row["item"], "key": str(row["id"]), "created": row["created"]}
            p["facts"].insert(position, item)
        p["history"].append(row)
    for p in people.values():
        p["answer"] = "\n".join(x["text"] for x in p["facts"])
        p["history"].reverse()
        p["archive"].reverse()
        p["dirty"] = False
        for update in p["history"]:
            if update["action"] == "report":
                break
            if update["action"] != "confirm":
                p["dirty"] = True
                break
    return sorted(people.values(), key=lambda x: -x["revision"])


def change(p, c):
    if p["revision"] != c.revision:
        raise HTTPException(409, "Паспорт изменился. Обновите страницу перед правкой.")
    pool = p["archive"] if c.action == "restore" else p["facts"]
    old = next((x for x in pool if x["key"] == c.key), None) if c.action != "add" else None
    if not old and c.action != "add":
        raise HTTPException(404, "Запись не найдена.")
    item = old
    if c.action in ("add", "edit"):
        if not norm(c.text):
            raise HTTPException(422, "Введите текст записи.")
        item = {
            "text": c.text,
            "category": category(c.text) if c.category == "auto" else c.category,
            "source": "consult" if c.meeting else "self",
            "origin": c.meeting,
            "confirmed": True,
        }
    if c.action == "confirm":
        item = {**old, "confirmed": True}
    if c.action != "archive" and any(
        norm(x["text"]) == norm(item["text"]) and x != old for x in p["facts"]
    ):
        raise HTTPException(409, "Такая запись уже есть в паспорте.")
    return {"root": p["root"], "action": c.action, "item": item, "previous": old}


def current(data, r):
    return next((p for p in data["passports"] if p["latest"] == r["id"]), None)


def context(data, r):
    p = current(data, r)
    if p and p["dirty"]:
        if not p["answer"]:
            raise HTTPException(422, "В паспорте пока нет активных записей.")
        return dict(r, answer=p["answer"], report="", issues=[])
    return r
