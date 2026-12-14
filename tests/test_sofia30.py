import pytest
from fastapi import HTTPException

import ecosystem as eco


@pytest.fixture(autouse=True)
def temp(tmp_path, monkeypatch):
    monkeypatch.setattr(eco, "DB", tmp_path / "test.db")


def write(kind, i=1, **kw):
    p = eco.person(i)
    return eco.act(i, eco.Action(kind=kind, revision=p["revision"], version=p["version"], **kw))


def test_stories():
    people = eco.team()["people"]
    assert len(people) == len({x["name"] for x in people}) == 20
    assert {x["level"] for x in people} == {0, 1, 2, 3}
    assert len({x["step"] for x in eco.people}) == 20
    for i in range(1, 21):
        p = eco.person(i)
        assert [x["n"] for x in p["pages"]] == list(range(1, 67))
        assert len(p["subscription"]["trend"]) == 14
        assert len(p["scores"]) == 6 and len(p["tags"]) == len(p["roles"]) == 3


def test_privacy_and_edit():
    write("mood", ref=2)
    write("fact", category="Самочувствие", text="Личная отметка усталости")
    p = eco.person(1)
    staff = eco.person(1, True)
    assert "mood" not in staff and "chat" not in staff
    assert "Личная отметка" not in str(staff)
    assert "Личная отметка" not in str(eco.context(p, "усталости", True))
    assert "Личная отметка" in str(eco.context(p, "усталости"))
    assert "Личная отметка" not in str(eco.person(2))
    write("edit", ref=-3, category="Цель", text="Создать мастерскую")
    assert "Создать мастерскую" in str(eco.context(eco.person(1), "мастерскую"))
    assert p["goal"] not in str(eco.context(eco.person(1), p["goal"]))
    write("forget", ref=eco.person(1)["facts"][0]["id"])
    assert "мастерскую" not in str(eco.context(eco.person(1), "мастерскую"))


def test_cycle():
    write("letter", 2, text="Попробуйте мини-задачу")
    p = eco.person(2)
    assert not p["subscription"]["returned"] and p["subscription"]["idle"] == 8
    assert "мини-задачу" in str(eco.context(p, "совет"))
    write("reaction", 2, text="Не подходит", ref=p["letters"][0]["id"])
    assert "мини-задачу" not in str(eco.context(eco.person(2), "совет"))
    assert eco.person(2)["subscription"]["returned"]
    write("subscription", 2, text="renew")
    assert eco.person(2)["subscription"]["renewed"]
    write("reset", 2)
    q = eco.person(2)
    assert q["fresh"] and not q["pages"] and not q["letters"] and not eco.context(q, "анкета")
    write("fact", 2, category="Цель", text="Новая глава")
    assert "Новая глава" in str(eco.context(eco.person(2), "глава"))
    write("restore", 2)
    assert len(eco.person(2)["pages"]) == 66
    with pytest.raises(HTTPException) as err:
        eco.act(2, eco.Action(kind="reset", revision=0, version=0))
    assert err.value.status_code == 409


def test_subscription():
    write("subscription", text="expired")
    with pytest.raises(HTTPException) as err:
        write("chat", text="Вопрос")
    assert err.value.status_code == 403 and len(eco.person(1)["pages"]) == 66
    write("subscription", text="renew")
    assert eco.person(1)["subscription"]["days"] == 30
    assert eco.person(1)["subscription"]["reason"] == "Подписка продлена"
    write("subscription", text="cancel")
    with pytest.raises(HTTPException):
        write("letter", text="Совет")


