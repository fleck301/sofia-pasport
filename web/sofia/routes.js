import { field, brief } from "./career-guide.js?v=90";
import { esc as h } from "./deck.js";
import { fit } from "./role-fit.js";
import { drawRoutes } from "./route-flow.js";

const titles = [
  "Замкнутое дерево",
  "Развилка",
  "Личный опыт",
  "Основания",
  "Сравнение",
  "Что изменится",
  "За пределами карты",
  "История",
  "Три состояния",
];
const phases = ["Исследование", "Сравнение", "Развитие"];
const $ = (s) => document.querySelector(s);
const num = (i) => String(i + 1).padStart(2, "0");
const label = (text) => '<div class="kicker">' + h(text) + "</div>";
const button = (text, id, cls = "link") =>
  '<button class="' + cls + '" data-route="' + id + '">' + h(text) + "</button>";
const catalog = {
  "Инженерия и дизайн изделий": [
    ["Инженер CAD", "Строит цифровые модели деталей и проверяет, как они собираются."],
    ["Инженер-механик", "Проектирует механизмы и рассчитывает нагрузки."],
    ["Дизайнер мебели", "Продумывает форму, материалы и сборку мебели."],
  ],
  "Пищевые технологии": [
    ["Технолог меню", "Подбирает состав блюд и проверяет технологию приготовления."],
    [
      "Специалист по сенсорной оценке",
      "Организует дегустации и сравнивает характеристики образцов.",
    ],
    ["Разработчик рецептур", "Меняет пропорции ингредиентов и проверяет стабильность продукта."],
  ],
  "Исследования и сервисы": [
    ["Исследователь рынка", "Проверяет, как люди выбирают товары и услуги."],
    ["CX-аналитик", "Разбирает обращения и выявляет проблемы обслуживания."],
    ["Дизайнер интерфейсов", "Проектирует экраны и проверяет сценарии использования."],
  ],
  "Звук и видеопроизводство": [
    ["Режиссёр монтажа", "Собирает отснятые сцены в связный рассказ."],
    ["Композитор для медиа", "Пишет музыку для игр, фильмов и рекламы."],
    ["3D-аниматор", "Создаёт движение объектов в трёхмерных сценах."],
  ],
  "Аналитика и данные": [
    ["BI-разработчик", "Собирает данные в отчёты и интерактивные панели."],
    ["Продуктовый аналитик", "Изучает поведение пользователей продукта."],
    ["Инженер данных", "Настраивает сбор, преобразование и хранение данных."],
  ],
  Образование: [
    ["Куратор курса", "Помогает ученикам двигаться по программе."],
    ["Продюсер курсов", "Координирует создание и запуск учебных программ."],
  ],
  "Редактура и тексты": [
    ["Научный редактор", "Проверяет точность публикаций и работу с источниками."],
    ["Выпускающий редактор", "Готовит материалы к публикации и координирует выпуск."],
  ],
  "Визуальные коммуникации": [
    ["Бренд-дизайнер", "Разрабатывает визуальный язык бренда."],
    ["Арт-директор", "Определяет стилистику проекта и руководит визуальной командой."],
  ],
  "Музейное дело": [
    ["Куратор выставок", "Подбирает экспонаты и выстраивает повествование выставки."],
    ["Музейный педагог", "Проводит занятия на основе музейной коллекции."],
  ],
  "Игры и локализация": [
    ["Сценарист игр", "Пишет диалоги и сюжетные линии."],
    ["Дизайнер квестов", "Придумывает задания и игровые ситуации."],
  ],
  Туризм: [
    ["Менеджер направления", "Подбирает размещение, транспорт и экскурсии."],
    ["Организатор экспедиций", "Планирует маршрут и логистику выездов."],
  ],
  "Город и геоданные": [
    ["Транспортный планировщик", "Моделирует потоки людей и транспорта."],
    ["Специалист по спутниковым снимкам", "Изучает изменения территории по изображениям."],
  ],
  "Контроль качества": [
    ["Аудитор процессов", "Проверяет соблюдение требований на производстве."],
    ["Инженер по испытаниям", "Разрабатывает методики проверки изделий."],
  ],
};
const preferences = [
  ["Мне больше нравится придумывать форму, чем собирать изделие.", 0, 3],
  ["Хочу проверять идеи на практике и собирать модели.", 3, 0],
  ["Мне интересно проводить интервью и разбирать отзывы.", 1, 5],
  ["Мне ближе поиск закономерностей в данных, чем общение.", 2, 1],
];
const choices = {
  "Инженер-конструктор": "Рассчитать механизм",
  "Инженер-прототипист": "Собрать и испытать",
  "Промышленный дизайнер": "Продумать форму",
  "Проектировщик макетов": "Сделать масштабную модель",
  "Сервис-дизайнер": "Изменить процесс обслуживания",
  "UX-исследователь": "Провести интервью",
};
const action = (r) => choices[r.role] || brief(r).result;
export function routesMode() {
  const n = Number(new URL(location.href).searchParams.get("routes"));
  return Number.isInteger(n) && titles[n - 1] ? n : 0;
}
const sessions = new Map();
function session(api) {
  const k = api.key("routes-" + routesMode());
  if (!sessions.has(k))
    sessions.set(k, {
      stage: 0,
      second: null,
      choice: null,
      scenario: null,
      accepted: false,
      day: 30,
      zoom: 1,
      pan: 0,
    });
  return sessions.get(k);
}
function view(s) {
  return routesMode() === 9 ? [1, 5, 6][s.stage] : routesMode();
}
function timeline(api) {
  const roles = api.roles;
  return [
    [1, "Отчёт", "Три направления исходного отчёта.", null, 0],
    [
      4,
      "Интерес",
      "Захотелось больше практики. В карту добавилась новая роль.",
      roles.find((r) => r.key === "prototype"),
      5,
    ],
    [
      9,
      "Опыт",
      "После интервью стало интереснее изучать поведение людей.",
      roles.find((r) => r.key === "research"),
      5,
    ],
    [
      14,
      "Совет",
      "Специалист предложил изучить клиентский путь.",
      roles.find((r) => r.key === "service"),
      0,
    ],
    [21, "Сомнение", "После практики захотелось проверить и другие направления.", roles[0], -5],
    [30, "Итог", "Открыт полный каталог. Можно сопоставить его с исходным отчётом.", null, 0],
  ];
}
export function scenarioRanking(api, rows) {
  const s = session(api),
    mode = view(s);
  const next = rows.map((r, rank) => {
    let result = {};
    if ((mode === 6 || s.accepted) && s.scenario !== null) {
      const [, plus, minus] = preferences[s.scenario];
      const scores = api.p.scores.map((v, i) =>
        Math.max(0, Math.min(100, v + (i === plus ? 20 : i === minus ? -18 : 0))),
      );
      result = fit({ ...api.p, scores }, r, r.facts);
    }
    if (([2, 5, 6].includes(mode) || s.accepted) && s.choice === r.index)
      result.score = Math.min(100, (result.score ?? r.score) + 5);
    if (mode === 8) {
      const event = timeline(api).find(
        ([day, , , role]) => role === api.roles[r.index] && day <= s.day,
      );
      result.future = !r.page && !event && s.day < 30;
      if (event) result.score = Math.max(0, Math.min(100, r.score + event[4]));
    }
    return { ...r, ...result, rank, old: r.score };
  });
  return next.sort((a, b) => Number(!!a.future) - Number(!!b.future) || b.score - a.score);
}

