import pytest

import ecosystem as e
from seed_mvp import populate


@pytest.fixture
def cohort(tmp_path, monkeypatch):
    monkeypatch.setattr(e, "DB", tmp_path / "demo.db")
    with e.connect() as c:
        assert populate(c) > 100
    with e.connect() as c:
        assert populate(c) == 0
    return e.team()["people"]


def act(i, kind, **opts):
    p = e.person(i)
    e.act(i, e.Action(kind=kind, revision=p["revision"], version=p["version"], **opts))


def test_cohort(cohort):
    assert len(cohort) == 20 and all(x["notes"] and x["checkins"] for x in cohort)
    assert {0, 1, 2, 3} <= {x["outcomes"] for x in cohort}
    assert any(x["pending"] for x in cohort) and any(x["support"] for x in cohort)
    for x in cohort:
        p = e.person(x["id"])
        staff = e.person(x["id"], True)
        assert staff["scores"] == p["scores"] and staff["practice"] == p["practice"]
        for role in staff["progress"]:
            assert role["reading"] == e.activity(p["id"], role["key"], p["revision"])["reading"]
        assert len(p["pages"]) == 66
        assert "chat" not in staff and "mood" not in staff
    assert set(e.WORK) == {w["kind"] for w in e.person(7, True)["work"]}


def test_contact(cohort):
    i = 7
    assert cohort[i - 1]["support"] and cohort[i - 1]["pending"]
    act(i, "letter", text="Заметка для участника", observation=True)
    assert e.team()["people"][i - 1]["pending"]
    assert e.person(i)["mentor_note_unread"] > 0
    act(i, "letter", text="Ответ на вопрос")
    row = e.team()["people"][i - 1]
    assert not row["support"] and not row["pending"]
    act(i, "checkin", ref=1)
    assert e.team()["people"][i - 1]["support"]
    act(i, "checkin", ref=4)
    assert not e.team()["people"][i - 1]["support"]
    assert e.person(i, True)["subscription"]["checkins"][-1]["value"] == 4