def test_shared_workspace(monkeypatch):
    def inspect(answer, text, stats):
        assert "Личное" not in str((answer, stats))
        return [{"fragment": text}]

    monkeypatch.setattr(eco.engine, "inspect_report", inspect)
    write("fact", category="Самочувствие", text="Личное")
    write("inspect", text="Проверка")
    assert eco.person(1, True)["work"][0]["text"] == "Проверка"
    assert "work" not in eco.person(1)
    assert not eco.person(2, True)["work"]
    write("letter", 2, text="Пример")
    write("inspect", 2, text="Черновик")
    row = eco.team()["people"][1]
    assert row["checks"] == row["issues"] == 1 and not row["returned"] and row["idle"] == 8
    write("reset", 2)
    assert not eco.person(2, True)["work"]
    assert not eco.team()["people"][1]["checks"]


def test_career_routes_and_portfolio():
    tasks = set()
    for i in range(1, 21):
        p = eco.person(i)
        assert len(p["career"]["routes"]) == 3
        for r in p["career"]["routes"]:
            tasks.add(r["trial"])
            assert r["example"] == p["pages"][r["page"] - 1]["body"]
            assert r["trial"] == p["pages"][r["page"] + 1]["body"]
            assert r["gap"] == p["pages"][r["page"]]["body"]
            assert len(r["skills"]) == 2
    assert len(tasks) == 60
    with pytest.raises(HTTPException):
        write("step", 6, route=1, text="Пример", url="javascript:alert(1)")
    write(
        "step",
        6,
        route=1,
        skill=1,
        text="Проверка консистенции",
        url="https://example.org/sample",
    )
    entry = eco.person(6, True)["done"][0]
    assert entry["role"] == "Редактор рецептов" and entry["skill"] == 1
    assert entry["url"] == "https://example.org/sample"
    write(
        "edit",
        6,
        category="Впечатления",
        text="Тест со вторым поваром",
        ref=entry["id"],
    )
    p = eco.person(6)
    assert len(p["done"]) == 1 and p["done"][0]["route"] == 1
    assert "Тест со вторым поваром" in str(eco.context(p, "Точность описания", True))
    assert "Проверка консистенции" not in str(eco.context(p, "консистенции", True))
    write("forget", 6, ref=p["done"][0]["id"])
    assert not eco.person(6, True)["done"]
    assert "Тест со вторым поваром" not in str(eco.context(eco.person(6), "поваром", True))
    write("reset", 6)
    assert eco.person(6)["career"] is None
    with pytest.raises(HTTPException):
        write("step", 6, route=0, text="Пример")
    with pytest.raises(HTTPException):
        eco.person(21)


def test_inventory_source_and_reset():
    for i in range(1, 21):
        p = eco.person(i)
        answers = [value for group in p["survey"] for value in group["answers"]]
        assert len(answers) == 96 and all(1 <= n <= 6 for n in answers)
        assert p["scores"] == [5 * (sum(g["answers"]) - 4) for g in p["survey"][:6]]
        assert all(r["example"].startswith("В центре работы") for r in p["career"]["routes"])
    write("reset", 1)
    assert eco.person(1)["survey"] == []


def test_inventory_revision():
    p = eco.person(1)
    ratings = [x["answers"][:] for x in p["survey"]]
    assert len(p["portrait"]) == 7
    assert len([x for x in p["pages"] if x.get("chart")]) == 7
    with pytest.raises(HTTPException):
        write("survey", ratings=ratings[:-1])
    ratings[0][0] = 1
    ratings[9] = [1] * 12
    write("survey", ratings=ratings)
    after = eco.person(1)
    assert after["assessments"][0]["answers"] > 1
    assert after["scores"][0] < p["scores"][0]
    assert after["portrait"][2]["values"] == [0] * 4
    assert not eco.person(2)["assessments"]
    write("reset", 1)
    assert not eco.person(1)["portrait"]
    write("restore", 1)
    assert eco.person(1)["survey"] == p["survey"]


def test_portrait_consistency():
    for i in range(1, 21):
        p = eco.person(i)
        cards = p["portrait"]
        assert [len(c["labels"]) for c in cards] == [6, 5, 4, 8, 6, 5, 4]
        assert len({c["insight"] for c in cards}) == 7
        assert [s["chart"] for s in p["pages"] if "chart" in s] == cards
        for c in cards:
            assert len(c["labels"]) == len(c["values"]) == len(c["detail"])
            assert all(0 <= value <= 100 for value in c["values"])


