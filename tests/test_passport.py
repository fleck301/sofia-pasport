import pytest
from fastapi import HTTPException

import engine
import passport
import server
from retrieval import retrieve


@pytest.fixture
def people(tmp_path, monkeypatch):
    monkeypatch.setattr(server, "DB", tmp_path / "profiles.db")
    with server.db() as con:
        con.execute("create table records(id integer primary key,kind text,body text,created text)")
    monkeypatch.setattr(engine, "inspect_report", lambda *a: [])
    monkeypatch.setattr(engine, "generate", lambda *a: "Направление — макеты")
    return server.create(
        server.Profile(
            name="Саша",
            answer="Люблю рисунок. Не хочу руководить.",
            report="Скрытая гипотеза",
        )
    )


def test_import(people):
    p = server.state()["passports"][0]
    assert [f["category"] for f in p["facts"]] == ["interest", "limit"]
    assert "гипотеза" not in p["answer"]
    server.change_passport(
        p["root"],
        passport.Change(action="confirm", revision=p["revision"], key=p["facts"][0]["key"]),
    )
    after = server.state()["passports"][0]
    assert after["answer"] == p["answer"] and not after["dirty"]


def test_archived(people):
    p = server.state()["passports"][0]
    rev = p["revision"]
    server.change_passport(1, passport.Change(action="archive", revision=rev, key="1.0"))
    with pytest.raises(HTTPException) as err:
        server.change_passport(1, passport.Change(revision=rev, text="Новое"))
    assert err.value.status_code == 409
    d = server.state()
    assert "рисунок" not in passport.context(d, people)["answer"]
    assert not any("рисунок" in x["text"] for x in retrieve(d, people, "рисунок", "pulse"))
    p = d["passports"][0]
    server.change_passport(1, passport.Change(revision=p["revision"], action="restore", key="1.0"))
    assert "рисунок" in server.state()["passports"][0]["answer"]


def test_draft_and_publication(people):
    key = server.start_passport(server.Start(name="Саша"))["id"]
    m = server.change_passport(key, passport.Change(revision=key, text="Люблю музыку. Пишу песни."))
    r = server.publish_passport(key, server.Publish(revision=m["id"]))
    data = server.state()
    assert len(data["passports"]) == 2 and len(data["pulse"]) == 2
    p = passport.current(data, r)
    assert p["root"] == key and len(p["facts"]) == 1 and p["facts"][0]["confirmed"]
    assert "рисунок" not in p["answer"]
    assert not p["dirty"]


def test_meeting_ownership(people):
    with server.db() as con:
        m = server.save("meetings", {"root": 1, "origin": 1, "text": "Люблю фотографировать."}, con)
    other = server.start_passport(server.Start(name="Саша"))["id"]
    with pytest.raises(HTTPException):
        server.change_passport(
            other, passport.Change(revision=other, text=m["text"], meeting=m["id"])
        )
    server.change_passport(1, passport.Change(revision=1, text=m["text"], meeting=m["id"]))
    assert passport.current(server.state(), people)["facts"][-1]["source"] == "consult"
