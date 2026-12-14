"""Reproduce the README example with the API, the map's JS and an independent SQL query."""

import json
import os
import subprocess
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
BASE = "/api/sofia/person/7"


def compare_roles(profile):
    result = subprocess.run(
        ["node", "tests/compare_roles.mjs"],
        cwd=ROOT,
        input=json.dumps(profile),
        stdout=subprocess.PIPE,
        text=True,
        check=True,
    )
    return json.loads(result.stdout)


def verify(folder):
    events = Path(folder) / "events.db"
    os.environ["PASSPORT_DB"] = str(events)
    os.environ["SOFIA_DB"] = str(Path(folder) / "reports.db")
    os.environ["SOFIA_PLAN_PROVIDER"] = "local"

    from fastapi.testclient import TestClient

    import ecosystem as eco
    from seed_mvp import populate
    from server import app

    if eco.DB != events:
        raise RuntimeError("Run python -m tests.verify_dynamics in a new process")
    query = (ROOT / "sql/team_progress.sql").read_text(encoding="utf-8")
    with closing(eco.connect()) as db, db:
        populate(db)

    with TestClient(app, base_url="http://127.0.0.1:18090") as client:

        def read(path):
            response = client.get(path)
            response.raise_for_status()
            return response.json()

        def send(profile, kind, expected=200, **fields):
            payload = dict(
                kind=kind, version=profile["version"], revision=profile["revision"], **fields
            )
            response = client.post(BASE, json=payload)
            assert response.status_code == expected, response.text

        def check(label, expected):
            profile = read(BASE)
            mentor = read(BASE + "?team=1")
            people = read("/api/sofia/team")["people"]
            projection = {p["id"]: (p["outcomes"], p["observations"], p["pending"]) for p in people}
            with closing(eco.connect()) as db:
                db.execute("PRAGMA query_only = ON")
                rows = {person: tuple(values) for person, *values in db.execute(query)}
            assert len(people) == 20 and rows == projection, (rows, projection)
            assert profile["revision"] == mentor["revision"]
            assert profile["scores"] == mentor["scores"]
            assert profile["axes"][1] == "Общение" and profile["surveyScores"][1] == 90
            assert [r["role"] for r in profile["career"]["routes"][:2]] == [
                "UX-редактор",
                "Сервис-дизайнер",
            ]
            state = (profile["scores"][1], *compare_roles(profile), *rows[7])
            print(label, state)
            assert state == expected
            return profile

        print("Общение | UX-редактор | Сервис-дизайнер | Результаты | Заметки ментора | Без ответа")
        original = check("Старт", (100, 90, 88, 1, 1, 1))
        send(
            original, "letter", text="Сохрани оба варианта подписи для сравнения.", observation=True
        )
        noted = check("Заметка", (100, 90, 88, 1, 2, 1))
        send(original, "letter", text="Ответ из старой вкладки.", expected=409)
        assert read(BASE)["revision"] == noted["revision"]
        send(noted, "letter", text="Сравни, какое действие ожидают читатели после каждой подписи.")
        answered = check("Ответ", (100, 90, 88, 1, 2, 0))
        step = next(f for f in answered["facts"] if f.get("practice_step") == 0)
        send(answered, "forget", ref=step["id"])
        updated = check("Без результата", (95, 89, 85, 0, 2, 0))
        interest = next(f for f in updated["facts"] if f["id"] > 0 and f["category"] == "Интерес")
        send(updated, "forget", ref=interest["id"])
        check("Без двух записей", (90, 82, 83, 0, 2, 0))


if __name__ == "__main__":
    with TemporaryDirectory() as folder:
        verify(folder)
