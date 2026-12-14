import json

import pytest
from fastapi import HTTPException

import server


def test_visibility(isolated):
    key = server.preview_key(isolated["id"])
    other = server.start_passport(server.Start(name="Чужая анкета"))
    server.event(isolated["id"], server.Event(kind="step", note="внутренняя заметка"))
    data = server.personal(key)
    raw = json.dumps(data, ensure_ascii=False)
    assert data["reports"][0]["review"] and data["reports"][0]["lines"] == []
    for value in [
        "Чужая анкета",
        "внутренняя заметка",
        "Возраст: 62",
        "issues",
        "prompt",
        "stats",
        "sources",
        "cases",
        "preview",
    ]:
        assert value not in raw
    assert server.personal(server.preview_key(other["id"]))["reports"] == []
    with pytest.raises(HTTPException):
        server.personal(str(other["id"]))


def test_step_scope_and_idempotence(isolated):
    key = server.preview_key(isolated["id"])
    with pytest.raises(HTTPException):
        server.personal_step(key, server.PersonalStep(report=isolated["id"]))
    r = server.create(
        server.Profile(
            name="Тест",
            answer="Мне нравится музыка.",
            report="Первый шаг — пробный урок",
        )
    )
    token = server.preview_key(r["id"])
    step = server.PersonalStep(report=r["id"], note="Занятие прошло")
    with pytest.raises(HTTPException):
        server.personal_step(key, step)
    server.personal_step(token, step)
    assert len(server.personal_step(token, step)["steps"]) == 1
    assert not server.personal(key)["steps"]


def test_changes_and_review(isolated):
    key = server.preview_key(isolated["id"])
    server.review(
        isolated["id"],
        server.Decision(
            index=0,
            action="accepted",
            fix="Возраст — 26",
            excerpt="Мне 26 лет.",
            expected="Верный возраст",
        ),
    )
    assert server.personal(key)["reports"][0]["lines"] == ["Возраст — 26"]
    updated = server.personal_change(
        key, server.passport.Change(text="Люблю природу.", revision=isolated["id"])
    )
    assert updated["dirty"] and "природу" in server.state()["passports"][0]["answer"]
