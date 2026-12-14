"""End-to-end local Qwen smoke test. No changes to the presentation database."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic


def verify():
    from fastapi.testclient import TestClient

    import ecosystem as eco
    import engine
    from server import app

    assert not eco.advice.cloud_enabled()
    assert engine.MODEL == "sofia-qwen"
    client = TestClient(app, base_url="http://127.0.0.1:18090")
    base = "/api/sofia/person/7"

    def fetch(tail=""):
        r = client.get(base + tail)
        r.raise_for_status()
        return r.json()

    def post(kind, **kwargs):
        p = fetch()
        start = monotonic()
        r = client.post(
            base,
            json=dict(kind=kind, version=p["version"], revision=p["revision"], **kwargs),
        )
        print(kind, r.status_code, round(monotonic() - start, 1), r.text[:105], flush=True)
        r.raise_for_status()
        return r.json()

    post(
        "fact",
        category="Опыт",
        text="Я сравнила две подписи кнопки на макете, три человека поняли вторую. Мне понравилось анализировать ответы.",
        memory_route=0,
        practice_step=0,
        auto_profile=True,
    )
    p = fetch()
    result = p["facts"][0]
    print("note", result.get("analysed"), result.get("impacts"))
    assert result["analysed"] and p["practice"]["r0"]["steps"][0]["result"] == result["id"]
    print("activity", fetch("/activity/r0?revision=" + str(p["revision"])))
    print("portrait", fetch("/portrait/0?revision=" + str(p["revision"])))
    post(
        "mentor_reply",
        role_key="r0",
        ref=result["id"],
        text="Можете посмотреть мои варианты?",
    )
    assert fetch("?team=1")["mentor_replies"][-1]["ref"] == result["id"]
    draft = post(
        "draft",
        text="Коротко посоветуй, как проверить понятность двух подписей кнопки.",
        plan=4,
    )["text"]
    post("inspect", text=draft)
    post(
        "consult",
        text="Я хочу проверить текст на макете до встречи и обсудить результаты с наставником.",
    )
    post("letter", role_key="r0", text=draft)
    post(
        "letter",
        role_key="r0",
        text="Зафиксируйте, какой вариант поняли с первого раза.",
        observation=True,
    )
    assert fetch()["mentor_chat_unread"] and fetch()["mentor_note_unread"]
    post(
        "chat",
        thread=-1,
        chat_roles=["r0", "r1"],
        chat_focus="personal",
        text="Мне нравится редактировать короткие тексты. Как выбрать между этими профессиями?",
        auto_memory=True,
    )
    p = fetch()
    assert p["chat"][-1]["reply"]
    print("chat", p["chat"][-1]["reply"][:145], "memory", p["facts"][0].get("chat_ref"))
    post("plan_update", role_key="r0")
    assert fetch()["practice"]["r0"]["steps"][0]["result"] == result["id"]
    post(
        "experiment",
        text="Учитывать интерес к интерфейсам и предложить конкретную задачу.",
    )
    work = fetch("?team=1")["work"]
    assert {w["kind"] for w in work} == set(eco.WORK)
    assert len(work[0]["results"]) == 2 and all(
        r["model"] == engine.MODEL and r["report"] for r in work[0]["results"]
    )
    print("PASS", [(w["kind"], len(w["sources"])) for w in work])


if __name__ == "__main__":
    with TemporaryDirectory() as td:
        os.environ["SOFIA_DB"] = str(Path(td) / "center.db")
        os.environ["PASSPORT_DB"] = str(Path(td) / "test.db")
        os.environ["SOFIA_PLAN_PROVIDER"] = "local"
        verify()
