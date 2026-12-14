"""Add the 20 fictional histories once, without replacing existing records."""

import json
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta

import ecosystem as e

KEY = "walkthrough-1"
# Days since last activity, shared energy levels, preference, journal, outcomes, mentor note.
STORIES = [
    (
        0,
        "345",
        "mentor",
        "Хочу объяснять решения через вопросы и давать ученику время подумать.",
        [],
        "В разборе оставьте место для собственной версии ученика. Спросите, что он поменял бы первым.",
    ),
    (
        0,
        "32",
        "analyse",
        "Мне нравится сверять сроки доставки, но сегодня сложно сосредоточиться на большой таблице.",
        [
            "Сравнил ожидание на двух маршрутах. На втором медиана меньше, хотя один заказ ждали вдвое дольше."
        ],
        "Одна задержка сильно меняет максимум. На встрече покажите рядом медиану и число заказов.",
    ),
    (
        1,
        "343",
        "hands",
        "Я лучше понимаю конструкцию, когда могу собрать и проверить её руками.",
        [
            "С педагогом собрала два варианта захвата и сделала пять попыток с каждым.",
            "Второй вариант удержал стакан четыре раза из пяти. Мне понравилось искать причину срыва.",
        ],
        "Вы меняли по одному параметру. Сохраните схему с двумя положениями шарнира, она хорошо объясняет результат.",
    ),
    (
        13,
        "432",
        "create",
        "Хочу собрать небольшой фильм из звуков города и статичных планов.",
        [],
        "",
    ),
    (
        1,
        "234",
        "organise",
        "Люблю разбивать финансовую задачу на небольшие понятные шаги.",
        [
            "Составила задачу про сезонные расходы и дала её двум слушателям.",
            "Оба решили задачу, но по-разному поняли слово «период».",
            "Добавила даты. В повторной проверке оба выбрали один период. Мне понравилось улучшать задачу по обратной связи.",
        ],
        "Пример с датами показывает, как вы находите неоднозначность в условии. Сохраните обе версии.",
    ),
    (
        0,
        "34",
        "hands",
        "Мне интересно проверять рецептуру на маленьких порциях.",
        ["Посчитал выход и стоимость двух вариантов соуса. Первый дешевле на порцию."],
        "",
    ),
    (
        0,
        "432",
        "people",
        "Мне легче писать короткие тексты, когда я слышу, как их понимают люди.",
        [
            "Показала две подписи кнопки трём людям. Со второй все верно предсказали следующий экран."
        ],
        "Вы проверили, совпадает ли ожидание с действием. В следующем макете оставьте только одну кнопку и посмотрите, справится ли человек без подсказки.",
    ),
    (
        2,
        "345",
        "organise",
        "Мне интересно систематизировать детали и видеть следы ремонта.",
        [
            "Сделал схему потёртостей стула по фотографиям.",
            "Нашёл два разных вида креплений, но по одному снимку нельзя подтвердить дату замены.",
        ],
        "На схеме отдельно обозначьте видимые следы и предположения о времени ремонта.",
    ),
    (
        7,
        "33",
        "create",
        "Хочу сохранить характер персонажа в коротких репликах.",
        ["Перевела шесть фраз. Две пришлось сократить до сорока знаков."],
        "",
    ),
    (
        0,
        "455",
        "people",
        "Мне нравится проводить людей по знакомым местам и слушать, что они замечают.",
        [
            "Прошёл маршрут в обе стороны и отметил четыре места для остановки.",
            "Группа выбрала обратный путь из-за тени. Понравилось обсуждать маршрут на месте.",
            "Повторил прогулку утром. С новой остановкой уложились в сорок минут.",
        ],
        "Из двух прогулок получился маршрут с запасным вариантом. Это можно показать на одной карте.",
    ),
    (11, "32", "learn", "Изучаю, как давать подсказки без готового решения.", [], ""),
    (
        4,
        "321",
        "create",
        "Хочу сравнить звучание одной реплики в разном темпе.",
        ["Собрал две заставки из одного фрагмента. В быстрой версии голос теряется."],
        "",
    ),
    (
        1,
        "345",
        "analyse",
        "Мне нравится разбирать данные и убирать с графика лишние обозначения.",
        [
            "Собрала два варианта одного графика для разных читателей.",
            "С подписями на линии читатели быстрее нашли максимум. Мне понравилось проверять, как читают график.",
        ],
        "Уточните, одинаковый ли вопрос вы задавали обеим группам. Это важно для сравнения.",
    ),
    (
        6,
        "332",
        "analyse",
        "Мне интересно отмечать повторяющиеся эпизоды матча.",
        ["Разметил события первого тайма. Запутался в спорных передачах."],
        "Выберите один критерий спорной передачи и разметьте ещё раз только пять минут записи.",
    ),
    (
        14,
        "43",
        "hands",
        "Мне удобнее рисовать с натуры, когда вижу строение объекта.",
        [],
        "",
    ),
    (
        2,
        "344",
        "mentor",
        "Мне интересно давать обратную связь новым коллегам.",
        [
            "Мы дважды разыграли уточнение запроса и поменялись ролями.",
            "После открытого вопроса коллега привёл конкретный пример. Понравилось слушать и уточнять.",
        ],
        "Сохраните формулировку вопроса, после которого появился пример.",
    ),
    (
        8,
        "432",
        "analyse",
        "Изучаю способы сравнить два городских маршрута по длине тени.",
        [],
        "",
    ),
    (
        12,
        "32",
        "organise",
        "Хочу навести порядок в описаниях рабочих процессов.",
        ["Нарисовал два варианта расположения столов для сборки заказа."],
        "",
    ),
    (
        0,
        "345",
        "create",
        "Мне нравится менять композицию кадра при естественном освещении.",
        [
            "Сняла десерт с трёх сторон при свете из окна.",
            "На боковом свете лучше видна фактура. Мне понравилось работать с отражателем.",
            "Повторила кадр утром и уменьшила блики. В серии сохранился один тон.",
        ],
        "Серия с разным светом показывает ваш выбор. Добавьте к ней короткую схему съёмки.",
    ),
    (
        5,
        "332",
        "organise",
        "Мне интересно упрощать инструкции и проверять порядок действий.",
        ["Написал пять шагов для настройки таймера. На третьем шаге читатель остановился."],
        "",
    ),
]


