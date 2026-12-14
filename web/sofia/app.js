import { apiFetch } from "./api-fetch.js";
import { canRefreshEditor, captureEditor } from "./composer.js";
import { portraitSections } from "./portrait-analysis.js?v=4";
import {
  shell,
  member,
  needsHelp,
  energy as sharedEnergy,
  pulseCard,
  statusLine,
} from "./team-view.js?v=4";
import { setupAccounts } from "./switcher.js?v=1";
import { selection } from "./silhouettes.js";
import {
  look,
  stage,
  controls,
  dock,
  port,
  sendSignal,
  selectFeature,
  cycleFeature,
  changeLook,
} from "./looks.js?v=live69";
import { portrait } from "./portrait.js?v=live68";
import { esc as h, radar, bloom, slide, deckCSS } from "./deck.js";
const $ = (s) => document.querySelector(s),
  root = $("main"),
  modal = $("dialog");
const style = document.createElement("style");
style.textContent = deckCSS;
document.head.append(style);
let data,
  p,
  tab,
  id,
  serial = 0,
  busy = false,
  page = 0,
  filter = "Все",
  query = "",
  timer,
  selectedPlan = 0;
const date = (t) => new Date(t).toLocaleDateString("ru", { day: "numeric", month: "short" });
const avatar = (x) =>
  `<span class="avatar" style="--tone:${(x.id * 41 + 210) % 360}">${h(
    x.name
      .split(" ")
      .map((t) => t[0])
      .join(""),
  )}</span>`;
const button = (label, cmd, cl = "", value = "") =>
  `<button class="${cl}" data-cmd="${cmd}" data-val="${h(value)}">${label}</button>`;
const route = (t, i = id) => "#" + t + "/" + i;
const link = (text, t, i = id, cl = "") => `<a href="${route(t, i)}" class="${cl}">${text}</a>`;
const select = (options, idx = 0) =>
  options
    .map((v, i) => `<option value="${i}" ${i === idx ? "selected" : ""}>${h(v)}</option>`)
    .join("");
const field = (name, placeholder, value = "", rows = 3) =>
  `<textarea id="${name}" rows="${rows}" maxlength="2200" placeholder="${h(placeholder)}" aria-label="${h(placeholder)}">${h(value)}</textarea>`;
const themeKey = "sofia-pasport-theme";
function syncTheme() {
  const light = localStorage.getItem("live-light");
  document.documentElement.dataset.theme = (
    light === null ? localStorage.getItem(themeKey) === "dark" : light === "false"
  )
    ? "dark"
    : "pearl";
}
syncTheme();
window.addEventListener("storage", (e) => {
  if (e.key === "live-light") {
    syncTheme();
    applyPortraitTheme();
  }
});
setupAccounts(
  () => ({ people: data.people, id }),
  (n) => {
    if (!busy) {
      query = "";
      filter = "Все";
      location.hash = route(tab === "people" ? "team" : tab, n);
    }
  },
);
async function modelStatus() {
  const el = $("#localModel");
  if (!el) return;
  try {
    const health = await apiFetch("/api/health", { cache: "no-store" }).then((r) => r.json());
    el.textContent = health.online ? "Qwen · В сети" : "Qwen · Нет связи";
    el.classList.toggle("offline", !health.online);
    const gemma = $("#compare");
    if (gemma) {
      gemma.parentElement.hidden = !health.gemma;
      gemma.disabled = !health.gemma;
      if (!health.gemma) gemma.checked = false;
    }
  } catch {
    el.textContent = "Нет связи с сервером";
    el.classList.add("offline");
  }
}
setInterval(() => {
  if (!document.hidden) modelStatus();
}, 60000);