def test_conditions_do_not_read_last_group():
    ratings = [x["answers"][:] for x in eco.person(1)["survey"]]
    ratings[6] = [1, 2, 3, 4, 5, 6]
    ratings[-1] = [4] * 12
    write("survey", ratings=ratings)
    p = eco.person(1)
    assert "1 из 6" in p["limit"] and "6 из 6" in p["limit"]
    assert p["portrait"][5]["values"][-2:] == [60, 100]
    assert p["portrait"][6]["values"] == [60] * 4
    ratings[8][0] = 7
    with pytest.raises(HTTPException) as exc:
        write("survey", ratings=ratings)
    assert exc.value.status_code == 422
    assert eco.person(1)["revision"] == p["revision"]


def test_interpretation_is_complete_and_read_only(monkeypatch):
    p = eco.person(1)
    answer = "Вам может подойти совместная работа над проектами."
    monkeypatch.setattr(
        eco.engine, "infer", lambda *args: eco.Interpretation(insight=answer + " Здесь можно объе")
    )
    assert eco.interpret(1, 0, p["revision"]).insight == answer
    assert eco.person(1)["revision"] == p["revision"]
    with pytest.raises(HTTPException) as exc:
        eco.interpret(1, 0, p["revision"] + 1)
    assert exc.value.status_code == 409


def test_auto_insight_uses_only_shared_profile_context(monkeypatch):
    sent = {}

    def capture(schema, prompt, data, *args):
        sent.update(data)
        return schema(insight="Может подойти командная работа с гибким графиком.")

    monkeypatch.setattr(eco.engine, "infer", capture)
    write("fact", category="Условия", text="Мне подходит гибкий график")
    write("fact", category="Самочувствие", text="Личная заметка")
    write("letter", text="Рассмотрите работу в небольшой команде")
    current = eco.person(1)
    eco.interpret(1, 4, current["revision"])
    assert sent["Записи участника"] == ["Мне подходит гибкий график"]
    assert sent["Рекомендация специалиста"] == current["letters"][0]["text"]
    assert "Личная заметка" not in str(sent)
    write("reaction", ref=current["letters"][0]["id"], text="Не подходит")
    eco.interpret(1, 4, eco.person(1)["revision"])
    assert not sent["Рекомендация специалиста"]


def test_memory_recalculates_from_active_entries_without_changing_answers():
    original = eco.person(2)
    write(
        "fact",
        2,
        category="Интерес",
        text="Мне нравится искать закономерности",
        memory_signal="analyse",
    )
    changed = eco.person(2)
    assert changed["scores"][2] == min(original["scores"][2] + 5, 100)
    assert changed["portrait"][0]["values"][2] == changed["scores"][2]
    assert changed["survey"] == original["survey"]
    assert changed["surveyScores"] == original["scores"]
    write(
        "edit",
        2,
        category="Условия",
        text="Мне комфортнее в офисе",
        memory_signal="remote",
        memory_effect="сомнение",
        ref=changed["facts"][0]["id"],
    )
    edited = eco.person(2)
    assert edited["scores"] == original["scores"]
    assert edited["portrait"][4]["values"][4] == max(0, original["portrait"][4]["values"][4] - 5)
    write("forget", 2, ref=edited["facts"][0]["id"])
    assert eco.person(2)["portrait"] == original["portrait"]


def test_memory_private_and_invalid_signal():
    original = eco.person(2)
    write(
        "fact",
        2,
        category="Самочувствие",
        text="Личная заметка",
        memory_signal="create",
        memory_route=0,
    )
    note = eco.person(2)["facts"][0]
    assert "career_index" not in note and "memory_signal" not in note
    assert eco.person(2)["portrait"] == original["portrait"]
    assert note not in eco.person(2, team=True)["facts"]
    with pytest.raises(HTTPException) as error:
        write("fact", 2, category="Опыт", text="Запись", memory_signal="unknown")
    assert error.value.status_code == 422


