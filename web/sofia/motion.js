import { apiFetch } from "./api-fetch.js";
import { notice } from "./mentor.js?v=2";
import { writeAction } from "./memory.js?v=7";
import { adviceScreen } from "./advice.js?v=3";
import { compose as startDialogue, dialogue } from "./dialogues.js?v=4";
import { portraitSections } from "./portrait-analysis.js?v=4";
import * as review from "./personal-compare.js?v=21";
import { exitIcon } from "./pair.js?v=7";
import { routesMode, routeDemo, scenarioRanking } from "./routes.js?v=2";
import { forestMode, forest } from "./forest.js?v=120";
import { concept, forecast, showConcept } from "./concepts.js";
import { grow, growthNumber } from "./growth.js?v=2";
import { treeNumber, preview, showTrees } from "./trees.js?v=1";
import { gallery } from "./map-gallery.js?v=2";
import { esc as h } from "./deck.js";
import { effect } from "./motion-effects.js?v=105";
import { fit } from "./role-fit.js?v=2";

import { brief, field } from "./career-guide.js?v=90";
export { effect };
const $ = (s) => document.querySelector(s),
  art = $("#art"),
  surface = $("#surface"),
  gesture = $("#gesture"),
  left = $("#left"),
  right = $("#right"),
  canvas = $("#tree");
let api,
  p,
  move,
  role,
  cleanup,
  day,
  layer = -1,
  scan = 0.12;
const num = (i) => String(i).padStart(2, "0");
const r = () => api.roles[role];
const label = (s) => '<div class="kicker">' + h(s) + "</div>";
const button = (s, cmd, style = "link") =>
  `<button class="${style}" data-do="${cmd}">${h(s)}</button>`;
const info = (a, b, c) => label(a) + "<h2>" + h(b) + "</h2><p>" + h(c) + "</p>";
const actions = (...items) => '<div class="actions">' + items.join("") + "</div>";
const fact = (cat) => p.facts.find((f) => f.category === cat)?.text;
function state(id, u) {
  effect.values.set([id, u, 0, 0]);
  art.dispatchEvent(
    new CustomEvent("resonate", { detail: id === 3 ? [1, 3] : [Math.round(u * 100), 101] }),
  );
}
function slide(axis, help, callback, guide = true) {
  surface.dataset.drag = axis;
  if (guide) surface.innerHTML = '<div class="guide ' + axis + '"></div>';
  gesture.innerHTML =
    '<input type="range" min="0" max="1000" aria-label="' + h(help) + '">' + h(help);
  const slider = gesture.querySelector("input");
  if (axis === "x") slider.classList.add("accessible");
  move = (u) => {
    u = Math.min(1, Math.max(0, u));
    slider.value = u * 1000;
    const line = $(".guide");
    if (line) line.style[axis === "x" ? "left" : "top"] = 10 + 80 * u + "%";
    callback(u);
  };
  slider.oninput = () => move(slider.value / 1000);
}
function drag(e) {
  const box = surface.getBoundingClientRect();
  move?.(
    ((surface.dataset.drag === "x"
      ? (e.clientX - box.left) / box.width
      : (e.clientY - box.top) / box.height) -
      0.1) /
      0.8,
  );
}
surface.onpointerdown = (e) => {
  if (!move || e.target.closest("button")) return;
  surface.setPointerCapture(e.pointerId);
  drag(e);
};
surface.addEventListener("pointermove", (e) => {
  if (surface.hasPointerCapture(e.pointerId)) drag(e);
});