function applyPortraitTheme() {
  const dark = document.documentElement.dataset.theme === "dark";
  if (look === 1 && tab === "me" && part === "cover") {
    document.body.dataset.palette = dark
      ? "coordinates"
      : new URLSearchParams(location.search).get("palette") || "pearl";
  }
  const field = $(".portrait-art");
  if (field && (look === 1 || tab !== "me" || part !== "cover")) {
    field.dataset.mode = "3";
    field.dataset.inverse = dark ? "1" : "3";
    field.dispatchEvent(new CustomEvent("resonate", { detail: [active || 0, 6] }));
  }
  const toggle = $(".theme-toggle");
  if (toggle) {
    toggle.textContent = dark ? "☀" : "☾";
    toggle.title = toggle.ariaLabel = dark ? "Включить светлую тему" : "Включить тёмную тему";
    toggle.setAttribute("aria-pressed", String(dark));
  }
}
function toast(msg) {
  let el = $("#toast");
  (modal.open ? modal : document.body).append(el);
  el.textContent = msg;
  el.className = "on";
  clearTimeout(timer);
  timer = setTimeout(() => (el.className = ""), 5000);
}
function close() {
  document.body.append($("#toast"));
  modal.close();
  modal.replaceChildren();
  modal.className = "";
}
modal.oncancel = () => close();
function popup(title, body, cl = "") {
  close();
  modal.className = cl;
  modal.innerHTML = `<div class="row"><h2>${title}</h2>${button("Закрыть", "close", "ghost")}</div>${body}`;
  modal.showModal();
}
async function api(path, body) {
  const r = await apiFetch(
    "/api/sofia/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const obj = await r.json().catch(() => null);
  if (!obj || typeof obj !== "object")
    throw Error("Нет доступа к данным. Откройте исходную ссылку-приглашение ещё раз.");
  if (!r.ok)
    throw Error(
      typeof obj.detail === "string"
        ? obj.detail
        : "Не удалось выполнить запрос. Повторите ещё раз.",
    );
  return obj;
}
async function load(keep = false, canRefresh = null) {
  const rev = ++serial;
  let [t, n] = location.hash.slice(1).split("/");
  tab = ["me", ...Object.keys(sections)].includes(t) ? t : "me";
  id =
    Number(n) >= 1 && Number(n) <= 20 && Number.isInteger(Number(n))
      ? Number(n)
      : tab === "pulse"
        ? 2
        : 1;
  if (!keep) {
    close();
    root.inert = true;
    selectedPlan = tab === "studio" && location.hash.endsWith("/return") ? 5 : 0;
  }
  try {
    const [a, b] = await Promise.all([
      api("team"),
      api("person/" + id + "?team=" + (tab !== "me")),
    ]);
    if (rev !== serial || (canRefresh && !canRefresh())) return;
    if (!Array.isArray(a.people) || a.people[id - 1]?.id !== id || b.id !== id)
      throw Error("Не удалось загрузить участников. Обновите страницу.");
    // Capture the visible screen just before replacing it, even after a slow request.
    const sameScreen = tab !== "me" && document.body.dataset.screen === tab;
    const samePerson = sameScreen && p?.id === b.id;
    // Read the latest keystrokes after the network round trip, before replacing the form.
    if (canRefresh) rememberFields();
    const restoreEditor =
      canRefresh && samePerson && p.version === b.version && captureEditor("#letter");
    const top = window.scrollY;
    const railTop = $(".rail")?.scrollTop;
    const queueTop = $(".pulse .queue")?.scrollTop;
    const detailTop = $(".pulse .detail")?.scrollTop;
    const subscriptionOpen = samePerson && $("#subscriptionHistory")?.open;
    root.inert = false;
    data = a;
    dispose();
    dispose = () => {};
    if (!keep || p?.id !== b.id || p?.version !== b.version) {
      part = "cover";
      active = 0;
    }
    p = b;
    document.body.classList.toggle("personal", tab === "me" && !!p.career);
    document.body.classList.toggle("exploring", tab === "me" && !!p.career && !!look);

    const participant = tab === "me" && !!p.career;
    document.body.dataset.pane = participant ? part : "workspace";
    document.body.dataset.screen = tab;
    const team = tab !== "me";
    document.body.toggleAttribute("data-team", team);
    document.body.classList.remove("railOpen");
    for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
      if (!team && link.dataset.legacy && !link.hasAttribute("href"))
        link.href = link.dataset.legacy;
      if (link.href.includes("portrait-analysis.css")) link.disabled = !team;
      else if (!/\/(team|switcher)\.css/.test(link.href)) link.disabled = team;
    }
    const content =
      tab === "people"
        ? directoryScreen()
        : tab === "pulse"
          ? pulse()
          : tab === "studio"
            ? studio()
            : tab === "team"
              ? member(p, data.people[id - 1], port(), workLink)
              : tab === "me"
                ? passport()
                : ["home", "analytics", "dataset"].includes(tab)
                  ? dashboard()
                  : toolsView();
    root.innerHTML = team
      ? shell(tab, sections, data.people, p, content)
      : nav() +
        content +
        '<footer class="base">Учебные данные · 20 историй ' +
        button("10 макетов ↗", "look", "ghost", 1) +
        "</footer>";
    modelStatus();
    restoreFields();
    if (tab === "studio") {
      if (location.hash.endsWith("/support") && !$("#letter").value) {
        $("#letter").value =
          "Как вам сейчас темп занятий? Можем сократить следующий шаг или взять паузу. Что было бы удобнее?";
      }
      updateLetterType();
    }
    if ($(".constellation")) {
      showPart(part);
      dispose = portrait($(".portrait-art canvas"), p);
    }
    if (tab === "team" && $(".portrait-art canvas")) {
      const stop = portrait($(".portrait-art canvas"), p);
      const chapters = $("#chapters") && portraitSections($("#chapters"), p);
      if (chapters) {
        $("#chapter").onchange = (e) => chapters.select(+e.target.value);
        chapters.select(+$("#chapter").value);
      }
      dispose = () => {
        stop();
        chapters?.dispose();
      };
    }
    applyPortraitTheme();
    if (tab === "studio")
      $("#letter").insertAdjacentHTML(
        "afterend",
        '<div class="review">' +
          button("Проверить в Inspector →", "review-draft", "ghost") +
          "</div>",
      );
    if ($("#messages")) $("#messages").scrollTop = $("#messages").scrollHeight;
    if ($("#people")) list();
    if (team && railTop) $(".rail").scrollTop = railTop;
    if (sameScreen) {
      if (subscriptionOpen && $("#subscriptionHistory")) $("#subscriptionHistory").open = true;
      if (queueTop) $(".pulse .queue").scrollTop = queueTop;
      if (samePerson && detailTop) $(".pulse .detail").scrollTop = detailTop;
      document.scrollingElement.scrollTop = top;
    } else if (tab === "pulse" && location.hash.endsWith("/focus")) {
      if (innerWidth <= 1190) $(".pulse .detail")?.scrollIntoView({ block: "start" });
      else $(".queue .picked")?.scrollIntoView({ block: "center" });
    } else if (!keep) {
      window.scrollTo(0, 0);
    }
    if (restoreEditor) restoreEditor();
  } catch (e) {
    if (canRefresh) return; // Keep the existing conversation and retry on the next tick.
    root.inert = false;
    if (rev === serial) root.innerHTML = `<p>${h(e.message)}</p>${button("Обновить", "refresh")}`;
  }
}
async function save(kind, opts = {}, message = "") {
  if (busy) return;
  const rev = serial;
  busy = true;
  if (kind === "draft") {
    $("#letter").readOnly = true;
    $("#plan").disabled = true;
  }
  let trigger = document.activeElement,
    old = trigger?.innerHTML;
  if (trigger?.tagName === "BUTTON") {
    trigger.disabled = true;
    trigger.textContent =
      {
        draft: "Sofia пишет…",
        inspect: "Проверяю…",
        experiment: "Сравниваю…",
        consult: "Готовлю разбор…",
      }[kind] || "…";
  }
  if (kind === "chat") sendSignal(4, 6);
  if (kind === "chat") {
    $("#ask").readOnly = true;
    $("#messages").insertAdjacentHTML(
      "beforeend",
      `<div class="bubble mine pending">${h(opts.text)}</div><p class="pending thinking">Sofia изучает паспорт…</p>`,
    );
    $("#messages").scrollTop = 1e6;
  }
  try {
    const out = await api("person/" + id, {
      kind,
      revision: p.revision,
      version: p.version,
      ...opts,
    });
    if (rev !== serial) return;
    if (kind === "draft") {
      $("#letter").value = out.text;
      $("#refs").innerHTML = sources(out.sources);
      return;
    }
    rememberFields();
    const d = drafts.get(cacheKey()) || {};
    for (const key of {
      letter: ["letter", "brief", "letterRole", "letterType"],
      chat: ["ask"],
      consult: ["transcript"],
    }[kind] || [])
      delete d[key];
    if (["reset", "restore"].includes(kind)) drafts.delete(cacheKey());
    close();
    await load(true);
    if (
      tab === "me" &&
      ["fact", "edit"].includes(kind) &&
      opts.category !== "Самочувствие" &&
      opts.explore_key
    ) {
      const card = p.atlas?.find((c) => c.key === opts.explore_key);
      if (card && $(".discovery")) {
        showPart("map");
        $(".pane[data-part=map]").dataset.layer = "explore";
        selectDiscovery(card);
        $("#discovery-reading").scrollIntoView({ block: "nearest" });
      }
    }
    if (message) toast(message);
  } catch (e) {
    if (rev === serial) toast(e.message);
  } finally {
    busy = false;
    if ($("#letter")) {
      $("#letter").readOnly = false;
      $("#plan").disabled = false;
    }
    if (trigger?.tagName === "BUTTON") {
      trigger.disabled = false;
      trigger.innerHTML = old;
    }
    document.querySelectorAll(".pending").forEach((x) => x.remove());
    if ($("#ask")) $("#ask").readOnly = false;
  }
}
const sections = {
  home: "Обзор",
  team: "Участники",
  people: "Участники",
  studio: "Studio",
  inspector: "Inspector",
  copilot: "Copilot",
  pulse: "Pulse",
  lab: "Lab",
  dataset: "Dataset",
  analytics: "Аналитика",
};
const drafts = new Map();
const cacheKey = () => id + "-" + p.version;
function rememberFields() {
  if (!p || p.id !== id) return;
  const current = drafts.get(cacheKey()) || {};
  for (const name of [
    "brief",
    "letterRole",
    "letterType",
    "letter",
    "audit",
    "transcript",
    "criterion",
    "left",
    "right",
    "ask",
  ]) {
    const el = $("#" + name);
    if (el) current[name] = el.value;
  }
  if ($("#plan")) current.plan = +$("#plan").value;
  if ($("#chapter")) current.chapter = $("#chapter").value;
  if ($("#compare")) current.compare = $("#compare").checked;
  drafts.set(cacheKey(), current);
}
function restoreFields() {
  const d = drafts.get(cacheKey()) || {};
  for (const name of Object.keys(d)) {
    const el = $("#" + name);
    if (!el) continue;
    if (name === "compare") el.checked = d[name];
    else if (name !== "plan" || !location.hash.endsWith("/return")) el.value = d[name];
  }
  if ($("#plan")) selectedPlan = +$("#plan").value;
}
function goWith(target, name, value) {
  rememberFields();
  const d = drafts.get(cacheKey());
  if (
    d[name]?.trim() &&
    d[name] !== value &&
    name === "letter" &&
    !confirm("Заменить текущий черновик рекомендации?")
  )
    return;
  d[name] = value.slice(0, 2200);
  location.hash = route(target);
}
function contextPanel() {
  return `<article class="detail"><div class="flex">${avatar(p)}<h2>${h(p.name)}</h2></div><p class="hint">${h(p.title || "Новый паспорт")}</p><div class="flex">${link("Sofia Pasport", "team", id, "soft")}${button("Сменить", "choose", "ghost")}</div>${p.career ? routesBrief() : ""}${p.facts
    .slice(0, 6)
    .map((x) => `<p><small>${h(x.role || x.category)}</small><br>${h(x.text)}</p>${workLink(x)}`)
    .join(
      "",
    )}${p.letters.length ? `<small>Последний совет · ${h(p.letters[0].reaction || "ждём ответ")}</small><p>${h(p.letters[0].text)}</p>` : ""}</article>`;
}
function resultCard(x) {
  let content = "";
  if (x.kind === "consult")
    content = `<small>Реплика</small><p>${h(x.text)}</p><h3>Главное</h3><p>${h(x.summary)}</p><h3>Что уточнить</h3><p>${h(x.question)}</p><h3>Следующий шаг</h3><p>${h(x.step)}</p>${button("В Studio →", "transfer", "primary", x.id)}`;
  if (x.kind === "inspect")
    content = `<p>${h(x.text)}</p>${x.issues.map((v, i) => `<div class="advice"><b>${h(v.kind)}</b><p>${h(v.fragment)}</p>${v.quote ? `<p>Из паспорта · «${h(v.quote)}»</p>` : ""}<p>${h(v.reason)}</p><label>Предложенная правка${field("fix-" + x.id + "-" + i, "Правка", v.fix, 2)}</label></div>`).join("") || "<p>Модель не нашла замечаний. Проверьте вывод вручную.</p>"}${button(x.issues.length ? "С правками в Studio →" : "В Studio →", "transfer", "primary", x.id)}`;
  if (x.kind === "experiment")
    content = `<p>${h(x.text)}</p>${x.results.map((v, j) => `<div class="advice"><b>${j ? "B" : "A"} · ${h(v.model)} · ${v.passed ? "Критерий выполнен" : "Нужна доработка"}</b><p>${h(v.report)}</p><small>Оценка · ${h(v.judge)}</small><p>${h(v.reason)}</p>${button("Проверить в Inspector →", "audit-result", "soft", x.id + "|" + j)}</div>`).join("")}<details><summary>Инструкции A и B</summary>${x.prompts.map((t) => `<p>${h(t)}</p>`).join("")}</details>`;
  return `<article><small>${date(x.at)} · ${new Date(x.at).toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" })}</small>${content}${sources(x.sources)}</article>`;
}
function toolsView() {
  const k = { inspector: "inspect", copilot: "consult", lab: "experiment" }[tab];
  const rows = p.work.filter((x) => x.kind === k);
  const form =
    k === "inspect"
      ? `<h2>Проверка по паспорту</h2><p class="hint">Выберите страницу отчёта или вставьте текст рекомендации.</p>${p.pages.length ? `<select id="pageSource" aria-label="Страница отчёта"><option value="">Выберите страницу</option>${p.pages.map((s) => `<option value="${s.n}">${s.n} · ${h(s.title)}</option>`).join("")}</select>` : ""}${field("audit", "Текст для проверки", p.letters[0]?.text || p.step, 5)}${button("Проверить", "inspect", "primary")}`
      : k === "consult"
        ? `<h2>Помощник на консультации</h2><p class="hint">Запишите слова участника. Получите краткий конспект, уточняющий вопрос и шаг для Studio.</p>${field("transcript", "Что рассказал участник?", "", 5)}${button("Разобрать реплику", "consult", "primary")}`
        : `<h2>Сравнение A/B</h2><label>Критерий проверки${field("criterion", "Что проверить?", p.facts.find((f) => f.category === "Условия")?.text || "Учитывать цель и предложить посильное действие.", 2)}</label><label>A · Qwen${field("left", "Инструкция A", data.prompts[0], 2)}</label><label>B · Альтернативная инструкция${field("right", "Инструкция B", data.prompts[1], 3)}</label><label hidden><input id="compare" type="checkbox"> Использовать Gemma для B</label>${button("Сравнить варианты", "experiment", "primary")}`;
  return `<div class="title row"><h1>${sections[tab]}</h1><small>${h(p.name)}</small></div><div class="layout"><div class="stack"><article>${form}</article>${rows.map(resultCard).join("")}</div>${contextPanel()}</div>`;
}
function dashboard() {
  const rows = data.people,
    sum = (k) => rows.reduce((a, x) => a + (x[k] || 0), 0),
    tested = rows.filter((x) => x.verdict);
  const cards = [
    ["Участники", rows.length, "people"],
    ["Проверки", sum("checks"), "inspector"],
    ["Консультации", sum("meetings"), "copilot"],
    ["Сравнения A/B", sum("runs"), "lab"],
  ];
  const header = `<div class="title row"><h1>${sections[tab]}</h1>${link("Все участники ↗", "people")}</div>`;
  if (tab === "dataset")
    return header + `<article>${searchBox()}<div id="dataset">${dataset()}</div></article>`;
  const bars = (items) =>
    items
      .map(
        ([name, n, total]) =>
          `<p class="row"><span>${name}</span><b>${n} / ${total}</b></p><div class="track"><i style="width:${(100 * n) / (total || 1)}%"></i></div>`,
      )
      .join("");
  return (
    header +
    `<div class="metrics">${cards.map(([t, n, k]) => link(`<small>${t} ↗</small><div class="stat">${n}</div>`, k, id, "metric")).join("")}</div><div class="layout summary-grid"><div class="stack">${tab === "home" ? `<article><div class="row"><h2>${h(p.name)}</h2>${link("Паспорт →", "team")}</div><p>${h(p.title)}</p><div class="flex">${["studio", "inspector", "copilot", "lab", "pulse"].map((k) => link(sections[k], k, id, "soft")).join("")}</div></article>` : ""}${tab === "home" ? mentorQueue(rows) : ""}<article><h2>Сопровождение</h2>${bars(
      [
        ["Активны за неделю", rows.filter((x) => x.idle < 7).length, rows.length],
        ["Записали результат", rows.filter((x) => x.outcomes).length, rows.length],
        ["Откликов в чате", sum("feedback"), sum("letters") - sum("observations")],
        ["Дополнены паспорта", rows.filter((x) => x.shifts).length, rows.length],
        ["Заметки ментора", rows.filter((x) => x.observations).length, rows.length],
        [
          "Вернулись после совета",
          rows.filter((x) => x.returned).length,
          rows.filter((x) => x.contact).length,
        ],
        [
          "Продлили после совета",
          rows.filter((x) => x.renewed).length,
          rows.filter((x) => x.contact).length,
        ],
      ],
    )}${link("Перейти в Pulse →", "pulse")}</article><article><h2>Качество рекомендаций</h2><p class="hint">Последняя проверка каждого участника</p>${bars([["Без замечаний Inspector", rows.filter((x) => x.issues === 0).length, rows.filter((x) => x.checks).length], ...["A", "B"].map((t, i) => ["Lab · критерий выполнен " + t, tested.filter((x) => x.verdict[i]).length, tested.length])])}${link("Открыть Lab →", "lab")}</article></div><article><h2>Требуют внимания</h2><p class="hint">По самочувствию, сообщениям и активности</p>${
      rows
        .filter(needsHelp)
        .sort((a, b) => b.idle - a.idle)
        .map((x) =>
          link(
            avatar(x) + h(x.name) + "<small>" + statusLine(x) + "</small>",
            "pulse",
            x.id,
            "person",
          ),
        )
        .join("") || "Нет таких участников"
    }</article></div>`
  );
}
function directoryScreen() {
  return `<div class="title row"><h1>Участники</h1><small>Всего · ${data.people.length}</small></div>
    <article>${searchBox()}<div id="roster">${roster()}</div></article>`;
}
function roster() {
  const rows = data.people.filter((x) =>
    [x.name, x.title, ...x.progress.map((r) => r.role)]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    rows
      .map(
        (x) => `<div class="rosterRow">
    <a href="#team/${x.id}" class="flex">${avatar(x)}<div><b>${h(x.name)}</b><br><small>${h(x.title)}</small></div></a>
    <div><b>${h(x.progress[0]?.role || "Выбор направления")}</b><br><small>Записей · ${x.notes}　Результатов · ${x.outcomes}</small></div>
    <a href="#pulse/${x.id}/focus">${sharedEnergy(x)}<br><small>${statusLine(x)}</small></a>
    ${link(x.pending ? "Ответить ↗" : "Studio ↗", "studio", x.id, x.pending ? "primary" : "soft")}</div>`,
      )
      .join("") || "<p>Совпадений нет</p>"
  );
}
function dataset() {
  return (
    data.people
      .filter((x) =>
        [x.name, x.title, x.goal, x.limit]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      )
      .map(
        (x) =>
          `<div class="case"><div>${link(h(x.name), "team", x.id)}<p class="hint">${h(x.title)}</p></div><div>${h(x.goal || "Нет цели")}<p class="hint">${h(x.limit)}</p><small>Записи · ${x.notes}　 Результаты · ${x.outcomes}　 A/B · ${x.runs}</small></div>${link("В Lab →", "lab", x.id, "soft")}</div>`,
      )
      .join("") || "Нет совпадений"
  );
}