def test_chat_takeaway_needs_confirmation_and_preserves_source(monkeypatch):
    original = eco.person(2)
    result = eco.Reply(
        topic="Выбор иллюстрации",
        reply="Давайте обсудим.",
        memory="",
        takeaway="Хочу создавать иллюстрации.",
        career_index=-1,
        career_effect="нет связи",
        category="Цель",
    )
    monkeypatch.setattr(eco.engine, "infer", lambda *args: result)
    write("chat", 2, text="Мне хочется рисовать иллюстрации.")
    after = eco.person(2)
    assert after["facts"] == original["facts"]
    msg = after["chat"][-1]
    write("fact", 2, category="Цель", text=msg["takeaway"], ref=msg["id"], memory_signal="create")
    note = eco.person(2)["facts"][0]
    write(
        "edit",
        2,
        category="Цель",
        text="Хочу рисовать для книг.",
        ref=note["id"],
        memory_signal="create",
    )
    edited = eco.person(2)["facts"][0]
    assert edited["chat_ref"] == note["chat_ref"] == msg["id"]
    assert edited["source"] == "Из чата с Sofia"


def test_automatic_note_separates_preferences_and_replays_without_model(monkeypatch):
    from note_analysis import Reading

    calls = []

    def read(schema, prompt, data, *args, **kwargs):
        calls.append(data)
        return Reading(
            preferences=[
                dict(quote="люблю рисовать", key="create", direction="больше"),
                dict(quote="не хочу постоянно общаться", key="people", direction="меньше"),
            ],
            role_effect="нейтрально",
        )

    monkeypatch.setattr(eco.engine, "infer", read)
    before = eco.person(2)
    write(
        "fact",
        2,
        category="Интерес",
        text="Я люблю рисовать, но не хочу постоянно общаться.",
        auto_profile=True,
        memory_route=0,
    )
    after = eco.person(2)
    note = after["facts"][0]
    assert note["memory_signals"] == {"create": 1, "people": -1}
    assert note["career_effect"] == "нейтрально"
    assert after["scores"][:2] == [before["scores"][0] + 5, before["scores"][1] - 5]
    assert len(note["impacts"]) == 2
    assert after["survey"] == before["survey"]
    assert eco.person(2)["scores"] == after["scores"]
    write(
        "edit", 2, ref=note["id"], category="Опыт", text="Сегодня была встреча.", auto_profile=True
    )
    neutral = eco.person(2)
    assert neutral["facts"][0]["memory_signals"] == {}
    assert neutral["portrait"] == before["portrait"]
    write("forget", 2, ref=neutral["facts"][0]["id"])
    assert eco.person(2)["scores"] == before["scores"]
    assert len(calls) == 2


def test_automatic_note_private_and_offline(monkeypatch):
    def offline(*args, **kwargs):
        raise TimeoutError()

    monkeypatch.setattr(eco.engine, "infer", offline)
    before = eco.person(1)
    write("fact", category="Самочувствие", text="Сегодня самочувствие отличное", auto_profile=True)
    private = eco.person(1)["facts"][0]
    assert "analysed" not in private and private not in eco.person(1, team=True)["facts"]
    write(
        "fact",
        category="О себе",
        text="Нравится выбирать свой темп.",
        auto_profile=True,
        explore_key="data",
    )
    current = eco.person(1)
    assert current["facts"][0]["analysed"] is False
    assert current["facts"][0]["explore_effect"] == "нейтрально"
    assert current["scores"] == before["scores"]


