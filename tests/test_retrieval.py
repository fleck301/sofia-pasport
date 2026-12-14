import engine
from retrieval import retrieve, search


def test_literal_query():
    d = [{"text": "Разборы макетов по четвергам. Ёжик"}]
    assert search('разбора + ("* OR !!!', d) == d
    assert search("ежик", d) == d
    assert search("###", d) == []
    assert search("астрономия", d) == []


def test_profile_boundary():
    first = {"id": 1, "issues": []}
    current = {"id": 4, "parent": 1, "root": 1, "meeting": 3, "issues": []}
    data = {
        "reports": [first, current],
        "events": [],
        "meetings": [
            {"id": 3, "root": 1, "origin": 1, "text": "Керамика по четвергам."},
            {"id": 5, "root": 2, "origin": 2, "text": "Керамика у другого участника"},
            {"id": 6, "root": 1, "origin": 1, "text": "Керамика из другой ветки"},
        ],
    }
    hits = retrieve(data, current, "керамика", "studio")
    assert [x["text"] for x in hits] == ["Керамика по четвергам."]
    assert not retrieve(data, current, "керамика", "pulse", demo=True)
    assert not retrieve(data, first, "керамика", "studio")


def test_review_and_event_scope():
    r = {
        "id": 1,
        "issues": [
            {"status": "rejected", "fix": "Макеты лишние"},
            {"status": "accepted", "fix": "Макеты обсудить"},
        ],
    }
    data = {
        "reports": [r],
        "meetings": [],
        "events": [{"id": 4, "root": 1, "kind": "reply", "note": "Макеты готовы"}],
    }

    def actual(stage):
        return {s["text"] for s in retrieve(data, r, "макеты", stage) if s.get("route")}

    assert actual("copilot") == {"Макеты обсудить"}
    assert actual("pulse") == {"Макеты обсудить", "Макеты готовы"}


def test_payload_isolated(monkeypatch):
    seen = []

    def capture(*a, **kw):
        seen.append(kw["json"]["messages"][1]["content"])
        raise RuntimeError("stop before inference")

    import pytest

    monkeypatch.setattr(engine.client, "post", capture)
    with pytest.raises(RuntimeError):
        engine.generate("текст", "тест", {"sources": [{"text": "источник-маркер"}]})
    with pytest.raises(RuntimeError):
        engine.experiment({"answer": "текст", "expected": "секретный ответ"}, "тест")
    assert "источник-маркер" in seen[0]
    assert "источник-маркер" not in seen[1] and "секретный ответ" not in seen[1]