export function routeDemo(canvas, rows, selected, surface, choose, api) {
  const s = session(api),
    m = routesMode(),
    mode = view(s),
    body = document.body;
  const list = $(".careers"),
    items = [...list.children],
    right = $("#right"),
    tools = $("#gesture");
  const current = rows.find((r) => r.index === selected),
    family = rows.filter((r) => field(r) === field(current));
  const related = family.filter((r) => r !== current),
    second =
      rows.find((r) => r.index === s.second && r !== current) ||
      related[0] ||
      rows.find((r) => r !== current);
  const group = family.length > 1 ? family : [current];
  const change = (patch) => {
    Object.assign(s, patch);
    api.render();
  };
  body.dataset.routes = m;
  body.dataset.forest = "routes";
  const bar = document.createElement("div");
  bar.className = "forestBar";
  $("main").before(bar);
  titles.forEach((title, i) => {
    const el = document.createElement("button");
    el.innerHTML = "<b>" + num(i) + "</b>" + title;
    el.setAttribute("aria-pressed", m === i + 1);
    el.onclick = () => {
      const u = new URL(location.href);
      u.searchParams.set("routes", i + 1);
      history.replaceState(null, "", u);
      api.render();
    };
    bar.append(el);
  });
  const base = document.createElement("a"),
    u = new URL(location.href);
  u.searchParams.delete("routes");
  u.searchParams.set("forest", 6);
  base.href = u;
  base.textContent = "Оригинал 06 ↗";
  bar.append(base);
  const head = document.createElement("div");
  head.className = "routeHead";
  surface.parentElement.append(head);
  if (m === 9) {
    const tabs = document.createElement("div");
    tabs.className = "routeTabs";
    phases.forEach((name, i) => {
      const el = document.createElement("button");
      el.textContent = name;
      el.setAttribute("aria-pressed", s.stage === i);
      el.onclick = () => change({ stage: i, zoom: 1, pan: 0 });
      tabs.append(el);
    });
    head.append(tabs);
  }
  const title = document.createElement("small");
  head.append(title);
  const message = document.createElement("p");
  head.append(message);
  const panel = document.createElement("div");
  panel.className = "routePanel";
  const replace = (html) => {
    right.replaceChildren(panel);
    panel.innerHTML = html;
  };
  const compare = $("#left [data-do=compare]");
  if (m === 9 || mode === 5) {
    compare.removeAttribute("data-do");
    compare.textContent = mode === 5 ? "Поменять местами ⇄" : "Сравнить роли ↗";
    compare.onclick = () => {
      if (mode === 5) {
        s.second = current.index;
        choose(second.index);
      } else change({ stage: 1, second: null });
    };
  }
  const targets = [];
  function target(row, name, caption, click, pressed = false) {
    const b = document.createElement("button");
    b.className = "routeTarget";
    b.innerHTML = "<small>" + h(caption) + "</small>" + h(name);
    b.setAttribute("aria-pressed", pressed);
    b.onclick = click;
    surface.append(b);
    targets.push({ row, b });
  }
  const experience = (r) => r.facts[0]?.text || r.example;

  function quote(r) {
    const f = r.facts[0];
    return (
      '<div class="routeQuote">' +
      h(experience(r) || r.question || "Пока нет связанной записи.") +
      "<small>" +
      (f
        ? button("Открыть запись ↗", "fact")
        : r.page
          ? "PDF · стр. " + r.page
          : "Вопрос для уточнения") +
      "</small></div>"
    );
  }
  const evidenceState = (r) =>
    r.facts.length ? (r.adjustment < 0 ? 2 : 0) : r.example ? 0 : r.evidence?.length ? 1 : 3;
  const states = ["Есть пример", "Возможная связь", "Есть сомнение", "Пока нет данных"];
  const delta = (r) =>
    r.score === r.old ? "" : (r.score > r.old ? "+" : "") + String(r.score - r.old);
  const staged = s.scenario !== null || s.choice !== null;
  const actions = () =>
    button("Обновить демо", "accept", "primary") + button("Оставить как было", "reset");
  const answer = (r) => {
    if (mode === 2) api.choose(r.index);
    change({ choice: r.index, scenario: null, accepted: false });
  };
  const result = () =>
    s.choice === null
      ? ""
      : "<hr><strong>" +
        h(rows.find((r) => r.index === s.choice)?.role || "") +
        "</strong><p>Интерес к роли · до +5 пунктов в демо.</p>" +
        (s.accepted ? button("Сбросить пример", "reset") : actions());
  if (mode === 1) {
    message.textContent = related.length ? "" : "В списке пока нет другой роли этого направления.";
    if (s.accepted) {
      message.textContent = "Демо · новые оценки применены";
      const reset = document.createElement("button");
      reset.textContent = "Сбросить";
      reset.className = "link";
      reset.style.pointerEvents = "auto";
      reset.onclick = () => change({ scenario: null, choice: null, accepted: false });
      message.append(" · ", reset);
    }
    if (m === 9) {
      replace(
        label(field(current)) +
          "<h2>" +
          h(current.role) +
          "</h2><p>" +
          h(brief(current).description) +
          "</p>" +
          label(experience(current) ? "Ваш опыт" : "Уточнить связь") +
          quote(current) +
          button("Сравнить с другой ролью →", "compare", "primary"),
      );
    }
  }
  if (mode === 2) {
    message.textContent = related.length
      ? "Что вам хотелось бы делать чаще?"
      : "Что вы думаете об этом направлении?";
    if (related.length) {
      group.forEach((r) =>
        target(r, action(r), "Роль " + num(rows.indexOf(r)), () => answer(r), r.index === s.choice),
      );
    } else {
      target(
        current,
        "Хочу узнать больше",
        "Есть интерес",
        () => answer(current),
        s.choice === current.index,
      );
      target(
        current,
        "Пока отложить",
        "Вернуть оценки",
        () => change({ choice: null, skip: true }),
        !!s.skip && s.choice === null,
      );
    }
    replace(
      label("Развилка · демо") +
        "<h2>" +
        h(current.role) +
        "</h2><p>" +
        h(brief(current).description) +
        "</p>" +
        (s.choice === null
          ? "<p>" +
            (s.skip
              ? "Оценки сохранены без изменений."
              : "Выберите ответ на ветви, чтобы увидеть изменение в рейтинге.") +
            "</p>"
          : result()),
    );
  }
  if (mode === 3) {
    message.textContent = "От профессии к конкретному эпизоду";
    replace(
      label(field(current)) +
        "<h2>" +
        h(current.role) +
        "</h2><p>" +
        h(brief(current).description) +
        "</p>" +
        label(experience(current) ? "Связанный эпизод" : "Что стоит уточнить") +
        quote(current) +
        '<button class="primary" data-do="careerChat">Обсудить с Sofia</button>',
    );
  }
  if (mode === 4) {
    message.innerHTML =
      '<div class="routeLegend">' +
      states.map((t) => "<span><i></i>" + t + "</span>").join("") +
      "</div>";
    replace(
      label(states[evidenceState(current)]) +
        "<h2>" +
        h(current.role) +
        "</h2><p>" +
        h(brief(current).description) +
        "</p>" +
        quote(current) +
        "<small>Плотность зависит от записей и примеров. Процент показывает совпадение по анкете с поправкой на последний отклик.</small>" +
        (evidenceState(current) === 1 ? "<p>" + h(current.evidence[0].text) + "</p>" : "") +
        '<button data-do="careerChat" class="primary">Обсудить с Sofia</button>',
    );
  }
  if (mode === 5) {
    message.textContent = "Выберите вторую профессию слева. Первая закреплена.";
    const pair = [current, second];
    replace(
      label(
        "Сравнение · " +
          (field(current) === field(second) ? "одно направление" : "разные направления"),
      ) +
        pair
          .map(
            (r, i) =>
              '<h3 class="pairTitle">' +
              num(rows.indexOf(r)) +
              " / " +
              h(r.role) +
              " · " +
              r.score +
              "%</h3><p>" +
              h(brief(r).description) +
              "</p><small>Результат · " +
              h(brief(r).result) +
              "</small>",
          )
          .join("<hr>") +
        label("Что вам ближе?") +
        pair.map((r) => button(action(r), "pick" + r.index, "routeOption")).join("") +
        result() +
        (m === 9 ? button("Перейти к развитию →", "evolve", "primary") : ""),
    );
  }
  if (mode === 6) {
    message.textContent = staged
      ? "Серый след — исходное место, цвет — новый рейтинг."
      : "Выберите пример сообщения для Sofia.";
    replace(
      label("Сценарий · без записи в паспорт") +
        "<h2>" +
        (s.accepted ? "Карта обновлена" : "Что изменится?") +
        "</h2>" +
        preferences
          .map(
            ([txt], i) =>
              '<button class="routeOption" aria-pressed="' +
              (s.scenario === i) +
              '" data-route="scenario' +
              i +
              '">' +
              txt +
              "</button>",
          )
          .join("") +
        (staged
          ? "<hr><strong>" +
            h(rows[0].role) +
            " · " +
            rows[0].score +
            "%</strong><p>Изменились оценки у " +
            rows.filter((r) => r.old !== r.score).length +
            " из " +
            rows.length +
            " профессий.</p>" +
            (s.scenario !== null
              ? "<small>" +
                h(api.p.axes[preferences[s.scenario][1]]) +
                " +20 · " +
                h(api.p.axes[preferences[s.scenario][2]]) +
                " −18. Диапазон 0–100.</small>"
              : "<small>Отклик из сравнения · до +5 пунктов.</small>") +
            (s.accepted ? button("Сбросить пример", "reset") : actions())
          : "<small>Предварительный расчёт на основе анкеты.</small>") +
        (m === 9 ? button("К исследованию ↗", "explore") : ""),
    );
  }
  if (mode === 7) {
    const more = (catalog[field(current)] || []).filter(
      ([name]) => !rows.some((r) => r.role === name),
    );
    const detail = more[s.extra];
    message.textContent = "Отдалите карту, чтобы увидеть смежные специальности.";
    more.forEach(([name], i) =>
      target(current, name, "Вне рейтинга", () => change({ extra: i }), i === s.extra),
    );
    replace(
      label(detail ? "Смежная специальность" : field(current)) +
        "<h2>" +
        h(detail?.[0] || current.role) +
        "</h2><p>" +
        h(detail?.[1] || brief(current).description) +
        "</p>" +
        (detail
          ? "<small>Этой специальности нет в вашем рейтинге. Совпадение пока не рассчитано.</small>" +
            button("Вернуться к исходной роли", "back")
          : "") +
        button("Показать ещё " + more.length + " ↗", "expand", "primary"),
    );
  }
  if (mode === 8) {
    const events = timeline(api);
    message.textContent = "Демо · день " + s.day + " из 30";
    const slider = document.createElement("input");
    Object.assign(slider, { type: "range", min: 1, max: 30, value: s.day });
    slider.setAttribute("aria-label", "День истории");
    head.append(slider);
    const dates = document.createElement("div");
    dates.className = "dates";
    head.append(dates);
    events.forEach(([day]) => {
      const el = document.createElement("button");
      el.textContent = day;
      el.onclick = () => change({ day });
      dates.append(el);
    });
    const history = () => {
      const e = events.filter(([day]) => day <= s.day).at(-1);
      replace(
        label("Сценарий · день " + e[0]) +
          "<h2>" +
          h(e[1]) +
          "</h2><p>" +
          h(e[2]) +
          "</p>" +
          (e[3] ? "<strong>" + h(e[3].role) + "</strong>" : "") +
          "<hr>" +
          label("Выбрано на карте") +
          "<h3>" +
          h(current.role) +
          "</h3><p>" +
          h(brief(current).description) +
          "</p><small>Пример хронологии. Реальные записи не меняются.</small>",
      );
    };
    history();
    slider.oninput = () => {
      s.day = +slider.value;
      message.textContent = "Демо · день " + s.day + " из 30";
      history();
      flow.history(
        scenarioRanking(
          api,
          rows.map((r) => ({ ...r, score: r.old })).sort((a, b) => a.rank - b.rank),
        ),
      );
    };
    slider.onchange = () => {
      api.render();
      $(".routeHead input")?.focus({ preventScroll: true });
    };
  }
  panel.onclick = (e) => {
    const id = e.target.closest("[data-route]")?.dataset.route;
    if (!id) return;
    if (id === "fact")
      api.modal(label(current.facts[0].category) + "<p>" + h(current.facts[0].text) + "</p>");
    if (id === "compare") change({ stage: 1, second: null });
    if (id === "evolve") change({ stage: 2 });
    if (id === "explore") change({ stage: 0, zoom: 1, pan: 0 });
    if (id.startsWith("pick")) answer(rows.find((r) => r.index === +id.slice(4)));
    if (id.startsWith("scenario"))
      change({ scenario: +id.slice(8), choice: null, accepted: false });
    if (id === "accept") change({ accepted: true });
    if (id === "reset") change({ scenario: null, choice: null, accepted: false });
    if (id === "back") change({ extra: null });
    if (id === "expand") change({ zoom: 0.7 });
  };
  function select(r) {
    if (mode === 5) {
      if (r !== current) change({ second: r.index });
      return;
    }
    if (r === current) return;
    s.extra = null;
    s.second = null;
    s.skip = false;
    if (mode === 2 && !s.accepted) s.choice = null;
    choose(r.index);
  }
  items.forEach((item, i) => {
    const r = rows[i];
    item.removeAttribute("data-do");
    item.onclick = () => select(r);
    if (delta(r))
      item
        .querySelector("strong")
        .insertAdjacentHTML("beforebegin", "<small>" + delta(r) + "</small>");
    if (r.future) {
      item.querySelector("strong").textContent = "—";
      item.title = "В этом сценарии профессия появится позже";
    }
  });
  const rect = items[rows.indexOf(current)].getBoundingClientRect(),
    box = list.getBoundingClientRect();
  list.scrollTop += rect.top - box.top + (rect.height - box.height) / 2;
  const flow = drawRoutes({
    canvas,
    surface,
    tools,
    head,
    items,
    list,
    rows,
    current,
    second,
    targets,
    mode,
    s,
    select,
    evidenceState,
  });
  return () => {
    flow.dispose();
    head.remove();
    bar.remove();
    delete body.dataset.routes;
    delete body.dataset.forest;
    body.classList.remove("related");
  };
}