def test_role_activity_scoped_to_saved_entries_and_revision(monkeypatch):
    from note_analysis import ActivityReading

    seen = []

    def read(schema, prompt, data, *args, **kwargs):
        seen.append(data)
        return ActivityReading(
            stage="Практика", evidence="Сделала заставку", outcome="", reflection=""
        )

    monkeypatch.setattr(eco.engine, "infer", read)
    write("fact", category="Интерес", text="Хочу учиться анимации", explore_key="motion")
    write("fact", category="Условия", text="Важна удалённая работа", memory_route=1)
    write("fact", category="Самочувствие", text="Личная мысль", explore_key="motion")
    write("fact", category="Впечатления", text="Сделала заставку для ролика", explore_key="motion")
    p = eco.person(1)
    assert eco.activity(1, "motion", p["revision"])["reading"]["stage"] == "Практика"
    assert [n["text"] for n in seen[0]["Записи"]] == [
        "Хочу учиться анимации",
        "Сделала заставку для ролика",
    ]
    assert eco.activity(1, "r0", p["revision"])["reading"] is None
    assert len(seen) == 1
    write(
        "edit",
        category="Опыт",
        text="Сделала заставку для школы",
        memory_route=0,
        ref=p["facts"][0]["id"],
    )
    after = eco.person(1)
    with pytest.raises(HTTPException) as err:
        eco.activity(1, "motion", p["revision"])
    assert err.value.status_code == 409
    assert eco.activity(1, "motion", after["revision"])["reading"] is None
    assert len(seen[-1]["Записи"]) == 1
    assert eco.activity(1, "r0", after["revision"])["reading"]["stage"] == "Практика"
    write("forget", ref=after["facts"][0]["id"])
    assert eco.activity(1, "r0", eco.person(1)["revision"])["reading"] is None
    assert eco.activity(2, "r0", eco.person(2)["revision"])["reading"] is None


def test_activity_replays_saved_evidence_after_edit_and_removal(monkeypatch):
    from note_analysis import LinkedReading

    calls = []

    def read(schema, prompt, data, *args, **kwargs):
        assert schema is LinkedReading
        calls.append(data["Запись"])
        acting = "Сделала" in data["Запись"]
        return schema(
            preferences=[],
            role_effect="нейтрально",
            stage="Практика" if acting else "Знакомство",
            evidence="Сделала анимацию" if acting else "Хочу",
            outcome="Клиент одобрил",
            reflection="Понравился монтаж",
        )

    def score(key):
        p = eco.person(1)
        return (eco.activity(1, key, p["revision"])["reading"] or {}).get("percent", 0)

    monkeypatch.setattr(eco.engine, "infer", read)
    for goal in ("Хочу освоить анимацию", "Хочу делать анимацию"):
        write("fact", category="Цель", text=goal, explore_key="motion", auto_profile=True)
        assert score("motion") == 10
    write(
        "fact",
        category="Опыт",
        text="Сделала анимацию. Клиент одобрил. Понравился монтаж.",
        explore_key="motion",
        auto_profile=True,
    )
    assert score("motion") == 80 and score("r0") == 0
    write(
        "edit",
        ref=eco.person(1)["facts"][0]["id"],
        text="Сделала анимацию.",
        category="Опыт",
        memory_route=0,
        auto_profile=True,
    )
    assert score("motion") == 10 and score("r0") == 60
    write("forget", ref=eco.person(1)["facts"][0]["id"])
    assert score("r0") == 0
    assert len(calls) == 4


def test_activity_progress_ignores_dates_and_duplicate_evidence():
    from note_analysis import analyse_activity

    entries = [
        {"activity_evidence": dict(stage="Повторная практика", outcome=True, reflection=True)}
    ]
    assert analyse_activity("Дизайнер", entries * 12)["percent"] == 100