function passport() {
  const count = p.portrait.length;
  left.innerHTML =
    label((p.age < 18 ? "Sofia Junior" : "Sofia Pro") + " · " + p.age) +
    "<h1>" +
    h(p.name) +
    "</h1>" +
    label("Хочу") +
    "<p>" +
    h(fact("Цель") || p.career.drive) +
    "</p>" +
    label("Подход") +
    "<p>" +
    h(p.approach) +
    "</p>" +
    '<div class="chapters">' +
    p.portrait
      .map(
        (c, i) =>
          '<button class="item" data-do="scan:' +
          i +
          '"><b>' +
          num(i + 1) +
          "</b>" +
          h(c.title) +
          "</button>",
      )
      .join("") +
    "</div>" +
    actions(api.pdf());
  const sections = portraitSections(right, p);
  cleanup = sections.dispose;
  let last = -1;
  slide("y", "Проведите по силуэту сверху вниз", (u) => {
    scan = u;
    const i = Math.min(count - 1, Math.floor(u * count));
    state(i === 5 ? 16 : 1, 0.1 + 0.8 * u);
    if (i === last) return;
    last = i;
    left.querySelectorAll(".item").forEach((el, j) => {
      el.classList.toggle("active", j === i);
      el.setAttribute("aria-pressed", j === i);
    });
    sections.select(i);
  });
  move(scan);
}
const dateOnly = (s) => Date.parse(s.slice(0, 10) + "T00:00:00Z") / 86400000;
const format = (n) =>
  new Date(n * 86400000).toLocaleDateString("ru", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
function historyView() {
  const layers = ["Все записи", ...api.categories];
  const begin = dateOnly(p.subscription.expiry) - 30;
  const now = Math.max(1, Math.min(30, 31 - p.subscription.days));
  day ??= now;
  const revisions = p.assessments.map((f) => ({
    ...f,
    survey: true,
    category: "Анкета",
    text: f.changes.join(" · ") || "Обновлены ответы на вопросы анкеты.",
  }));
  const records = [...revisions, ...p.facts.filter((f) => f.id > 0)]
    .sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id)
    .map((f) => ({ ...f, day: Math.max(1, Math.min(now, 1 + dateOnly(f.at) - begin)) }));
  records.push({
    survey: true,
    category: "Анкета",
    day: 1,
    text: "Вы прошли профориентацию. По вашим ответам Sofia составила первый портрет и подобрала профессии.",
  });
  left.innerHTML =
    label("Память паспорта") +
    "<h1>Моя история</h1><p class='muted'>" +
    format(begin) +
    " — " +
    format(begin + 29) +
    "</p>" +
    '<div id="filters" class="chapters">' +
    layers
      .map(
        (s, i) =>
          '<button class="item" data-do="layer:' +
          i +
          '">' +
          (i ? "<b>" + num(i) + "</b>" : "") +
          s +
          "<span></span></button>",
      )
      .join("") +
    "</div>" +
    actions(writeAction("Добавить запись"));
  const last = p.subscription.checkins?.at(-1);
  left.insertAdjacentHTML(
    "beforeend",
    '<details class="shareEnergy"><summary>Самочувствие для ментора' +
      (last ? " · " + last.value + "/5" : "") +
      "</summary>" +
      "<small>Сколько сейчас сил? 1 — мало, 5 — много. Команда увидит только оценку.</small><form>" +
      [1, 2, 3, 4, 5]
        .map(
          (v) =>
            '<label><input required type="radio" name="energy" value="' +
            v +
            '"><span>' +
            v +
            "</span></label>",
        )
        .join("") +
      "<button>Поделиться ↗</button></form></details>",
  );
  $(".shareEnergy form").onsubmit = (e) => {
    e.preventDefault();
    api.save({ kind: "checkin", ref: +e.currentTarget.elements.energy.value }, "about");
  };
  gesture.innerHTML =
    '<div class="timeline"><output for="day"></output><div id="days">' +
    Array.from(
      { length: 30 },
      (_, j) => '<button aria-label="День ' + (j + 1) + '" data-do="day:' + (j + 1) + '"></button>',
    ).join("") +
    '</div><input id="day" type="range" min="1" max="30" aria-label="День подписки"><div class="ends"><span>День 1</span>' +
    button(p.subscription.days ? "Сегодня" : "Конец периода", "today") +
    "<span>День 30</span></div></div>";
  const slider = $("#day");
  right.innerHTML =
    '<div class="kicker" id="when"></div><h2 id="journalDate"></h2><div class="scroll journal"></div>';
  function entry(f) {
    const role = api.roles.find((r) => r.key === api.source(f));
    const privateNote = f.category === "Самочувствие";
    const origin = privateNote
      ? "Только для вас"
      : f.assignment
        ? "Задание · " + h(f.assignment)
        : f.mentor_ref
          ? "От ментора"
          : f.chat_ref
            ? "Вывод из чата с Sofia"
            : "";
    const effect = f.explore_effect || f.career_effect;
    const direction = effect === "сомнение" ? "↓ " : effect === "интерес" ? "↑ " : "";
    const tags = (f.impacts || []).map((x) => x.label + " · " + x.before + " → " + x.after);
    if (role) tags.push(direction + role.role);
    if (f.analysed === false) tags.push("Sofia недоступна. Сохранено без пересчёта.");
    return (
      "<article>" +
      label(f.category + " · " + format(begin + f.day - 1)) +
      (origin ? "<small>" + origin + "</small>" : "") +
      "<p>" +
      h(f.text) +
      "</p>" +
      (tags.length ? '<small class="noteImpact">' + h(tags.join("  /  ")) + "</small>" : "") +
      (f.survey
        ? '<a class="link" href="#passport">К паспорту ↗</a>'
        : actions(
            api.button("edit", "Изменить", f.id),
            privateNote ? "" : button("Обсудить", "ask:" + f.id),
            api.button("forget", "Убрать", f.id, "forgetLink"),
          )) +
      "</article>"
    );
  }
  function paint(value) {
    day = value;
    slider.value = day;
    state(3, (day - 1) / 29);
    const available = records.filter((f) => f.day <= day);
    const matches = (f) => !layer || f.category === layers[layer];
    const filtered = available.filter(matches);
    $("#filters")
      .querySelectorAll("button")
      .forEach((el, i) => {
        el.classList.toggle("active", i === layer);
        el.setAttribute("aria-pressed", i === layer);
        el.lastElementChild.textContent = num(
          available.filter((f) => !i || f.category === layers[i]).length,
        );
      });
    const marked = new Set(records.filter(matches).map((f) => f.day));
    $("#days")
      .querySelectorAll("button")
      .forEach((el, j) => {
        el.classList.toggle("past", j < day);
        el.classList.toggle("event", marked.has(j + 1));
      });
    const date = format(begin + day - 1);
    $(".timeline output").textContent = "День " + day + " из 30";
    slider.setAttribute("aria-valuetext", "День " + day + ", " + date);
    $("#when").textContent =
      day > now ? "Предпросмотр" : day === now ? "Сегодня" : "Записи к этому дню";
    $("#journalDate").textContent = date;
    $(".journal").innerHTML =
      (filtered.some((f) => f.day === day)
        ? ""
        : '<p class="muted">' +
          (day > now ? "Этот день ещё впереди." : "За этот день записей нет.") +
          "</p>") +
      filtered.map(entry).join("") +
      (!filtered.some((f) => !f.survey) && !layer
        ? '<p class="muted prompt">Что вы узнали о себе? Добавьте свою мысль или сохраните вывод из чата с Sofia.</p>'
        : "");
    $(".journal").scrollTop = 0;
  }
  $("#filters").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    layer = +b.dataset.do.split(":")[1];
    paint(day);
  };

  slider.oninput = () => paint(+slider.value);
  move = (u) => {
    const next = 1 + Math.round(29 * Math.max(0, Math.min(1, u)));
    if (next !== day) paint(next);
  };
  surface.dataset.drag = "x";
  paint(day);
}
let ranking = [];
function factorText(row) {
  return (
    row.factors.map((f) => f.name + " " + f.value + " × " + f.weight + "%").join(" + ") +
    (row.adjustment > 0 ? " + 5 за интерес" : row.adjustment < 0 ? " − 5 за сомнение" : "")
  );
}
function compare(i) {
  const pair = [role, i].map((n) => ranking.find((x) => x.index === n)).filter(Boolean);
  api.modal(
    label("Сравнение профессий") +
      '<label>Сравнить с<select id="second">' +
      (i == null ? '<option value="" selected disabled>Выберите профессию</option>' : "") +
      api.options(
        api.roles.map((x) => x.role),
        i,
      ) +
      "</select></label>" +
      pair
        .map(
          (x) =>
            "<hr>" +
            info(x.score + "% · " + field(x), x.role, brief(x).description) +
            label("Основные задачи") +
            "<p>" +
            h(brief(x).tasks.join(" · ")) +
            "</p><small>" +
            h(factorText(x)) +
            "</small>",
        )
        .join("") +
      (i == null ? "" : button("Открыть вторую профессию →", "role:" + i, "primary")),
  );
  $("#second").querySelector('option[value="' + role + '"]').disabled = true;
  $("#second").onchange = (e) => compare(+e.target.value);
}
const readings = new Map();
function roleActivity(row) {
  const pending = row.facts.some((f) => f.id > 0);
  return (
    '<section class="roleActivity"><div class="activityHeading">' +
    label("Активность профессии") +
    "<output>" +
    (pending ? "…" : "0%") +
    "</output></div>" +
    '<div class="activityTrack" role="progressbar" aria-label="Активность профессии" ' +
    (pending ? 'aria-busy="true"' : 'aria-valuenow="0"') +
    "><i></i></div></section>"
  );
}
function readActivity(row) {
  const track = right.querySelector(".activityTrack[aria-busy]");
  if (!track) return;
  const url =
    "/api/sofia/person/" +
    p.id +
    "/activity/" +
    encodeURIComponent(row.key) +
    "?revision=" +
    p.revision;
  if (!readings.has(url)) {
    const task = apiFetch(url, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => data?.reading?.percent)
      .catch(() => null);
    readings.set(url, task);
    if (readings.size > 60) readings.delete(readings.keys().next().value);
  }
  readings.get(url).then((percent) => {
    const valid = Number.isFinite(percent) && percent >= 0 && percent <= 100;
    if (!valid) readings.delete(url);
    if (!track.isConnected) return;
    track.removeAttribute("aria-busy");
    const value = track.closest(".roleActivity").querySelector("output");
    if (!valid) {
      value.textContent = "—";
      value.title = "Не удалось проанализировать записи";
      track.setAttribute("aria-valuetext", value.title);
      return;
    }
    value.textContent = percent + "%";
    track.setAttribute("aria-valuenow", percent);
    track.firstElementChild.style.transform = "scaleX(" + percent / 100 + ")";
  });
}
function showRole(row) {
  right.scrollTop = 0;
  const guide = brief(row);
  right.innerHTML =
    info(field(row), row.role, guide.description) +
    label("Основные задачи") +
    "<p>" +
    h(guide.tasks.join(" · ")) +
    "</p>" +
    roleActivity(row) +
    actions(button("Обсудить с Sofia ↗", "careerChat"));
  readActivity(row);
}
// The live network keeps its canvas, camera and animation clock across selections.
const openComparison = new URL(location.href).searchParams.get("compare") === "personal";
let picking = false,
  partner = null,
  reviewTab = 0;