function nav() {
  const me = tab === "me";
  return `<nav><div class="brand"><img src="/sofia/mark.svg" alt="">Sofia Pasport<button class="theme-toggle" data-cmd="theme" aria-label="Сменить тему">☾</button></div><div class="switch">${me || p.fresh ? link("Участник", "me", id, me ? "chosen" : "") : `<a href="./motion.html?id=${id}#passport">Участник</a>`}${link("Команда", me ? "team" : tab, id, me ? "" : "chosen")}</div>${button(avatar(p) + `<span>${h(p.name)}</span>⌄`, "choose", "profile")}</nav>${
    me
      ? ""
      : `<div class="tabs">${Object.entries(sections)
          .map(([k, v]) => link(v, k, id, tab === k ? "current" : ""))
          .join("")}</div>`
  }`;
}
function hero() {
  return `<section class="hero"><div class="orb">${bloom(p, id)}</div><div class="intro"><div class="eyebrow">${p.fresh ? "Чистый лист" : "Профориентация　 /　 " + h(p.job)}</div><h1>${h(p.title || "С чего начнём?")}</h1><div class="tags">${p.tags.map((t) => `<span>${h(t)}</span>`).join("")}</div>${p.fresh ? "<p>Добавьте первый интерес или цель в память паспорта.</p>" : button("Открыть отчёт　·　${p.pages.length} стр.　↗", "reader", "white")}</div></section>`;
}
function sources(items) {
  return items?.length
    ? `<details class="refs"><summary>Источники · ${items.length}</summary>${items.map((x) => `<p><b>${h(x.title)}</b><br>${h(x.text)}</p>`).join("")}</details>`
    : "";
}
function letters(me) {
  return p.letters
    .map(
      (x) =>
        `<article class="note"><small>От специалиста　·　${h(data.plans[x.plan])}　·　${date(x.at)}</small><p>${h(x.text)}</p>${me ? `<div class="flex">${["Попробую", "Выполнено", "Не подходит"].map((v) => button(v, "react", x.reaction === v ? "primary" : "soft", x.id + "|" + v)).join("")}</div>` : `<b>${x.reaction || "Ждём отклика"}</b>`}</article>`,
    )
    .join("");
}
function updates() {
  const recent = p.facts.filter((f) => f.id > 0 && f.category !== "Самочувствие").slice(0, 3);
  const accepted = p.letters.find((x) => x.reaction === "Попробую");
  if (!recent.length && !accepted) return "";
  return `<article class="updates"><small>Сейчас в фокусе</small>${accepted ? `<p><b>План со специалистом</b>　${h(accepted.text)}</p>` : ""}${recent.map((x) => `<p><b>${h(x.category)}</b>　${h(x.text)}</p>`).join("")}</article>`;
}
let part = "cover",
  active = 0,
  dispose = () => {};