def test_dialogue_isolation_context_and_confirmation(monkeypatch):
    calls = []

    def respond(schema, prompt, data, *args, **kwargs):
        calls.append(data)
        return schema(
            topic="Разбор работы",
            memory="",
            takeaway="",
            reply="Ответ на вопрос.",
            career_index=-1,
            career_effect="нет связи",
            category="Условия",
        )

    monkeypatch.setattr(eco.engine, "infer", respond)
    original = eco.person(1)
    write("chat", text="Старая переписка")
    a = write(
        "chat", thread=-1, text="Сравни роли?", chat_roles=["r0", "motion"], chat_focus="conditions"
    )
    b = write("chat", thread=-1, text="Я люблю работать в тишине. Что посоветуете?")
    assert a["thread"] != b["thread"]
    assert all(not data["Диалог"] for data in calls)
    write("chat", thread=a["thread"], text="А как устроен рабочий день?")
    assert calls[-1]["Диалог"] == [["Сравни роли?", "Ответ на вопрос."]]
    assert calls[-1]["Предмет разговора"] == [
        original["career"]["routes"][0]["role"],
        "Моушн-дизайнер",
    ]
    assert calls[-1]["Фокус сравнения"] == "conditions"
    p = eco.person(1)
    assert [m["thread"] for m in p["chat"]] == [0, a["thread"], b["thread"], a["thread"]]
    assert p["facts"] == original["facts"]
    assert p["chat"][2]["takeaway"] == "Я люблю работать в тишине."
    write("skip_memory", ref=p["chat"][2]["id"])
    assert eco.person(1)["chat"][2]["dismissed"]
    assert eco.person(1)["facts"] == original["facts"]
    assert "chat" not in eco.person(1, team=True)
    with pytest.raises(HTTPException) as err:
        write("chat", 2, thread=a["thread"], text="Чужая беседа")
    assert err.value.status_code == 404
    with pytest.raises(HTTPException):
        write("chat", thread=-1, chat_roles=["missing"], text="Вопрос")


def test_no_memory_from_question_or_hypothesis():
    reply = eco.Reply(
        topic="Условия работы",
        memory="работать",
        takeaway="Хочу работать в офисе.",
        reply="Сравним варианты.",
        career_index=-1,
        career_effect="нет связи",
        category="Цель",
    )
    for text in ("Где лучше работать?", "Если бы я мог работать из дома.", "Сравни две профессии."):
        assert eco.chat_memory(text, reply) == ("", "")


def test_mentor_inbox_and_observation():
    write("mentor_reply", text="Прошу проверить результат", role_key="r0")
    assert eco.team()["people"][0]["pending"] == 1
    assert not eco.person(2)["mentor_replies"]
    write("letter", text="Нравится работать самостоятельно", role_key="r0", observation=True)
    p = eco.person(1)
    letter = p["letters"][0]
    assert p["mentor_unread"] == 1 and not any(f.get("mentor_ref") for f in p["facts"])
    assert eco.team()["people"][0]["pending"] == 1
    assert p["mentor_note_unread"] == 1 and p["mentor_chat_unread"] == 0
    write("letter", text="Спасибо за работу, я посмотрю результат.", role_key="r0")
    assert eco.team()["people"][0]["pending"] == 0
    with pytest.raises(HTTPException):
        eco.mark_read(2, letter["id"])
    eco.mark_read(1, eco.person(1)["letters"][0]["id"])
    p = eco.person(1)
    assert p["mentor_note_unread"] == 1 and p["mentor_chat_unread"] == 0
    eco.mark_read(1, letter["id"])
    assert eco.person(1)["mentor_unread"] == 0
    write("fact", ref=letter["id"], category="О себе", text=letter["text"])
    assert eco.person(1)["facts"][0]["mentor_ref"] == letter["id"]
    with pytest.raises(HTTPException):
        write("mentor_reply", role_key="r90", text="Моя работа")