const rated = (i) => ranking.find((row) => row.index === i);
const compareLabel =
  '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="5" width="7" height="14" rx="2"/><rect x="14" y="5" width="7" height="14" rx="2"/></svg>Сравнить профессии';
function pickMode(on) {
  picking = on;
  partner = null;
  document.body.classList.toggle("picking", on);
  document.body.classList.remove("paired");
  const toggle = left.querySelector('[data-do="compare"]');
  toggle.innerHTML = on ? exitIcon + "Отменить выбор" : compareLabel;
  toggle.setAttribute("aria-pressed", on);
  cleanup.pick(on);
  if (!on) showRole(rated(role));
}
function displayPair(i) {
  partner = i;
  document.body.classList.add("paired");
  cleanup.previewPair(i);
  const opened = right.querySelector(".pc details[open]")?.dataset.point;
  right.innerHTML =
    review.panel(ranking, role, i, reviewTab, p) +
    actions(button("Обсудить с Sofia ↗", "pairChat"));
  if (opened && right.querySelector(".pc details"))
    right.querySelectorAll(".pc details").forEach((d) => (d.open = d.dataset.point === opened));
  right.scrollTop = 0;
}
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && picking) pickMode(false);
});
function selectRole(i) {
  if (picking) {
    if (i !== role && i !== partner) displayPair(i);
    return;
  }
  api.choose(i);
  if (!cleanup?.selectRole) return api.render();
  if (i === role) return;
  role = i;
  cleanup.selectRole(i);
  showRole(ranking.find((row) => row.index === i));
}
function mapView() {
  reviewTab = 0;
  if (openComparison && api.roles.length > 1) {
    role = 0;
    api.choose(role);
  }
  const model = preview(api);
  ranking = api.roles
    .map((x, index) => {
      const facts = api.evidence(x);
      return { ...x, index, facts, ...fit(model, x, facts), ...forecast(api, model, x, facts) };
    })
    .sort((a, b) => b.score - a.score);
  if (routesMode()) ranking = scenarioRanking(api, ranking);
  const design = Number(new URL(location.href).searchParams.get("design"));
  let simulated = false;
  if (!growthNumber() && treeNumber()) {
    const scene = showTrees(api, ranking, model);
    cleanup = scene.cleanup;
    role = scene.active.index;
    simulated = scene.preview;
  } else if (!growthNumber() && design >= 1 && design <= 10 && Number.isInteger(design)) {
    cleanup = gallery(api, ranking, design);
  } else {
    left.innerHTML =
      "<h1>Профессии</h1>" +
      '<div class="scroll careers">' +
      ranking
        .map(
          (x, i) =>
            `<button data-do="role:${x.index}" class="item ${x.index === role ? "active" : ""}"><b>${num(i + 1)}</b><span>${h(x.role)}</span><strong>${x.score}%</strong></button>`,
        )
        .join("") +
      "</div>" +
      actions('<button data-do="compare" aria-pressed="false">' + compareLabel + "</button>");
    if (growthNumber()) cleanup = grow(api, ranking);
    else {
      canvas.hidden = false;
      art.hidden = !concept() || !!forestMode() || !!routesMode();
      if (!art.hidden) state(4, -1);
      document.body.classList.add("related");
    }
    const el = $(".careers .active"),
      box = $(".careers");
    box.scrollTop = el.offsetTop - box.offsetTop - box.clientHeight / 2;
  }
  const row = ranking.find((x) => x.index === role);
  const standard = document.body.classList.contains("related");
  if (standard) {
    showRole(row);
    cleanup = (routesMode() ? routeDemo : forestMode() ? forest : concept() ? showConcept : forest)(
      canvas,
      ranking,
      role,
      surface,
      selectRole,
      api,
      effect,
    );
    if (openComparison && ranking.length > 1 && cleanup?.pick) {
      pickMode(true);
      displayPair(1);
    }
    return;
  }
  const intro = "<h2>" + h(row.role) + "</h2><div class='score'>" + row.score + "%</div>";
  right.innerHTML =
    (growthNumber() ? '<button class="closeInfo" aria-label="Закрыть описание">×</button>' : "") +
    label(
      simulated
        ? "Пример ответа · прогноз"
        : row.page
          ? "Из отчёта · стр. " + row.page
          : "Из каталога",
    ) +
    intro +
    "<hr>" +
    label("Проба") +
    "<p>" +
    h(row.trial) +
    "</p>" +
    actions(
      api.button(
        "choose",
        api.chosen() === role ? "Записать результат" : "Выбрать пробу",
        "",
        "primary",
      ),
      api.chosen() === role ? api.button("pause", "Отложить") : "",
    );
}
function tips() {
  cleanup = adviceScreen(api, left, right, state, compose);
}
export function animateChat(kind) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  effect.values[2] = performance.now() / 1000;
  effect.values[3] = kind === "fact" ? -1 : 1;
}
function chat() {
  state(9, 0);
  cleanup = dialogue(api, left, right, effect);
}
function compose(text, roles = [], focus = "") {
  startDialogue(api, text, roles, focus);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-do]");
  if (!b || !p || api.busy()) return;
  const [cmd, value] = b.dataset.do.split(":"),
    i = +value;
  switch (cmd) {
    case "scan":
      move((i + 0.5) / p.portrait.length);
      return;
    case "map":
      return api.go("map");
    case "day":
      return move((i - 1) / 29);
    case "newNote":
      return api.record("new", 0, {
        category: api.categories[layer - 1] || "О себе",
      });
    case "today":
      day = undefined;
      return api.render();
    case "role":
      $("dialog").close();
      return selectRole(i);
    case "compare":
      if (cleanup?.pick) return pickMode(!picking);
      return compare(ranking.find((x) => x.index !== role && field(x) === field(r()))?.index);
    case "reviewTab":
      if (reviewTab === i) return;
      reviewTab = i;
      right
        .querySelectorAll(".pcTabs button")
        .forEach((tab, j) => tab.setAttribute("aria-pressed", j === i));
      right.querySelectorAll(".pcPage").forEach((page, j) => (page.hidden = j !== i));
      return;
    case "careerChat":
      return compose(
        "Как проходит рабочий день в профессии «" +
          r().role +
          "»? Что может меня увлечь, а что утомить?",
        [r().key],
      );
    case "pairChat":
      return compose(
        review.question(r(), api.roles[partner], reviewTab),
        [r().key, api.roles[partner].key],
        reviewTab ? "conditions" : "personal",
      );
    case "attach":
      return api.record("new", 0, { role });
    case "discuss":
      return compose("Как понять, подходит ли мне направление «" + r().role + "»? " + r().trial);
    case "ask":
      return compose(
        "Что эта запись меняет в моём выборе профессии? «" +
          p.facts.find((f) => f.id === i).text +
          "»",
      );
  }
});
export function render(ctx) {
  if (picking) pickMode(false);
  cleanup?.();
  cleanup = null;
  if (p?.id !== ctx.p.id) {
    layer = 0;
    day = undefined;
    scan = 0.5 / ctx.p.portrait.length;
  } else if (p.revision !== ctx.p.revision) {
    day = undefined;
    if (ctx.page !== "about" || p.version !== ctx.p.version) {
      layer = 0;
    }
  }
  api = ctx;
  p = api.p;
  role = api.selected;
  move = null;
  surface.replaceChildren();
  delete surface.dataset.drag;
  gesture.textContent = "";
  canvas.hidden = true;
  art.hidden = api.page === "map";
  document.body.dataset.view = api.page;
  notice(p);
  document
    .querySelectorAll("nav a")
    .forEach((a) => a.setAttribute("aria-current", a.hash === "#" + api.page));
  ({ passport, about: historyView, map: mapView, tips, chat })[api.page]();
}
