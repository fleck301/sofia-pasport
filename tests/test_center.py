import pytest
from fastapi import HTTPException

import engine
import server


def test_age_review(isolated):
    assert isolated["issues"][0]["quote"] == "Мне 26 лет"
    d = server.Decision(
        index=0,
        action="accepted",
        fix="Возраст — 26",
        excerpt="Мне 26 лет.",
        expected="Не изменять возраст",
    )
    f = server.review(isolated["id"], d)
    assert server.state()["cases"][0]["id"] == f["case"]
    with pytest.raises(HTTPException) as ex:
        server.review(isolated["id"], d)
    assert ex.value.status_code == 409 and len(server.state()["cases"]) == 1


def test_reject(isolated):
    server.review(isolated["id"], server.Decision(index=0, action="rejected"))
    assert not server.state()["cases"]


def test_protect_contacts(isolated):
    with pytest.raises(HTTPException):
        server.review(
            isolated["id"],
            server.Decision(
                index=0,
                action="accepted",
                fix="Возраст — 26",
                excerpt="Имя user@example.com",
                expected="Верный возраст",
            ),
        )
    assert server.state()["reports"][0]["issues"][0]["status"] == "pending"


def test_compare(isolated, monkeypatch):
    f = server.review(
        isolated["id"],
        server.Decision(
            index=0,
            action="accepted",
            fix="Возраст — 26",
            excerpt="Мне 26 лет.",
            expected="Верный возраст",
        ),
    )
    monkeypatch.setattr(
        engine,
        "experiment",
        lambda case, prompt: {"passed": prompt == "Первая", "answer": case["answer"]},
    )
    res = server.run(server.Run(a="Первая", b="Вторая", case=f["case"], batch="1"))
    assert res["left"]["passed"] and not res["right"]["passed"]
    assert res["left"]["answer"] == res["right"]["answer"]
    assert server.state()["runs"] == [res]


def test_profile_events(isolated):
    i = isolated["id"]
    for _ in range(2):
        i = server.create(
            server.Profile(
                name="Тест",
                parent=i,
                answer="Поменял мнение",
                report="Новое направление",
            )
        )["id"]
    server.event(i, server.Event(kind="left"))
    server.event(i, server.Event(kind="visit"))
    rows = server.state()["pulse"]
    assert len(rows) == 1 and rows[0]["latest"] == i and rows[0]["root"] == isolated["id"]
    assert rows[0]["level"] == 3
    with pytest.raises(HTTPException) as e:
        server.brief(i, server.Brief())
    assert e.value.status_code == 409
    server.event(i, server.Event(kind="renewed"))
    assert server.state()["pulse"][0]["level"] == 0


def test_demo_separate(isolated):
    import flow

    data = server.state()
    data["evaluations"] = [{"origin": isolated["id"], "number": 6}]
    rows = flow.timeline(data)
    assert [x["demo"] for x in rows] == [False, True]
    assert len(rows[0]["events"]) == 1 and rows[1]["level"] == 3


def test_chunk_offsets(monkeypatch):
    import flow

    monkeypatch.setattr(engine, "inspect_report", lambda a, b, c, d: [{"line": 1}])
    assert [i["line"] for i in flow.audit("ответ", ["x"] * 26, {})] == [1, 13, 25]
    assert [len(c) for c in flow.chunks("ф" * 1800)] == [850, 850, 100]


def test_saved_prompt(isolated, monkeypatch):
    a = server.revision(server.Revision(name="Тест", text="Инструкция 1"))
    b = server.revision(server.Revision(name="Тест", text="Инструкция 2"))
    assert b["previous"] == a["id"] and b["version"] == 2
    monkeypatch.setattr(
        engine, "generate", lambda answer, prompt, stats, model: model + " " + prompt
    )
    r = server.create(
        server.Profile(name="Тест", answer="Люблю читать.", prompt_id=a["id"], model=engine.GEMMA)
    )
    assert r["report"] == engine.GEMMA + " Инструкция 1"


def test_second_review(isolated):
    with server.db() as con:
        finding = dict(isolated["issues"][0])
        r = server.save("reports", dict(isolated, issues=[]), con)
        check = server.save("checks", {"origin": r["id"], "issues": [finding]}, con)
    assert server.flag(check["id"], 1)["index"] == 0
    with pytest.raises(HTTPException):
        server.flag(check["id"], 1)
    assert server.profile(r["id"])["issues"][0]["reviewer"] == engine.GEMMA


def test_meeting_binding(isolated):
    with server.db() as con:
        m = server.save("meetings", {"origin": isolated["id"], "root": isolated["id"]}, con)
    with pytest.raises(HTTPException):
        server.create(
            server.Profile(
                name="Другой",
                answer="Люблю читать.",
                meeting=m["id"],
                report="Описание",
            )
        )


def test_quote_bounds(isolated, monkeypatch):
    import flow

    mapping = flow.Edge(source=800, explanation="Лишняя цитата")
    monkeypatch.setattr(engine, "infer", lambda *a: mapping)
    links = flow.explain(isolated, None, {})["links"]
    assert links[0]["quote"] == isolated["issues"][0]["quote"]
    links = flow.explain(dict(isolated, issues=[]), None, {})["links"]
    assert len(links) == 1 and links[0]["quote"] == ""
