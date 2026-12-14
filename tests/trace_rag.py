"""Trace one synthetic chat turn from FTS5 to the optional local model."""

import argparse
import json
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import ecosystem as eco
import engine
from retrieval import search
from seed_mvp import populate

QUESTION = "Как проверить подписи кнопок в работе UX-редактора?"


def trace(profile, question):
    matches = []

    def observe(query, documents, limit):
        hits = search(query, documents, limit)
        # context() appends profile data to this list after search returns.
        matches.extend(hits)
        print(f"Кандидатов {len(documents)}, найдено {len(hits)}")
        return hits

    with patch.object(eco, "search", observe):
        sources = eco.context(profile, question)
    print(f"{question} Источников {len(sources)}")
    for i, source in enumerate(sources, 1):
        origin = "BM25" if i <= len(matches) else "профиль"
        print(f"  {i:2}  {origin:7}  {source['title']}")
    return sources


def verify_request(profile, sources):
    sent = []

    def observe(request):
        body = json.loads(request.content)
        data = json.loads(body["messages"][1]["content"])
        assert data["Новая реплика"] == QUESTION
        assert body["response_format"]["json_schema"]["name"] == "Reply"
        sent.append(data["Справочные фрагменты"])

    action = eco.Action(
        kind="chat",
        thread=-1,
        text=QUESTION,
        chat_roles=["r0"],
        auto_memory=False,
        version=profile["version"],
        revision=profile["revision"],
    )
    hooks = engine.client.event_hooks["request"]
    hooks.append(observe)
    try:
        result = eco.act(profile["id"], action)
    finally:
        hooks.remove(observe)

    updated = eco.person(profile["id"])
    turn = updated["chat"][-1]
    expected = [source["title"] + " — " + source["text"] for source in sources]
    assert sent and all(parts == expected for parts in sent)
    assert turn["sources"] == sources and turn["thread"] == result["thread"]
    assert updated["facts"] == profile["facts"]
    print(f"{engine.MODEL} · {len(expected)} источников · {turn['reply']}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--model", action="store_true", help="Also send the first question to local Qwen"
    )
    args = parser.parse_args()
    with TemporaryDirectory() as folder, patch.object(eco, "DB", Path(folder) / "events.db"):
        with closing(eco.connect()) as db, db:
            populate(db)
        profile = eco.person(7)
        sources = trace(profile, QUESTION)
        trace(profile, "UX или UI?")
        if args.model:
            verify_request(profile, sources)


if __name__ == "__main__":
    main()