def add_story(c, i, story, now):
    idle, energy, axis, note, results, mentor = story
    count = 0
    p = e.profile(c, i)
    if p["fresh"]:
        return 0
    role = p["career"]["routes"][0]
    steps = e.advice.current(p, "r0", role)["steps"]
    # Compress the history on a just-renewed subscription.
    span = max(0, 29 - e.pulse(c, i)["days"] - idle)
    last = now - timedelta(days=idle, minutes=5)

    def add(t, kind, **body):
        nonlocal count
        at = last - timedelta(days=round(min(10, span) * (1 - t)), minutes=round((1 - t) * 50))
        count += 1
        body.update(scenario=KEY)
        return c.execute(
            "insert into log(person,kind,body,at) values(?,?,?,?)",
            (i, kind, json.dumps(body, ensure_ascii=False), at.isoformat()),
        ).lastrowid

    def fact(t, category, text, stage, **kw):
        return add(
            t,
            "fact",
            text=text,
            category=category,
            career_index=0,
            career_effect="интерес",
            memory_signals={axis: 1},
            analysed=True,
            activity_evidence={
                "stage": stage,
                "outcome": category == "Опыт"
                and any(
                    q in text
                    for q in (
                        "все",
                        "быстрее",
                        "меньше",
                        "дешевле",
                        "Понравилось",
                        "Понравил",
                        "повторной",
                        "поняли",
                        "лучше",
                        "теряется",
                        "выбрала",
                        "удержал",
                        "остановился",
                        "сохранился",
                    )
                ),
                "reflection": "понравилось" in text.lower(),
            },
            **kw,
        )

    add(0, "checkin", ref=int(energy[0]))
    link = {}
    if i in (3, 5, 7, 8, 10, 13, 16, 19):
        message = add(
            0.12,
            "chat",
            thread=-1,
            topic=role["role"],
            chat_roles=["r0"],
            chat_focus="",
            text=note + " Как это проверить?",
            reply=role["trial"] + " " + role["criterion"],
            sources=[],
            takeaway=note,
            memory=note,
            category="Интерес",
            career_index=0,
            career_effect="интерес",
        )
        link = {"chat_ref": message, "ref": message}
    fact(
        0.15,
        "Интерес",
        note,
        "Подготовка" if "Изучаю" in note else "Знакомство",
        **link,
    )
    if len(energy) > 2:
        add(0.33, "checkin", ref=int(energy[1]))
    ref = 0
    for j, result in enumerate(results):
        if not steps[j]["result"]:
            ref = fact(
                0.42 + 0.13 * j,
                "Опыт",
                result,
                "Практика" if j < 2 else "Повторная практика",
                practice_step=j,
                cycle=p["plans"].get("r0", {}).get("cycle", 1),
                assignment=steps[j]["title"],
                role=role["role"],
            )

    def letter(t, text, observation):
        return add(
            t,
            "letter",
            plan=4,
            text=text,
            observation=observation,
            role=role["role"],
            role_key="r0",
        )

    if mentor:
        m = letter(0.72, mentor, True)
        if i in (3, 5, 10, 16):
            add(
                0.74,
                "fact",
                category="О себе",
                text=mentor,
                mentor_ref=m,
                ref=m,
                role=role["role"],
            )
    if i in (3, 5, 7, 8, 10, 13, 14, 16, 19, 20):
        add(
            0.78,
            "mentor_reply",
            ref=ref,
            role=role["role"],
            role_key="r0",
            text="Посмотрите мой результат по заданию «"
            + steps[len(results) - 1]["title"]
            + "». Что улучшить?",
        )
        if i in (5, 8, 10, 16, 19):
            msg = letter(0.82, "Спасибо за результат. " + role["criterion"], False)
            if i in (5, 10, 16):
                add(
                    0.89,
                    "reaction",
                    ref=msg,
                    text="Выполнено" if i == 10 else "Попробую",
                )
    add(1, "checkin", ref=int(energy[-1]))
    return count


def populate(c):
    c.execute("begin immediate")
    if c.execute("select 1 from settings where k=?", (KEY,)).fetchone():
        return 0
    now = datetime.now().astimezone()
    count = 0
    for i, story in enumerate(STORIES, 1):
        count += add_story(c, i, story, now)
    fixtures = e.ROOT / "data" / "walkthrough-qwen.json"
    for i, kind, result in json.loads(fixtures.read_text()):
        if not e.profile(c, i)["fresh"]:
            e.log(c, i, kind, dict(result, scenario=KEY, model="sofia-qwen"))
            count += 1
    c.execute("insert into settings values(?,?)", (KEY, now.isoformat()))
    return count


if __name__ == "__main__":
    with closing(e.connect()) as c, c:
        backup = e.DB.with_suffix(".before-walkthrough.db")
        if not backup.exists():
            with closing(sqlite3.connect(backup)) as b:
                c.backup(b)
        print("Added events:", populate(c))