def test_practice_rounds(monkeypatch):
    monkeypatch.setenv("SOFIA_PLAN_PROVIDER", "local")
    monkeypatch.setattr(eco, "interpret_note", lambda *args: ({}, "интерес", True, None))
    for i in range(1, 21):
        p = eco.person(i)
        assert all(len(x["steps"]) == 3 for x in p["practice"].values())
        assert len(p["practice"]) == len(p["atlas"]) + 3
    task = dict(
        title="Проверить макет", task="Покажите один макет ученику.", check="Ученик назвал принцип."
    )
    plan = eco.advice.Plan(steps=[task] * 3)
    monkeypatch.setattr(eco.advice, "refresh", lambda *args: (plan, "Sofia"))

    def record(j):
        write(
            "fact",
            memory_route=0,
            practice_step=j,
            auto_profile=True,
            category="Опыт",
            text=f"Выполнила задание {j}",
        )

    record(0)
    with pytest.raises(HTTPException):
        record(0)
    step = eco.person(1)["practice"]["r0"]["steps"][0]
    write("plan_update", role_key="r0")
    result = eco.person(1)["practice"]["r0"]
    assert result["steps"][0] == step and result["steps"][1]["title"] == task["title"]
    write(
        "edit",
        ref=step["result"],
        memory_route=0,
        category="Опыт",
        auto_profile=True,
        text="Я разобрала презентацию",
    )
    updated = eco.person(1)["practice"]["r0"]["steps"][0]["result"]
    assert updated and updated != step["result"]
    write("forget", ref=updated)
    assert not eco.person(1)["practice"]["r0"]["steps"][0]["result"]
    for j in range(3):
        record(j)
    write("plan_update", role_key="r0")
    result = eco.person(1)["practice"]["r0"]
    assert result["cycle"] == 2 and not any(s["result"] for s in result["steps"])
    assert eco.team()["people"][0]["outcomes"] == 3


def test_chat_practice_and_opt_in(monkeypatch):
    task = dict(
        title="Оценить макет", task="Покажите один макет ученику.", check="Ученик назвал принцип."
    )
    reply = eco.PracticeReply(
        topic="Разбор работы",
        memory="",
        takeaway="",
        reply="Попробуйте новую задачу.",
        career_index=-1,
        career_effect="нет связи",
        category="Опыт",
        plan={"steps": [task] * 3},
    )
    monkeypatch.setattr(eco.engine, "infer", lambda *a, **kw: reply)
    monkeypatch.setattr(
        eco, "interpret_note", lambda *a: ({}, "интерес", True, {"stage": "Практика"})
    )
    opts = dict(thread=-1, chat_roles=["r0"], chat_focus="practice")
    write("chat", text="Я уже сравнила два макета. Что дальше?", **opts)
    assert not any(f.get("chat_ref") for f in eco.person(1)["facts"])
    write("chat", text="Я уже сравнила два макета. Что дальше?", auto_memory=True, **opts)
    p = eco.person(1)
    assert p["practice"]["r0"]["steps"][0]["title"] == task["title"]
    assert p["practice"]["r0"]["stage"] == "Практика"
    assert p["facts"][0]["text"] == "Я уже сравнила два макета."
    assert p["facts"][0]["chat_ref"] == p["chat"][-1]["id"]
    assert "chat" not in eco.person(1, True)
    write("chat", text="Если бы я могла, я бы попробовала. Как?", auto_memory=True, **opts)
    assert len(eco.person(1)["facts"]) == len(p["facts"])


def test_openai_consent_and_data_minimization(monkeypatch):
    monkeypatch.setenv("SOFIA_PLAN_PROVIDER", "openai")
    monkeypatch.setenv("OPENAI_API_KEY", "fake")
    write("fact", category="Цель", text="Личная цель участника")
    sent = []

    def post(url, **kw):
        sent.append(kw["json"])
        raise TimeoutError()

    monkeypatch.setattr(eco.advice.httpx, "post", post)
    with pytest.raises(HTTPException) as error:
        write("plan_update", role_key="r0")
    assert error.value.status_code == 422 and not sent
    prior = eco.person(1)["practice"]
    with pytest.raises(HTTPException) as error:
        write("plan_update", role_key="r0", allow_cloud=True)
    assert error.value.status_code == 503 and len(sent) == 1
    assert "Личная цель участника" not in sent[0]["input"]
    assert eco.person(1)["name"] not in sent[0]["input"]
    assert eco.person(1)["practice"] == prior