const num = (n) => String(n).padStart(2, "0");
function evidence(j) {
  return p.facts.filter(
    (f) => f.category !== "Самочувствие" && (f.career_index === j || f.route === j),
  );
}
function routeStatus(j) {
  const latest = evidence(j)[0];
  if (!latest) return "Из отчёта · стоит уточнить";
  if (latest.career_effect === "сомнение") return "Есть сомнение";
  return latest.route === j ? "Проверено на практике" : "Есть интерес";
}
function connections() {
  const routes = p.career.routes,
    branch = Math.floor(active / 2);
  let paths = "",
    nodes = "";
  routes.forEach((r, j) => {
    const y = 18 + 32 * j;

    nodes += `<button data-cmd="node" data-val="${2 * j}" class="branch job-node ${j === branch ? "lit" : ""}" aria-pressed="${j === branch}" style="--y:${y}%"><small>${num(j + 1)}　/　${routeStatus(j)}</small>${h(r.role)}</button>`;
    r.skills.forEach((skill, k) => {
      const i = j * 2 + k,
        sy = y + (k ? 7.3 : -7.3),
        on = active === i;
      const done = p.done.some((x) => x.route === j && x.skill === k);
      const d = `M 367 ${sy * 5} C 515 ${sy * 5},485 ${y * 5},635 ${y * 5}`;
      paths += `<path d="${d}" class="${on ? "lit" : j === branch ? "related" : ""}"/>${on ? `<path class="pulse-path" d="${d}"/>` : ""}`;
      nodes += `<button data-cmd="node" data-val="${i}" class="branch skill-node ${on ? "lit" : ""}" style="--y:${sy}%" aria-pressed="${on}"><i>${done ? "✓" : ""}</i>${h(skill)}</button>`;
    });
  });
  return `<svg viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>${nodes}`;
}
function insight() {
  const j = Math.floor(active / 2),
    r = p.career.routes[j],
    k = active % 2;
  const work = p.done.find((x) => x.route === j && x.skill === k);
  return `<div class="reading"><div class="row"><span class="kicker">${work ? "Есть результат" : k ? "Зона роста" : "Из опыта"}</span>${button("Стр. " + (r.page + k) + " ↗", "reader", "source-page", r.page + k)}</div><h2>${h(r.skills[k])}</h2><div class="via">→　${h(r.role)}</div><p>${h(k ? r.gap : r.example)}</p>${work ? `<p class="latest">${h(work.text)}</p>${workLink(work)}` : ""}${evidence(
    j,
  )
    .map((f) => `<p class="latest"><small>${h(f.source)}</small><br>${h(f.text)}</p>`)
    .join(
      "",
    )}<div class="trial-box"><small>Практическая проба</small><p>${h(r.trial)}</p><details><summary>Как оценить результат</summary><p>${h(r.criterion)}</p></details></div><div class="flex">${button(work ? "Добавить ещё" : "Записать результат", "project", "primary", active)}${button(p.subscription.status === "expired" ? "Чат · срок истёк" : "✦　Sofia", "discuss", "soft", active)}</div></div>`;
}
function nextDirection() {
  const candidates = p.career.routes.map((r, j) => ({ r, j, facts: evidence(j) }));
  // A fresh expression of doubt takes precedence over earlier positive evidence.
  const suggested = candidates
    .filter((c) => c.facts.length && c.facts[0].career_effect !== "сомнение")
    .sort((a, b) => b.facts[0].id - a.facts[0].id)[0];
  if (!suggested)
    return '<p class="hint">Выберите роль, чтобы изучить её основания в отчёте и обсудить с Sofia, подходит ли она вам сейчас.</p>';
  const { r, j, facts } = suggested;
  return `<div class="direction-note"><div><small>Ближайшее направление для пробы</small><h2>${h(r.role)}</h2><p>${h(facts[0].text)}</p></div>${button("Почему эта роль ↗", "route-open", "soft", 2 * j)}</div>`;
}
function discoveryMap() {
  const cards = p.atlas || [];
  if (!cards.length) return "";
  const current = cards.find((c) => c.state === "Есть основание") || cards[0];
  return `<section class="discovery"><header><div><small>За пределами отчёта</small><h2>Атлас возможностей</h2></div><label>Масштаб <input aria-label="Масштаб атласа" type="range" min="85" max="180" value="100" data-atlas-zoom></label></header>
  <div class="discovery-scroll"><div class="discovery-grid">${cards.map((c) => button(`<small>${h(c.state)}</small><strong>${h(c.role)}</strong>`, "explore-role", "discovery-cell", c.key)).join("")}</div></div>
  <div id="discovery-reading" aria-live="polite">${discoveryReading(current)}</div></section>`;
}
function selectDiscovery(card) {
  $("#discovery-reading").innerHTML = discoveryReading(card);
  for (const el of document.querySelectorAll(".discovery-cell"))
    el.setAttribute("aria-pressed", String(el.dataset.val === card.key));
  sendSignal(p.atlas.indexOf(card), p.atlas.length);
}
function discoveryReading(c) {
  return `<div class="discovery-detail"><div><small>${h(c.state)}</small><h2>${h(c.role)}</h2>
  ${c.evidence.length ? c.evidence.map((f) => `<blockquote>${h(f.text)}<cite>${h(f.source)}</cite></blockquote>`).join("") : "<p>Пока в паспорте нет связанного опыта.</p>"}</div><div><small>Вопрос для уточнения</small><p>${h(c.question)}</p><details><summary>Самостоятельная проба</summary><p>${h(c.trial)}</p></details><div class="flex">${button("Добавить свой ответ", "explore-answer", "primary", c.key)}${p.subscription.status === "expired" ? "" : button("Обсудить с Sofia", "explore-chat", "soft", c.key)}</div></div></div>`;
}
function mapScreen() {
  return `<div class="row map-head"><h1>Карта профессий</h1>${button("Сравнить роли ↗", "compare-routes", "soft")}</div>
<div class="atlas-switch" aria-label="Слой карты">${button("Из отчёта", "map-view", "soft", "report")}${button("За пределами отчёта", "map-view", "soft", "explore")}</div>
<div class="atlas-report">${nextDirection()}<div class="atlas"><section class="space"><div class="row map-caption"><span>Навыки</span><span>Профессиональные роли</span></div><label class="map-zoom">Масштаб <input type="range" min="100" max="185" step="5" value="100" aria-label="Масштаб карты"></label><div class="map-scroll"><div class="constellation" data-active="${active}"><div id="wires">${connections()}</div></div></div><div class="key"><span><i></i>Из опыта</span><span><i></i>Зона роста</span><span>✓　Есть работа</span></div></section><aside id="insight" aria-live="polite">${insight()}</aside></div></div>${discoveryMap()}`;
}
function deepProfile(team = false) {
  if (!p.career) return "";
  const c = p.career;
  return `<article class="drivers"><h2>Профессиональный профиль</h2>${[
    ["Мотивация", c.drive],
    ["Рабочая среда", c.setting],
    ["Как учиться", c.learning],
    [+p.age < 18 ? "Учебный маршрут" : "Условия перехода", c.advice],
  ]
    .map(([title, text], i) => `<div><small>${title}</small><p>${h(text)}</p></div>`)
    .join(
      "",
    )}${team ? routesBrief() : button("Сравнить три роли", "compare-routes", "soft")}</article>`;
}
function routesBrief() {
  return p.career.routes
    .map(
      (r, i) =>
        `<details class="route-info"><summary>${h(r.role)}</summary><p>${h(r.skills.join(" · "))}</p><small>Задачи роли</small><p>${h(r.example)}</p><small>Что развивать</small><p>${h(r.gap)}</p><small>Проба</small><p>${h(r.trial)}</p><small>Признак результата</small><p>${h(r.criterion)}</p>${button("Стр. " + r.page + " ↗", "reader", "soft", r.page)}${tab === "studio" ? button("Учесть в совете", "use-path", "soft", i) : ""}</details>`,
    )
    .join("");
}
function urlField(value = "") {
  return `<input id="project-url" type="url" placeholder="Ссылка на работу (необязательно)" aria-label="Ссылка на работу" maxlength="1500" value="${h(value)}">`;
}
function workLink(f) {
  return f.url
    ? `<a href="${h(f.url)}" target="_blank" rel="noopener noreferrer" class="project-url">Открыть работу ↗</a>`
    : "";
}
function workList() {
  return `<article><div class="row"><h2>Мои работы</h2><small>Записей · ${p.done.length}</small></div>${p.done.map((f) => `<div class="entry"><small>${date(f.at)} · ${h(f.role || "Практика")}</small><h3>${h(f.project || p.step)}</h3><p>${h(f.text)}</p>${workLink(f)}${button("Изменить", "edit", "soft", f.id)} ${button("Убрать", "forget", "ghost", f.id)}</div>`).join("") || "<p>Пока нет записей о пробах. Выберите направление на карте и добавьте первый результат.</p>"}${button("Карта профессий →", "part", "soft", "map")}</article>`;
}
function logbook() {
  return `<article class="logbook"><div class="row"><h2>Записи обо мне</h2>${button("＋ Запись", "add", "soft")}</div><p class="hint">Самочувствие остаётся личным. Другие записи доступны специалисту.</p>${p.facts.map((f) => `<details class="fact" ${f.id > 0 ? "open" : ""}><summary>${h(f.category)} <span>${h(f.role || f.source)}</span></summary><p>${h(f.text)}</p>${button("Изменить", "edit", "soft", f.id)} ${button("Убрать из памяти", "forget", "ghost", f.id)}</details>`).join("")}</article>`;
}
function cover() {
  const [name, ...surname] = p.name.split(" ");
  const goal = p.facts.find((x) => x.category === "Цель")?.text || p.career.drive;
  const age = Number(p.age);
  const years =
    age % 100 >= 11 && age % 100 <= 14
      ? "лет"
      : age % 10 === 1
        ? "год"
        : [2, 3, 4].includes(age % 10)
          ? "года"
          : "лет";
  if (look) return stage(p);
  return `<section class="cover">
    <div class="art-slot"></div>
    <div class="identity">
      <div class="eyeline"><i></i>${age < 18 ? "Sofia Junior" : "Sofia Pro"} <span>/</span> Паспорт № ${num(id)}</div>
      <h1>${h(name)}<br><em>${h(surname.join(" "))}</em></h1>
      <div class="occupation">${h(p.job)}<span></span>${age} ${years}</div>
      <div class="direction"><h2>${h(p.title)}</h2><p>${h(goal)}</p></div>
      <div class="cover-actions">${button("Открыть отчёт <span>↗</span>", "reader", "primary")}<a class="pdf" href="/api/sofia/person/${id}/pdf" download aria-label="Скачать PDF"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>PDF · ${p.pages.length} стр.</a></div>
    </div>
  </section>`;
}
function talent() {
  const c = p.career;
  const items = [
    ["cover", "Паспорт"],
    ["bio", "Обо мне"],
    ["map", "Карта профессий"],
    ["works", "Портфолио" + (p.done.length ? " · " + p.done.length : "")],
    ["advice", "Советы" + (p.letters.length ? " · " + p.letters.length : "")],
    ["chat", "✦　Чат с Sofia"],
  ];
  return `<div class="subnav">${items.map(([k, v]) => button(v, "part", part === k ? "viewing" : "", k)).join("")}</div>
<div id="design-controls">${controls(p)}</div><div class="identity-field" aria-hidden="true"></div><div class="companion" hidden>${port()}<div class="companion-info"></div></div><div class="pane" data-part="cover">${cover()}</div>
<div class="pane" data-part="map">${mapScreen()}</div>
<div class="pane" data-part="bio"><div class="layout"><div class="stack">${deepProfile()}<article><h2>Предпочтения</h2><div class="chart">${radar(p)}<div>${p.axes.map((x, i) => `<div class="row">${h(x)}<b>${p.scores[i]}</b></div><div class="track"><i style="width:${p.scores[i]}%"></i></div>`).join("")}</div></div><small>Демо-анкета · интерес по шкале от 0 до 100</small></article>${energy()}</div><div class="stack">${logbook()}${button("Начать с чистого листа", "reset", "ghost")}</div></div></div>
<div class="pane" data-part="works"><div class="layout"><div class="stack">${workList()}<article><small>Первая проба из анкеты</small><p>${h(p.step)}</p>${button(p.done.length ? "Добавить отзыв" : "Как прошло?", "step", "soft")}</article></div><article><h2>Из опыта</h2>${c.routes.map((r, i) => `<div class="entry"><small>${h(r.skills[0])}</small><p>${h(r.example)}</p>${button("На карте ↗", "route-open", "ghost", i * 2)}</div>`).join("")}</article></div></div>
<div class="pane" data-part="advice"><div class="layout"><div class="stack">${letters(true) || "<article><h2>Советы специалиста</h2><p>Здесь появятся рекомендации после консультации. На каждую можно ответить и отметить результат.</p></article>"}</div>${deepProfile()}</div></div>
<div class="pane" data-part="chat"><div class="layout">${chat()}<div class="stack">${energy()}${updates()}</div></div></div>`;
}
function showPart(key) {
  part = key;
  document.body.dataset.pane = key;
  for (const el of document.querySelectorAll("[data-part]")) el.hidden = el.dataset.part !== key;
  for (const el of document.querySelectorAll(".subnav button")) {
    el.classList.toggle("viewing", el.dataset.val === key);
    el.setAttribute("aria-pressed", String(el.dataset.val === key));
  }
  const sections = ["cover", "bio", "map", "works", "advice", "chat"];
  const i = sections.indexOf(key);
  dock(p, key, i);
  applyPortraitTheme();
  const text = [
    p.name,
    p.career.drive,
    p.career.routes[Math.floor(active / 2)].skills[active % 2],
    "Работ в портфолио · " + p.done.length,
    "Советов специалиста · " + p.letters.length,
    p.subscription.status === "expired" ? "Чат доступен для чтения" : "Sofia · личный чат",
  ][i];
  $(".companion-info").innerHTML = `<strong>${h(p.name)}</strong><span>${h(text)}</span>`;
  if (key === "chat") $("#messages").scrollTop = 1e6;
}
function comparingPortraits() {
  return look === 1 && p?.gender === "female" && selection() > 0;
}
function switchSilhouette(n) {
  const url = new URL(location.href);
  if (n) url.searchParams.set("silhouette", n);
  else url.searchParams.delete("silhouette");
  history.replaceState(null, "", url);
  $("#design-controls").innerHTML = controls(p);
  $(".portrait-art").dispatchEvent(new Event("silhouette"));
}
function switchLook(next) {
  if (!p?.career || tab !== "me" || busy || modal.open) return;
  changeLook(next);
  const holder = $(".companion");
  holder.append($(".portrait-art"));
  $(".pane[data-part=cover]").innerHTML = cover();
  $("#design-controls").innerHTML = controls(p);
  document.body.classList.toggle("exploring", !!look);
  showPart("cover");
  sendSignal(0, 3);
  window.scrollTo(0, 0);
}
function chooseNode(i, scroll = false) {
  active = i;
  $(".pane[data-part=map]").dataset.layer = "report";
  showPart("map");
  $(".constellation").dataset.active = i;
  sendSignal(i, 6);
  const focused = document.activeElement?.classList.contains("branch"),
    jobFocused = document.activeElement?.classList.contains("job-node");
  $("#wires").innerHTML = connections();
  $("#insight").innerHTML = insight();
  if (focused)
    $(jobFocused ? ".job-node.lit" : ".skill-node.lit").focus({
      preventScroll: true,
    });
  if (scroll || innerWidth < 770)
    $(innerWidth < 770 ? "#insight" : ".atlas").scrollIntoView({
      block: "nearest",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
}

function passport() {
  if (tab === "me" && p.career) return talent();
  const me = tab === "me";
  return `<div class="title row"><h1>${me ? "Мой паспорт" : h(p.name)}</h1>${me ? button(p.fresh ? "Вернуть демо-профиль" : "Начать с чистого листа", "reset", "ghost") : link("Открыть Studio　↗", "studio", id, "primary")}</div><div class="layout"><div class="stack">${hero()}${deepProfile(true)}${updates()}${letters(me)}
${p.step ? `<article><div class="row"><small>${p.done.length ? "✓ Проба завершена" : "Ближайшая проба"}</small>${me ? button(p.done.length ? "Добавить отзыв" : "Как прошло?", "step", "soft") : ""}</div><h3>${h(p.step)}</h3>${p.done.length ? `<p>${h(p.facts.find((f) => f.kind === "step")?.text)}</p>` : ""}</article>` : ""}
${me ? energy() : ""}
<article><div class="row"><h2>Память паспорта</h2>${me ? button("＋ Запись", "add", "soft") : ""}</div><p class="hint">${me ? "Записи доступны Sofia и специалисту. Самочувствие видите только вы и Sofia." : "Здесь только общие записи. Личный чат и самочувствие скрыты."}</p>${p.facts.map((f) => `<details class="fact" ${f.id > 0 ? "open" : ""}><summary>${h(f.category)} <span>${h(f.role || f.source)} ${f.at ? "· " + date(f.at) : ""}</span></summary><p>${h(f.text)}</p>${workLink(f)}${me ? button("Изменить", "edit", "soft", f.id) + "　" + button("Убрать из памяти", "forget", "ghost", f.id) : ""}</details>`).join("") || "Пока нет записей"}</article>
${p.fresh ? "" : `<article><h2>Карта предпочтений</h2><div class="chart">${radar(p)}<div>${p.axes.map((x, i) => `<div class="row"><span>${h(x)}</span><b>${p.scores[i]}</b></div><div class="track"><i style="width:${p.scores[i]}%"></i></div>`).join("")}</div></div><p class="hint">По исходной анкете · условная шкала от 0 до 100</p><h3>Направления для пробы</h3>${p.roles.map((v, i) => button(h(v) + " ↗", "reader", "soft role", 25 + 6 * i)).join("")}</article>`}</div>${me ? chat() : directory()}</div>`;
}
function energy() {
  let log = p.mood.slice(-12);
  return `<article><div class="row"><h2>Сколько сейчас сил?</h2><small>Только для вас</small></div><div class="energy">${["Мало", "Немного", "Хватает", "Много", "В избытке"].map((x, i) => button(`<i style="--c:${["#e48b74", "#e1b563", "#8ab5cd", "#6c9ed6", "#7c62d9"][i]}"></i>${x}`, "mood", log.at(-1)?.ref === i + 1 ? "active" : "", i + 1)).join("")}</div>${log.length ? `<div class="flex"><div class="spark">${log.map((x) => `<i title="${date(x.at)} · ${x.ref}/5" style="height:${x.ref * 20}%"></i>`).join("")}</div><span class="hint">Последняя отметка · ${log.at(-1).ref}/5</span></div>` : '<span class="hint">Sofia учтёт вашу отметку, когда предложит нагрузку.</span>'}</article>`;
}
function chat() {
  let locked = p.subscription.status === "expired";
  return `<article class="chat"><div class="chathead flex"><img src="/sofia/mark.svg" alt=""><div><h2>Sofia</h2><span class="hint">${locked ? "Подписка закончилась" : "Доступ до " + date(p.subscription.expiry)}</span></div><small>Личный чат</small></div><div id="messages"><div class="bubble">${h(p.name.split(" ")[0])}, ${p.fresh ? "расскажите, что сейчас интересно. Мы начнём с чистого листа." : `давайте разберём вашу пробу. Что в ней хочется повторить, а что вы бы изменили?`}</div>
${p.chat.map((x) => `<div class="bubble mine">${h(x.text)}</div><div class="bubble">${h(x.reply)}${sources(x.sources)}</div>${p.facts.some((f) => f.ref === x.id) ? "<small>✓ В памяти паспорта</small>" : button(x.memory ? "Запомнить в паспорте ＋" : "Сохранить часть сообщения", "remember", "soft", x.id)}`).join("")}</div>
${locked ? '<p class="hint">Отчёт и записи доступны. Для новых сообщений нужна активная подписка.</p>' : `<div class="prompts flex">${["Что попробовать?", "Какие у меня сильные стороны?"].map((t) => button(t, "prompt", "soft", t)).join("")}</div><div class="compose">${field("ask", "Расскажите, что нового…", "", 2)}<button class="primary send" aria-label="Отправить сообщение" data-cmd="ask">↑</button></div><div class="hint">Только подтверждённые записи попадут в паспорт.</div>`}</article>`;
}
function directory() {
  return `<article class="directory"><h2>Участники · 20</h2>${searchBox()}<div id="people"></div></article>`;
}
function searchBox() {
  return `<input type="search" id="search" aria-label="Поиск по имени" placeholder="Найти по имени" value="${h(query)}">`;
}
function list() {
  const rows = data.people.filter((x) => x.name.toLowerCase().includes(query.toLowerCase().trim()));
  (modal.open ? modal : root).querySelector("#people").innerHTML =
    rows
      .map((x) => link(avatar(x) + h(x.name), tab, x.id, "person " + (x.id === id ? "picked" : "")))
      .join("") || "<p>Совпадений нет</p>";
}
function mentorQueue(rows) {
  const waiting = rows.filter((x) => x.pending).sort((a, b) => b.pending - a.pending);
  return `<article id="mentorQueue"><div class="row"><h2>Ждут ответа ментора</h2><b>${waiting.length}</b></div>
    ${
      waiting
        .map(
          (
            x,
          ) => `<p class="row"><span>${h(x.name)}<br><small>Сообщений · ${x.pending}　Результатов · ${x.outcomes}　Заметок · ${x.observations}</small></span>
      ${link("Ответить ↗", "studio", x.id, "soft")}</p>`,
        )
        .join("") || "<p>Все сообщения разобраны.</p>"
    }</article>`;
}

function updateLetterType() {
  const note = $("#letterType").value === "observation";
  const submit = $('[data-cmd="publish"]');
  if (submit) submit.textContent = note ? "Отправить в советы ↗" : "Отправить в чат ↗";
  $("#letterHint").textContent = note
    ? "Заметка появится в «Советах». Участник сам решает, добавить ли её в паспорт."
    : "Сообщение появится в диалоге с ментором.";
  $("#letter").placeholder = note
    ? "Какие особенности вы заметили в паспорте?"
    : "Напишите ответ или предложите следующий шаг";
}
function studio() {
  const locked = ["cancel", "expired"].includes(p.subscription.status);
  const roles = [...(p.career?.routes || []).map((r, i) => ({ ...r, key: "r" + i })), ...p.atlas];
  const notes = p.letters.filter((m) => m.observation);
  const thread = [...p.letters.filter((m) => !m.observation), ...p.mentor_replies].sort(
    (a, b) => b.id - a.id,
  );
  const recent = thread[0]?.kind === "mentor_reply" ? thread[0] : null;
  const outcome = (m) => p.facts.find((f) => f.assignment && f.id === m.ref);
  const message = (m) => {
    const result = outcome(m);
    return `<article class="note"><small>${m.kind === "mentor_reply" ? h(p.name) : m.observation ? "Заметка к паспорту" : "Ментор"} · ${date(m.at)}${m.role ? " · " + h(m.role) : ""}</small>
      ${result ? `<p><b>${h(result.assignment)}</b><br>${h(result.text)}</p>` : ""}
      <p>${h(m.text)}</p>${m.reaction ? `<b>${h(m.reaction)}</b>` : ""}</article>`;
  };
  const results = p.facts.filter((x) => x.assignment);
  return `<div class="title row"><h1>Sofia Studio</h1>${link("Паспорт ↗", "team")}</div>
  <div class="layout"><div class="stack">
    <div class="row"><h2>${h(p.name)}</h2>${sharedEnergy(p.subscription)}</div>
    ${recent ? message(recent) : ""}
    <article><h2>${recent ? "Ответ участнику" : "Сообщение участнику"}</h2>
    <label>Профессия<select id="letterRole"><option value="">Общий вопрос</option>${roles.map((r) => `<option value="${h(r.key)}" ${recent?.role_key === r.key ? "selected" : ""}>${h(r.role)}</option>`).join("")}</select></label>
    <label>Куда отправить<select id="letterType"><option value="reply">Чат · Сообщение</option><option value="observation">Советы · Заметка к паспорту</option></select></label>
    <small id="letterHint"></small>
    <label>Текст${field("letter", "Напишите ответ или предложите следующий шаг", "", 4)}</label>
    ${locked ? "<p>Отправка приостановлена. Проверьте подписку в разделе «Pulse».</p>" : button("Отправить в чат ↗", "publish", "primary")}
    <details><summary>Подготовить черновик с Sofia</summary><label>Задача<select id="plan">${select(data.plans, selectedPlan)}</select></label><label>Что учесть${field("brief", "Например, предложить вариант без созвона", "", 2)}</label>${button("Подготовить с Sofia", "draft", "soft")}<div id="refs"></div></details></article>
    ${thread
      .slice(recent ? 1 : 0)
      .map(message)
      .join("")}</div>
    <div class="stack"><article id="studioNotes"><div class="row"><h2>Заметки к паспорту</h2><b>${notes.length}</b></div>
    ${
      notes
        .map(
          (m) => `<p><small>${date(m.at)} · ${h(m.role || "Общая заметка")}</small><br>${h(m.text)}
      ${p.facts.some((f) => f.mentor_ref === m.id) ? "<br><small>Добавлено в паспорт</small>" : ""}</p>`,
        )
        .join("") || "<p>Здесь сохраняются заметки, отправленные в «Советы».</p>"
    }
    </article><article><div class="row"><h2>Результаты практики</h2><a href="./motion.html?id=${id}#tips">Советы ↗</a></div>
    ${results.map((f) => `<p><small>${h(f.role)} · ${date(f.at)}</small><br><b>${h(f.assignment)}</b><br>${h(f.text)}<br>${button("Разобрать в Copilot ↗", "consult-result", "ghost", f.id)}</p>`).join("") || "Участник пока не записал результат."}</article>
    <article><h2>Контекст</h2>${p.career ? `<p>${h(p.career.drive)}</p><small>Рабочая среда</small><p>${h(p.career.setting)}</p>${routesBrief()}` : ""}
    ${p.facts
      .filter((x) => !x.assignment)
      .map((x) => `<p><small>${h(x.role || x.category)}</small><br>${h(x.text)}</p>${workLink(x)}`)
      .join("")}</article></div></div>`;
}
const levels = ["В ритме", "Внимание", "Пауза от 7 дней", "Без продления"];
const statuses = {
  active: "Активна",
  renew: "Продлена",
  cancel: "Автопродление отключено",
  expired: "Истекла",
};
const eventNames = {
  checkin: "Оценка самочувствия",
  mentor_reply: "Вопрос ментору",
  survey: "Изменена анкета",
  edit: "Запись изменена",
  visit: "Активность в кабинете",
  step: "Завершена проба",
  fact: "Новая запись",
  forget: "Память обновлена",
  mood: "Активность в кабинете",
  letter: "Отправлена рекомендация",
  reaction: "Отклик на совет",
  chat: "Активность в кабинете",
  subscription: "Подписка изменена",
  reset: "Новый паспорт",
  restore: "Возврат демо-профиля",
};
const filters = [
  "Все",
  "Нужна помощь",
  "До 3 дней",
  "Без продления",
  "После совета",
  "Мало сил",
  "Ждут ответа",
];
function match(x, f) {
  return [
    true,
    needsHelp(x),
    x.days <= 3 && x.level < 3,
    x.level === 3,
    !!x.contact,
    x.support,
    x.pending > 0,
  ][filters.indexOf(f)];
}
function heat(x) {
  return `<div class="heat" aria-label="Активность за 14 дней">${x.trend.map((v, i) => `<i style="--v:${Math.min(v, 5)}" title="${date(Date.now() - (13 - i) * 86400000)} · действий ${v}"></i>`).join("")}</div>`;
}
function pulse() {
  let rows = data.people,
    sent = rows.filter((x) => x.contact),
    back = sent.filter((x) => x.returned).length;
  let counts = Array.from({ length: 14 }, (_, i) => rows.filter((x) => x.trend[i]).length);
  return `<div class="title row"><h1>${sections.pulse}</h1><span class="hint">Демо · 20 участников</span></div><div class="metrics"><article class="history"><small>Активны сегодня</small><div class="stat">${counts.at(-1)} <em>/ ${rows.length}</em></div><div class="bars">${counts.map((v, i) => `<i style="height:${(v / Math.max(...counts)) * 100}%" title="${date(Date.now() - (13 - i) * 86400000)} · ${v} чел."></i>`).join("")}</div><span>Последние 14 дней</span></article>${[
    ["Требуют внимания", 1, "Перейти к списку ↗"],
    ["Мало сил", 5, "Оценка 1–2 за неделю"],
    [
      "Вернулись после совета",
      4,
      "Получили " + sent.length + " · продлили " + sent.filter((x) => x.renewed).length,
    ],
  ]
    .map(([v, k, t]) =>
      button(
        `<small>${v}</small><div class="stat">${k === 4 ? back : rows.filter((x) => match(x, filters[k])).length}</div><span>${t}</span>`,
        "filter",
        "metric",
        filters[k],
      ),
    )
    .join("")}</div>
<div class="filters flex">${filters.map((f) => button(f, "filter", filter === f ? "primary" : "soft", f)).join("")}</div>
<div class="layout pulse"><article class="queue">${searchBox()}<div class="line legend"><span>Участник</span><span>14 дней</span><span>Силы</span><span>Шаги</span></div><div id="queue">${queue()}</div></article>${pool().some((x) => x.id === id) ? detail(data.people[id - 1]) : '<article class="detail">Выберите участника из списка.</article>'}</div>`;
}
function pool() {
  return data.people
    .filter((x) => match(x, filter) && x.name.toLowerCase().includes(query.toLowerCase().trim()))
    .sort(
      (a, b) =>
        Number(b.support) - Number(a.support) ||
        b.pending - a.pending ||
        [3, 1, 0, 2][a.level] - [3, 1, 0, 2][b.level] ||
        a.days - b.days ||
        b.idle - a.idle,
    );
}
function queue() {
  return (
    pool()
      .map((x) =>
        link(
          `<div class="flex">${avatar(x)}<div><b>${h(x.name)}</b><div class="level l${x.level}">${statusLine(x)}</div></div></div>${heat(x)}${sharedEnergy(x)}<span>${x.outcomes}</span>`,
          "pulse",
          x.id,
          "line " + (id === x.id ? "picked" : ""),
        ),
      )
      .join("") || "<p>Нет участников по этому фильтру.</p>"
  );
}
function detail(x) {
  return `<article class="detail"><div class="flex">${avatar(x)}<h2>${h(x.name)}</h2></div><p class="level l${x.level}">${statuses[x.status]} · ${date(x.expiry)}</p>${heat(x)}<p class="hint">За 14 дней · ${x.trend.filter(Boolean).length} дн. активности<br>Последнее действие · ${date(x.last)}</p>${pulseCard(x)}
<p>${x.progress.map((v) => h(v.role) + " · " + v.steps + "/3").join("<br>")}</p>
<div class="flex">${link("Паспорт ↗", "team", id, "soft")}${x.level === 3 ? link("История Studio", "studio", id) : ""}</div>
<details id="subscriptionHistory"><summary>События и подписка</summary>${x.events.map((e) => `<p>${date(e.at)} · ${eventNames[e.kind]}</p>`).join("")}<p class="hint">Симуляция без платежей и рассылок</p><div class="flex">${[
    ["Продлить", "renew"],
    ["Отменить продление", "cancel"],
    ["Завершить", "expired"],
  ]
    .map(([v, k]) => button(v, "subscription", "soft", k))
    .join(
      "",
    )}</div></details><details><summary>Как читать Pulse</summary><p>Чем темнее квадрат, тем больше действий за день. Пауза от 7 дней при действующем продлении — повод предложить помощь. После 4 дней или за 3 дня до окончания стоит обратить внимание. Отключение продления и истечение срока рассматриваем отдельно.</p><p>Возврат означает любое действие после последнего совета. Продление считаем отдельно по изменению подписки после совета. Это не доказывает, что совет помог. Открытие страницы не считается.</p></details></article>`;
}
function reader(n) {
  page = Math.max(1, Math.min(n || 1, p.pages.length));
  if (!modal.open)
    popup(
      "Профориентация",
      `<div class="paper"></div><div class="row controls">${button("←", "prev", "soft")}<select aria-label="Страница" id="pages">${select(p.pages.map((s) => s.n + " · " + s.title))}</select>${button("→", "next", "soft")}<a class="primary" href="/api/sofia/person/${id}/pdf" download>Скачать PDF</a></div>`,
      "reader",
    );
  $(".paper").innerHTML = slide(p, p.pages[page - 1]);
  $("#pages").value = page - 1;
}
const categories = [
  "Интерес",
  "Цель",
  "Опыт",
  "Условия",
  "Впечатления",
  "Самочувствие",
  "О себе",
  "Сомнение",
];
function record(x, edit = false, suggested = "") {
  popup(
    "Запись в паспорт",
    `<select aria-label="Раздел" id="category">${select(categories, Math.max(0, categories.indexOf(x?.category)))}</select>${field("record", "Что важно запомнить?", x?.memory || x?.text)}${p.career && !p.fresh && x?.route == null ? `<label>Направление на карте<select id="memory-route">${select(["Без привязки", ...p.career.routes.map((r) => r.role), ...(p.atlas || []).map((c) => c.role)], (p.atlas || []).some((c) => c.key === (suggested || x?.explore_key)) ? 1 + p.career.routes.length + p.atlas.findIndex((c) => c.key === (suggested || x?.explore_key)) : (x?.career_index ?? -1) + 1)}</select></label><label>Как запись влияет на выбор<select id="memory-effect">${select(["Поддерживает интерес", "Вызывает сомнение"], Number((x?.explore_effect || x?.career_effect) === "сомнение"))}</select></label>` : ""}${x?.route != null ? urlField(x.url) : ""}<p class="hint">Самочувствие останется личным. Остальные записи увидит специалист.</p>${button("Сохранить", edit ? "update" : "fact", "primary", x?.id || 0)}`,
  );
}
function val(s) {
  return $(s).value.trim();
}
document.addEventListener("click", (e) => {
  const rail = $("#showRail");
  if (e.target.closest("#showRail")) {
    rail.setAttribute("aria-expanded", document.body.classList.toggle("railOpen"));
    return;
  }
  if (rail) {
    document.body.classList.remove("railOpen");
    rail.setAttribute("aria-expanded", "false");
  }
  const section = e.target.closest("[data-scroll]");
  if (section) {
    e.preventDefault();
    document.getElementById(section.dataset.scroll)?.scrollIntoView({ block: "start" });
    return;
  }
  const chosen = e.target.closest('dialog a[href^="#"]');
  if (chosen) {
    e.preventDefault();
    location.hash = chosen.hash;
    close();
    return;
  }
  const el = e.target.closest("button[data-cmd]");
  if (!el) return;
  const { cmd: c, val: v } = el.dataset;
  if (c === "theme") {
    const next = document.documentElement.dataset.theme === "dark" ? "pearl" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem(themeKey, next);
    localStorage.setItem("live-light", String(next !== "dark"));
    applyPortraitTheme();
    return;
  }
  if (c === "close") return close();
  if (busy) return toast("Дождитесь завершения запроса");
  switch (c) {
    case "silhouette":
      return switchSilhouette(+v);
    case "look":
      if (!+v && comparingPortraits()) return switchSilhouette(0);
      return switchLook(+v);
    case "pick":
      return selectFeature(+v, p);
    case "cycle":
      return cycleFeature(+v, p);
    case "ask-look": {
      const q = el.firstChild.textContent.trim();
      showPart("chat");
      if ($("#ask")) {
        if (!val("#ask")) $("#ask").value = q;
        $("#ask").focus();
      }
      return;
    }
    case "part":
      window.scrollTo(0, 0);
      return showPart(v);
    case "map-view":
      showPart("map");
      $(".pane[data-part=map]").dataset.layer = v;
      for (const control of document.querySelectorAll(".atlas-switch button"))
        control.setAttribute("aria-pressed", String(control.dataset.val === v));
      sendSignal(v === "report" ? 1 : 4, 6);
      return;
    case "explore-role": {
      const card = p.atlas.find((c) => c.key === v);
      selectDiscovery(card);
      return;
    }
    case "explore-answer":
      return record(null, false, v);
    case "explore-chat": {
      const card = p.atlas.find((c) => c.key === v);
      showPart("chat");
      if (!val("#ask"))
        $("#ask").value =
          `Хочу исследовать направление «${card.role}». ${card.question} Помоги разобрать мой опыт.`;
      $("#ask").focus();
      return;
    }
    case "node":
      return chooseNode(+v);
    case "route-open":
      close();
      return chooseNode(+v, true);
    case "compare-routes":
      return popup(
        "Сравнение ролей",
        '<div class="compare">' +
          p.career.routes
            .map(
              (r, i) =>
                `<article><h2>${h(r.role)}</h2><p>${h(r.example)}</p><small>Зона роста</small><p>${h(r.gap)}</p><small>Результат для портфолио</small><p>${h(r.artifact)}</p><p>${h(r.criterion)}</p>${button("Выбрать роль", "route-open", "primary", 2 * i)}</article>`,
            )
            .join("") +
          "</div>",
        "compare-dialog",
      );
    case "use-path": {
      const r = p.career.routes[+v];
      $("#brief").value = [$("#brief").value, r.role + ". " + r.trial + " " + r.criterion]
        .filter(Boolean)
        .join("\\n")
        .slice(0, 2200);
      $("#brief").closest("details").open = true;
      $("#brief").focus();
      return;
    }
    case "project": {
      sendSignal(+v, 6);
      const r = p.career.routes[Math.floor(+v / 2)];
      return popup(
        "Добавить в портфолио",
        `<h3>${h(r.artifact)}</h3><p>${h(r.trial)}</p><small>Критерий проверки</small><p>${h(r.criterion)}</p>${field("outcome", "Что сделали, что получилось и что измените?", "", 5)}${urlField()}<p class="hint">Результат будет виден специалисту и попадёт в память Sofia.</p>${button("Сохранить результат", "outcome", "primary", v)}`,
      );
    }
    case "outcome":
      return save(
        "step",
        {
          text: val("#outcome"),
          url: val("#project-url"),
          route: Math.floor(+v / 2),
          skill: +v % 2,
        },
        "Работа добавлена в портфолио",
      );
    case "discuss": {
      const r = p.career.routes[Math.floor(+v / 2)];
      showPart("chat");
      if ($("#ask")) {
        if (!val("#ask"))
          $("#ask").value =
            `Как проверить направление «${r.role}» с учётом моих условий? Особенно интересует навык «${r.skills[+v % 2]}».`;
        $("#ask").focus();
      }
      return;
    }
    case "review-draft":
      if (!val("#letter")) return toast("Сначала подготовьте рекомендацию");
      return goWith("inspector", "audit", val("#letter"));
    case "audit-result": {
      const [run, index] = v.split("|");
      return goWith("inspector", "audit", p.work.find((x) => x.id === +run).results[index].report);
    }
    case "consult-result": {
      const item = p.facts.find((f) => f.id === +v);
      return goWith("copilot", "transcript", item.text);
    }
    case "transfer": {
      const x = p.work.find((x) => x.id === +v);
      if (x.kind === "consult") return goWith("studio", "letter", x.step);
      const lines = x.text
        .split(/\r?\n/)
        .map((t) => t.trim())
        .filter(Boolean);
      x.issues.forEach((issue, j) => (lines[issue.line - 1] = val("#fix-" + x.id + "-" + j)));
      return goWith("studio", "letter", lines.join("\n"));
    }
    case "inspect":
      return save(c, { text: val("#audit") }, "Проверка завершена");
    case "consult":
      return save(c, { text: val("#transcript") }, "Разбор сохранён");
    case "experiment":
      return save(
        c,
        {
          text: val("#criterion"),
          left: val("#left"),
          right: val("#right"),
          compare: $("#compare").checked,
        },
        "Сравнение завершено",
      );
    case "refresh":
      return load();
    case "reader":
      return reader(+v);
    case "prev":
      return reader(Math.max(1, page - 1));
    case "next":
      return reader(page + 1);
    case "choose":
      query = "";
      popup("Демо · 20 историй", searchBox() + '<div id="people"></div>');
      list();
      modal.querySelector("#search").focus();
      break;
    case "mood":
      sendSignal(+v - 1, 5);
      return save(c, { ref: +v }, "Отметка сохранена только для вас");
    case "prompt":
      sendSignal(3, 5);
      $("#ask").value = v;
      $("#ask").focus();
      break;
    case "ask":
      if (val("#ask")) return save("chat", { text: val("#ask") });
      break;
    case "remember":
      return record(p.chat.find((x) => x.id === +v));
    case "add":
      sendSignal(1, 4);
      return record();
    case "edit":
      sendSignal(2, 4);
      return record(
        p.facts.find((x) => x.id === +v),
        true,
      );
    case "update":
      return save(
        "edit",
        {
          ref: +v,
          text: val("#record"),
          ...($("#memory-route")
            ? {
                explore_key:
                  p.atlas?.[Number(val("#memory-route")) - 1 - p.career.routes.length]?.key || "",
                memory_route:
                  Number(val("#memory-route")) <= p.career.routes.length
                    ? Number(val("#memory-route")) - 1
                    : -1,
                memory_effect: Number(val("#memory-effect")) ? "сомнение" : "интерес",
              }
            : {}),
          url: $("#project-url") ? val("#project-url") : "",
          category: categories[+val("#category")],
        },
        "Запись обновлена",
      );
    case "fact":
      return save(
        "fact",
        {
          ref: +v,
          text: val("#record"),
          ...($("#memory-route")
            ? {
                explore_key:
                  p.atlas?.[Number(val("#memory-route")) - 1 - p.career.routes.length]?.key || "",
                memory_route:
                  Number(val("#memory-route")) <= p.career.routes.length
                    ? Number(val("#memory-route")) - 1
                    : -1,
                memory_effect: Number(val("#memory-effect")) ? "сомнение" : "интерес",
              }
            : {}),
          url: $("#project-url") ? val("#project-url") : "",
          category: categories[+val("#category")],
        },
        "Запись добавлена в паспорт",
      );
    case "step":
      sendSignal(1, 3);
      return popup(
        "Как прошла проба?",
        `<p>${h(p.step)}</p>${field("review", "Что получилось? Что хочется изменить?")}${button("Сохранить впечатление", "review", "primary")}`,
      );
    case "review":
      return save(
        "step",
        { text: val("#review"), category: "Впечатления" },
        "Проба отмечена в паспорте",
      );
    case "forget":
      return popup(
        "Убрать из памяти?",
        `<p>Sofia перестанет использовать запись, прежний диалог для поиска. Если убрать ответ анкеты, поиск по исходному отчёту тоже отключится. Файл отчёта и история чата сохранятся.</p>${button("Убрать", "remove", "primary", v)}`,
      );
    case "remove":
      return save("forget", { ref: +v }, "Запись убрана из памяти");
    case "reset":
      return popup(
        p.fresh ? "Вернуть исходный пример?" : "Начать с чистого листа?",
        `<p>${p.fresh ? "Откроется исходная демо-анкета с отчётом." : "Новый паспорт будет пустым. Тест в демо не проводится. Исходный пример можно вернуть."} Текущий чат, советы и записи исчезнут из кабинета и контекста Sofia. История останется в локальной базе. Подписка сохранится.</p>${button("Продолжить", "confirm", "primary")}`,
      );
    case "confirm":
      return save(p.fresh ? "restore" : "reset");
    case "draft":
      return save("draft", {
        plan: selectedPlan,
        text: val("#brief") || data.plans[selectedPlan],
      });
    case "publish":
      return save(
        "letter",
        {
          plan: selectedPlan,
          text: val("#letter"),
          role_key: val("#letterRole"),
          observation: val("#letterType") === "observation",
        },
        val("#letterType") === "observation"
          ? "Заметка появилась в советах"
          : "Сообщение отправлено в чат",
      );
    case "react":
      sendSignal(2, 3);
      return save(
        "reaction",
        { ref: +v.split("|")[0], text: v.split("|")[1] },
        "Специалист увидит ваш отклик",
      );
    case "subscription":
      return save(c, { text: v }, "Демо-подписка обновлена");
    case "filter":
      filter = v;
      query = "";
      if (pool().length && !pool().some((x) => x.id === id))
        location.hash = route("pulse", pool()[0].id);
      else load(true);
      break;
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "search") {
    query = e.target.value;
    if (modal.open || tab === "team") list();
    else if (tab === "people") $("#roster").innerHTML = roster();
    else if (tab === "dataset") $("#dataset").innerHTML = dataset();
    else if (tab === "pulse") {
      $("#queue").innerHTML = queue();
      $(".pulse .detail").hidden = !pool().some((x) => x.id === id);
    }
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "pageSource" && e.target.value) {
    const s = p.pages[+e.target.value - 1];
    $("#audit").value = s.body + "\\n" + s.tip;
  }
  if (e.target.id === "pages") reader(+e.target.value + 1);
  if (e.target.id === "letterType") updateLetterType();
  if (e.target.id === "plan") selectedPlan = +e.target.value;
});
document.addEventListener("keydown", (e) => {
  if (
    look &&
    (look !== 1 || comparingPortraits()) &&
    tab === "me" &&
    !modal.open &&
    !e.altKey &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.target.closest("input,textarea,select,[contenteditable]") &&
    ["ArrowLeft", "ArrowRight"].includes(e.key)
  ) {
    e.preventDefault();
    const delta = e.key === "ArrowLeft" ? 8 : 10;
    if (comparingPortraits()) switchSilhouette(((selection() + delta) % 10) + 1);
    else switchLook(((look + delta) % 10) + 1);
    return;
  }
  if (e.target.id === "ask" && e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $(".send").click();
  }
  if (modal.open && modal.classList.contains("reader") && e.target.tagName !== "SELECT") {
    if (e.key === "ArrowLeft") reader(Math.max(1, page - 1));
    if (e.key === "ArrowRight") reader(page + 1);
  }
});
window.onhashchange = () => {
  rememberFields();
  if (location.hash.split("/")[0] !== "#" + tab) {
    query = "";
    filter = "Все";
  }
  load();
};
load();

document.addEventListener("input", (e) => {
  if (e.target.matches(".map-zoom input"))
    document.querySelector(".map-scroll .constellation").style.width = e.target.value + "%";
});

document.addEventListener("input", (e) => {
  if (e.target.matches("[data-atlas-zoom]"))
    e.target.closest(".discovery").querySelector(".discovery-grid").style.zoom =
      Number(e.target.value) / 100;
});

let refreshing = false;
async function refreshInbox() {
  const canRefresh = () =>
    data &&
    !busy &&
    !root.inert &&
    !modal.open &&
    !document.hidden &&
    tab !== "me" &&
    $("#accounts").hidden &&
    !document.querySelector(".desk details[open]") &&
    canRefreshEditor("#letter");
  if (refreshing || !canRefresh()) return;
  refreshing = true;
  const current = serial;
  try {
    const cohort = ["home", "pulse", "analytics", "dataset", "people"].includes(tab);
    const { revision } = await api(cohort ? "mentor-inbox" : "person/" + id + "/updates");
    if (current !== serial || !canRefresh()) return;
    const before = cohort ? Math.max(...data.people.map((r) => r.revision)) : p.revision;
    if (before !== revision) {
      await load(true, canRefresh);
    }
  } catch {
    /* Retry on the next tick. */
  } finally {
    refreshing = false;
  }
}
setInterval(refreshInbox, 7000);
document.addEventListener("visibilitychange", refreshInbox);
window.addEventListener("focus", refreshInbox);
