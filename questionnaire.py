"""Synthetic inventory. Ratings represent preferences, not demonstrated abilities."""

from assessment import EXTRA, LABELS, analyse
from folios import AXES

QUESTIONS = [
    [
        "Мне нравится создавать новые формы",
        "Мне интересно искать необычные решения",
        "Мне нравится работать с образами",
        "Мне интересно придумывать несколько вариантов",
    ],
    [
        "Мне нравится знакомиться с людьми",
        "Мне интересно объяснять идеи",
        "Мне нравится обсуждать решения",
        "Мне важно получать обратную связь",
    ],
    [
        "Мне интересно находить закономерности",
        "Мне нравится проверять гипотезы",
        "Мне интересно сопоставлять данные",
        "Мне нравится разбираться в причинах",
    ],
    [
        "Мне нравится работать с материалами",
        "Мне интересно создавать модели",
        "Мне нравится настраивать инструменты",
        "Мне интересно испытывать результат на практике",
    ],
    [
        "Мне нравится планировать этапы",
        "Мне интересно распределять ресурсы",
        "Мне нравится упорядочивать информацию",
        "Мне интересно контролировать сроки",
    ],
    [
        "Мне нравится самому выбирать метод",
        "Мне комфортно работать в одиночку",
        "Мне нравится принимать решения",
        "Мне удобно планировать время самостоятельно",
    ],
]
CONDITIONS = [
    "Мне комфортно много общаться в течение дня",
    "Мне подходит частое переключение на срочные задачи",
    "Мне комфортно работать с неполными требованиями",
    "Мне подходит длительная подготовка перед началом работы",
    "Мне нравятся сложные задачи с несколькими зависимостями",
    "Мне подходит работа с высокой самостоятельностью",
]


def build(person):
    groups = [*QUESTIONS, CONDITIONS, *(q for _, q in EXTRA)]
    ratings = person.pop("ratings")
    if len(groups) != len(ratings):
        raise ValueError("Неверное число разделов анкеты")
    survey = []
    for title, questions, values in zip(
        [*AXES, "Условия работы", *(k for k, _ in EXTRA)], groups, ratings, strict=True
    ):
        if len(questions) != len(values) or any(
            type(v) is not int or not 1 <= v <= 6 for v in values
        ):
            raise ValueError(f"Неверные ответы в разделе {title}")
        survey.append(dict(title=title, questions=questions, answers=values))
    scores = [5 * (sum(group) - 4) for group in ratings[:6]]
    describe(person, survey, scores, analyse(ratings))


def describe(person, survey, scores, portrait):
    high, second, *_, low = sorted(range(6), key=lambda n: -scores[n])
    conditions = survey[6]["answers"]
    person.update(
        survey=survey,
        scores=scores,
        portrait=portrait,
        bio=f"Ведущие интересы — {AXES[high].lower()} и {AXES[second].lower()}.",
        proof=f"Самая высокая оценка интереса по шкале «{AXES[high]}» — {scores[high]} из 100.",
        limit=f"Предпочтительный уровень общения — {conditions[0]} из 6, самостоятельности — {conditions[5]} из 6.",
        impression=f"Интересы по профилю — {', '.join(person['tags']).lower()}.",
        barrier=f"Наименее выраженный интерес — «{AXES[low]}», {scores[low]} из 100.",
        step=f"Сравнить направления «{person['roles'][0]}» и «{person['roles'][1]}».",
    )


def revise(base, ratings):
    updated = dict(base, ratings=ratings)
    build(updated)
    if any(updated["portrait"][i]["values"] != base["portrait"][i]["values"] for i in (0, 1, 2)):
        style, team = updated["portrait"][1:3]
        methods = [
            "сравниваю возможные объяснения",
            "ищу несколько вариантов",
            "разбираюсь в связях между частями",
            "проверяю детали",
            "пробую разные способы решения",
        ]
        contribution = [
            "предлагать первый шаг",
            "углубляться в сложную часть задачи",
            "объяснять коллегам, как выполнить задачу",
            "согласовывать работу участников",
        ]
        parts = []
        for card, prefix, options in [
            (style, "В новой задаче сначала ", methods),
            (team, "В команде предпочитаю ", contribution),
        ]:
            values = card["values"]
            if max(values) >= 60 and min(values) < max(values):
                parts.append(prefix + options[values.index(max(values))] + ".")
        updated["approach"] = (
            " ".join(parts)
            or "Единого предпочтительного способа работы по ответам пока не выделяется."
        )
    return updated


def differences(before, after):
    changes = []
    for old, new in zip(before["portrait"], after["portrait"], strict=True):
        for label, a, b in zip(old["labels"], old["values"], new["values"], strict=True):
            if a != b:
                changes.append(f"{old['title']} · {label} {a} → {b}")
    return changes


# One step corresponds to one answer moving by one point in a four-item scale.
# Keep the original inventory intact. Replay only the current versions of notes.
MEMORY_SCALES = {
    "create": (0, 0),
    "people": (0, 1),
    "analyse": (0, 2),
    "hands": (0, 3),
    "organise": (0, 4),
    "autonomy": (3, 1),
    "team": (4, 0),
    "urgent": (4, 1),
    "remote": (4, 4),
    "focus": (4, 5),
    "mentor": (2, 2),
    "learn": (3, 2),
}


def apply_memory(p):
    if not p["survey"]:
        return
    step, limit = 5, 15
    p["memoryPolicy"] = dict(step=step, limit=limit)

    def offset(count):
        return max(-limit, min(limit, count * step))

    def level(value, count):
        return max(0, min(100, value + offset(count)))

    counts = dict.fromkeys(MEMORY_SCALES, 0)
    for f in reversed(p["facts"]):
        if f["category"] == "Самочувствие":
            continue
        signals = f.get("memory_signals", {})
        # Entries saved before automatic interpretation have one confirmed value.
        if f.get("memory_signal"):
            signals = {f["memory_signal"]: -1 if f["memory_effect"] == "сомнение" else 1}
        for key, sign in signals.items():
            if key not in counts or sign not in (-1, 1):
                continue
            section, index = MEMORY_SCALES[key]
            base = p["portrait"][section]["values"][index]
            before = level(base, counts[key])
            counts[key] += sign
            after = level(base, counts[key])
            if before != after:
                f.setdefault("impacts", []).append(
                    dict(label=LABELS[section][index], before=before, after=after)
                )
    offsets = {}
    scores = list(p["scores"])
    scales = []
    for key, (section, index) in MEMORY_SCALES.items():
        base = p["portrait"][section]["values"][index]
        delta = offset(counts[key])
        axis = index if section == 0 else 5 if key == "autonomy" else None
        scales.append(dict(key=key, label=LABELS[section][index], base=base, axis=axis))
        if delta:
            offsets[section, index] = delta
            if axis is not None:
                scores[axis] = level(scores[axis], counts[key])
    p["memoryScales"] = scales
    p["surveyScores"] = p["scores"]
    if offsets:
        ratings = [s["answers"] for s in p["survey"]]
        describe(p, p["survey"], scores, analyse(ratings, offsets))
        for f in p["facts"]:
            key = {-1: "bio", -2: "proof", -6: "barrier"}.get(f["id"])
            if key:
                f["text"] = p[key]
