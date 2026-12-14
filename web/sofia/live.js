import { apiFetch } from "./api-fetch.js";
import { canRefreshEditor, captureEditor } from "./composer.js";
import { switcher, setupAccounts } from "./switcher.js?v=1";
import { portrait } from "./portrait.js?v=profile81";
import { noteEditor } from "./memory.js?v=7";
import { esc } from "./deck.js";
const $ = (s) => document.querySelector(s);
const left = $("#left"),
  right = $("#right"),
  art = $("#art");
const unified = document.body.hasAttribute("data-unified");
const studio = unified ? await import("./motion.js?v=148") : null;
const views = ["passport", "about", "map", "tips", "chat"];
const categories = [
  "Интерес",
  "Цель",
  "Опыт",
  "Условия",
  "Впечатления",
  "Сомнение",
  "О себе",
  "Самочувствие",
];
let person,
  roles,
  dispose,
  busy = false,
  selected = 0,
  fact = 0,
  tip = 0,
  scale = 1;
const view = () => (views.includes(location.hash.slice(1)) ? location.hash.slice(1) : "passport");
const key = (name) => "sofia-live-" + person.id + "-" + person.version + "-" + name;
const chosen = () => roles.findIndex((r) => r.key === localStorage.getItem(key("trial")));
const source = (f) =>
  f.explore_key ||
  (f.route != null ? "r" + f.route : f.career_index >= 0 ? "r" + f.career_index : "");
const evidence = (r) =>
  person.facts.filter((f) => f.category !== "Самочувствие" && source(f) === r.key);
const button = (cmd, label, value = "", style = "link") =>
  `<button class="${style}" data-action="${cmd}" data-value="${esc(value)}">${esc(label)}</button>`;
const tag = (text) => `<div class="eyebrow">${esc(text)}</div>`;
const pdf = () =>
  `<a href="/api/sofia/person/${person.id}/pdf" download>↓ Скачать PDF · ${person.pages.length} стр.</a>`;
const options = (items, i) =>
  items
    .map((s, k) => `<option value="${k}" ${k === i ? "selected" : ""}>${esc(s)}</option>`)
    .join("");
const list = (items, current) =>
  `<div class="scroll">${items.map(([name, description], i) => `<button class="row" data-action="select" data-value="${i}" aria-pressed="${i === current}"><span><small>${esc(description)}</small>${esc(name)}</span></button>`).join("")}</div>`;
function status(text) {
  $("#status").textContent = text;
}
function theme(light) {
  document.body.classList.toggle("light", light);
  art.dataset.inverse = light ? "3" : "1";
  localStorage.setItem("live-light", String(light));
  if (studio) {
    art.dispatchEvent(new CustomEvent("resonate", { detail: [1, 3] }));
    return;
  }
  signal([...$("#points").children].findIndex((el) => el.classList.contains("on")));
}
function signal(i) {
  const node = $("#points").children[i];
  const position = node ? Math.max(0, Math.min(100, (parseFloat(node.style.top) - 7) / 0.86)) : 0;
  art.dataset.signal = position + ",101";
  art.dispatchEvent(new CustomEvent("resonate", { detail: [position, 101] }));
}
function draw() {
  const pin = $(".pin.on");
  const svg = $("#paths");
  svg.replaceChildren();
  if (!pin || innerWidth <= 790) return;
  const bounds = svg.getBoundingClientRect();
  const center = (el) => {
    const r = el.getBoundingClientRect();
    return [r.x + r.width / 2 - bounds.x, r.y + r.height / 2 - bounds.y];
  };
  const [x, y] = center(pin);
  const row = $(".row[aria-pressed=true]");
  const origin =
    row &&
    row.getBoundingClientRect().top >= row.parentElement.getBoundingClientRect().top &&
    row.getBoundingClientRect().bottom <= row.parentElement.getBoundingClientRect().bottom
      ? row
      : left;
  for (const [el, side] of [
    [origin, 1],
    [right, -1],
  ]) {
    const [cx, cy] = center(el);
    const end = cx + (side * el.offsetWidth) / 2;
    const mid = (x + end) / 2;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", `M${x},${y} C${mid},${y} ${mid},${cy} ${end},${cy}`);
    svg.append(path);
  }
}
function points(items, index) {
  $("#points").innerHTML = items
    .map(([name], i) => {
      const angle = (i / items.length) * 2 * Math.PI - 0.65;
      return `<button data-action="select" data-value="${i}" title="${esc(name)}" aria-label="${esc(name)}" class="pin ${i === index ? "on" : ""}" style="left:${50 + 40 * Math.sin(angle)}%;top:${50 - 43 * Math.cos(angle)}%"></button>`;
    })
    .join("");
  $("#caption").textContent = items[index]?.[0] || person.name;
  if (view() === "map") {
    [...$("#points").children].forEach((node, i) => {
      node.textContent = String(i + 1).padStart(2, "0");
      node.classList.toggle("known", !!roles[i].page || !!evidence(roles[i]).length);
    });
  }
  signal(index);
  const row = $(".row[aria-pressed=true]");
  if (row) {
    const box = row.parentElement;
    box.scrollTop = row.offsetTop - box.offsetTop - box.clientHeight / 2 + row.clientHeight / 2;
    box.scrollLeft = row.offsetLeft - box.offsetLeft - box.clientWidth / 2 + row.clientWidth / 2;
    box.onscroll = draw;
  }
  requestAnimationFrame(draw);
}
function focusRole(i) {
  selected = i;
  go("map");
}
function go(page) {
  if (view() === page) render();
  else location.hash = page;
}
function passport() {
  const p = person,
    [name, ...family] = p.name.split(" ");
  const focus = chosen();
  const goal = p.facts.find((f) => f.category === "Цель")?.text || p.career.drive;
  left.innerHTML =
    tag("Sofia " + (p.age < 18 ? "Junior" : "Pro")) +
    `<h1 class="name"><span>${esc(name)}</span>${esc(family.join(" "))}</h1><p class="muted">${esc(p.job)} · ${p.age}</p><p>${esc(goal)}</p><div class="actions">${pdf()}</div>`;
  const items = roles.map((r, i) => [
    r.role,
    i === focus ? "Моя проба" : r.page ? "Из диагностики" : "Из моего опыта",
  ]);
  const visible = items
    .map((item, i) => [item, i])
    .filter(([, i]) => i < 3 || evidence(roles[i]).length);
  right.innerHTML =
    tag(focus >= 0 ? "Продолжить пробу" : "Мой выбор") +
    `<h2>${focus >= 0 ? esc(roles[focus].role) : "Что проверить дальше?"}</h2><p>${esc(focus >= 0 ? roles[focus].trial : p.career.drive)}</p>` +
    list(
      visible.map((x) => x[0]),
      visible.findIndex((x) => x[1] === selected),
    ) +
    button("about", "Дополнить паспорт →");
  const index = Math.max(
    0,
    visible.findIndex((x) => x[1] === selected),
  );
  points(
    visible.map((x) => x[0]),
    index,
  );
  document
    .querySelectorAll("[data-action=select]")
    .forEach((el) => (el.dataset.value = visible[Number(el.dataset.value)][1]));
}
function about() {
  const facts = person.facts;
  fact = Math.max(0, Math.min(fact, facts.length - 1));
  const f = facts[fact];
  const items = facts.map((x) => [
    x.category,
    x.source + (x.at ? " · " + new Date(x.at).toLocaleDateString("ru") : ""),
  ]);
  left.innerHTML =
    tag("Память паспорта") +
    "<h1>Обо мне</h1>" +
    list(items, fact) +
    button("new", "＋ Добавить наблюдение");
  const r = roles.findIndex((x) => x.key === source(f || {}));
  right.innerHTML = f
    ? tag(f.source) +
      `<h2>${esc(f.category)}</h2><p>${esc(f.text)}</p><div class="actions">${button("edit", "Изменить", f.id)}${button("forget", "Убрать", f.id)}</div><hr>${r >= 0 ? button("role", roles[r].role + " ↗", r) : tag("Из отчёта") + esc(person.career.setting)}`
    : "Добавьте первое наблюдение.";
  points(items, fact);
}
function map() {
  const r = roles[selected],
    facts = evidence(r);
  const items = roles.map((role, i) => {
    const f = evidence(role)[0];
    return [
      role.role,
      i === chosen()
        ? "Проверяю сейчас"
        : f
          ? (f.explore_effect || f.career_effect) === "сомнение"
            ? "Есть сомнение"
            : "Мой опыт"
          : role.page
            ? "Стр. " + role.page
            : role.evidence?.length
              ? "Уточнить связь"
              : "Нужен пример",
    ];
  });
  left.innerHTML =
    tag("Профессии и опыт") +
    "<h1>Моя карта</h1>" +
    list(items, selected) +
    `<div class="actions">${button("zoom", "−", -1)}<small id="scale">${Math.round(scale * 100)}%</small>${button("zoom", "+", 1)}${button("compare", "Сравнить роли")}</div>`;
  right.innerHTML =
    tag(items[selected][1]) +
    `<h2>${esc(r.role)}</h2>` +
    (facts.length
      ? button("fact", "«" + facts[0].text + "» ↗", facts[0].id)
      : `<p>${esc(r.example || r.question)}</p>`) +
    (!facts.length && r.evidence?.length
      ? tag("Возможная связь") + button("linkRole", "«" + r.evidence[0].text + "» ↗")
      : "") +
    `<hr>${tag("Практическая проба")}<p>${esc(r.trial)}</p><div class="actions">${button("choose", chosen() === selected ? "Записать результат" : "Выбрать пробу", "", "primary")}${button("talk", "Обсудить с Sofia")}${chosen() === selected ? button("pause", "Отложить") : ""}</div>`;
  points(items, selected);
}
function tips() {
  const letters = person.letters;
  const items = [
    ...letters.map((l, i) => [
      "Совет специалиста " + (letters.length - i),
      l.reaction || "Новая рекомендация",
    ]),
    [roles[selected].role, "Проба по направлению"],
    ["Как учиться", "Из диагностики"],
    ["Рабочая среда", "Из диагностики"],
  ];
  tip = Math.min(tip, items.length - 1);
  left.innerHTML = tag("Рекомендации") + "<h1>Советы</h1>" + list(items, tip);
  const letter = letters[tip];
  const text =
    letter?.text ||
    [roles[selected].trial, person.career.learning, person.career.setting][tip - letters.length];
  right.innerHTML =
    tag(items[tip][1]) +
    `<h2>${esc(items[tip][0])}</h2><p>${esc(text)}</p><div class="actions">${letter ? ["Попробую", "Выполнено", "Не подходит"].map((s) => button("react", s, letter.id)).join("") : (tip === letters.length && chosen() === selected ? button("choose", "Записать результат", "", "primary") : "") + button("role", "Открыть направление ↗", selected)}${button("talk", "В чат с Sofia")}</div>`;
  points(items, tip);
}
function chat() {
  const r = roles[selected];
  const items = roles.map((role) => [role.role, role.page ? "Из отчёта" : "Из каталога"]);
  left.innerHTML = tag("Контекст разговора") + "<h1>Чат с Sofia</h1>" + list(items, selected);
  const locked = person.subscription.status === "expired";
  right.innerHTML =
    tag("Личный диалог") +
    `<div id="messages">${person.chat.map((m) => `<article><small>Вы</small><p>${esc(m.text)}</p><small>Sofia</small><p>${esc(m.reply)}</p>${person.facts.some((f) => f.ref === m.id) ? button("about", "В паспорте ↗") : button("memory", m.memory ? "Проверить запись ↗" : "Выбрать фрагмент", m.id)}</article>`).join("")}</div>` +
    (locked
      ? "Срок доступа к чату истёк."
      : `<p class="muted">${esc(r.question || r.trial)}</p><small id="sendState"></small><textarea id="draft" aria-label="Сообщение" placeholder="Что вы заметили?" maxlength="2000" rows="3"></textarea>${button("send", "Отправить ↑", "", "primary")}`);
  $("#messages").scrollTop = 1e7;
  if ($("#draft")) {
    $("#draft").value = sessionStorage.getItem(key("draft")) || "";
    $("#draft").oninput = (e) => sessionStorage.setItem(key("draft"), e.target.value);
  }
  points(items, selected);
}
function render() {
  if (!person?.career) return;
  const page = view();
  $("#who").textContent = page === "passport" ? person.name : "";
  if (studio)
    return studio.render({
      p: person,
      roles,
      categories,
      selected,
      choose: (i) => (selected = i),
      page,
      go,
      modal,
      record,
      save,
      button,
      key,
      evidence,
      pdf,
      options,
      render,
      source,
      chosen,
      busy: () => busy,
    });
  document.body.dataset.view = page;
  document
    .querySelectorAll("nav a")
    .forEach((a) => a.setAttribute("aria-current", a.hash === "#" + page));
  $("#points").style.setProperty("--scale", page === "map" ? scale : 1);
  ({ passport, about, map, tips, chat })[page]();
}
const dialog = $("dialog"),
  picker = $("#person");
function modal(content) {
  $("#editor").innerHTML = content + '<p role="alert" id="error"></p>';
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
async function request(id, body) {
  const res = await apiFetch(
    "/api/sofia/person/" + id,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, revision: person.revision, version: person.version }),
        }
      : { cache: "no-store" },
  );
  const data = await res.json();
  if (!res.ok)
    throw Error(
      typeof data.detail === "string" ? data.detail : "Проверьте данные и обновите страницу.",
    );
  return data;
}
async function load(id, roleKey) {
  const first = window.sofiaInitial?.profile;
  delete window.sofiaInitial;
  const p = first && String(first.id) === String(id) ? first : await request(id);
  applyProfile(p, roleKey);
}
function applyProfile(p, roleKey) {
  const id = p.id;
  if (!p.career)
    throw Error("У участника нет исходного отчёта. Откройте исходный кабинет для восстановления.");
  if (person?.id !== p.id) {
    dispose?.();
    const canvas = document.createElement("canvas");
    art.replaceChildren(canvas);
    dispose = portrait(canvas, p, studio?.effect);
    fact = tip = 0;
  }
  person = p;
  if (studio) {
    $("#accountSlot").innerHTML = switcher(p);
    const url = new URL(location.href);
    url.searchParams.set("id", id);
    history.replaceState(null, "", url);
  }
  roles = [...p.career.routes.map((r, i) => ({ ...r, key: "r" + i })), ...p.atlas];
  selected = Math.max(0, roleKey ? roles.findIndex((r) => r.key === roleKey) : chosen());

  $("#team").href = "./#team/" + id;
  render();
}
async function run(task) {
  if (busy) return;
  busy = picker.disabled = true;
  status("Загрузка…");
  try {
    await task();
  } catch (e) {
    if (person) picker.value = person.id;
    status(e.message);
    if (dialog.open) $("#error").textContent = e.message;
  } finally {
    busy = picker.disabled = false;
  }
}
function save(payload, page, route, finish = false, onSaved) {
  const origin = view();
  return run(async () => {
    const k = route?.key || roles[selected].key;
    if (payload.kind === "plan_update") status("Sofia готовит задания…");
    if (payload.kind === "chat") {
      status("Sofia изучает паспорт…");
      $("#draft").readOnly = true;
      $("#sendState").textContent = "Sofia изучает паспорт…";
    }
    try {
      const result = await request(person.id, payload);
      onSaved?.(result);
      if (payload.kind === "chat") sessionStorage.removeItem(key("draft"));
      if (finish) localStorage.removeItem(key("trial"));
      dialog.close();
      fact = 0;
      await load(person.id, k);
      if (view() === origin && view() !== page && payload.kind !== "chat") go(page);
      if (studio && view() === "chat") {
        if (payload.kind === "chat" || payload.kind === "fact") studio.animateChat(payload.kind);
      } else if (view() === page) art.dispatchEvent(new Event("saved"));
      status(payload.kind === "chat" || payload.kind === "skip_memory" ? "" : "Сохранено");
    } finally {
      if ($("#draft")) $("#draft").readOnly = false;
      if ($("#sendState")) $("#sendState").textContent = "";
    }
  });
}
function record(action, id, defaults = {}) {
  if (studio && action !== "result")
    return noteEditor({ action, id, person, roles, source, modal, save, page: view(), defaults });
  const f =
    (action === "edit" ? person.facts : action === "memory" ? person.chat : []).find(
      (x) => x.id === id,
    ) || {};
  const route = action === "result" ? selected : roles.findIndex((r) => r.key === source(f));
  const linked = !studio && action === "memory" && route < 0 ? selected : route;
  modal(
    tag(action === "result" ? "Результат пробы" : "Память паспорта") +
      '<h2>Что сохранить?</h2><textarea aria-label="Запись" id="note" rows="4" maxlength="1800">' +
      esc(f.memory || f.text) +
      "</textarea>" +
      '<label>Раздел<select id="cat">' +
      options(categories, categories.indexOf(f.category || "Опыт")) +
      "</select></label>" +
      '<div id="relation"><label>Связь с профессией<select id="relationId">' +
      options(["Без связи", ...roles.map((r) => r.role)], linked + 1) +
      "</select></label>" +
      '<select aria-label="Влияние" id="effect">' +
      options(
        ["Интерес", "Сомнение"],
        (f.explore_effect || f.career_effect) === "сомнение" ? 1 : 0,
      ) +
      "</select></div>" +
      "<p><small>Команда видит сохранённую запись. Самочувствие остаётся личным и не влияет на карту.</small></p>" +
      button("commit", "Сохранить", id, "primary"),
  );
  const privacy = () => ($("#relation").hidden = categories[+$("#cat").value] === "Самочувствие");
  $("#cat").onchange = privacy;
  privacy();
  $("#relationId").disabled = f.route != null || action === "result";
  $("#editor").dataset.action = action;
}
function commit(id) {
  const action = $("#editor").dataset.action,
    category = categories[+$("#cat").value];
  const i = $("#relation").hidden ? -1 : +$("#relationId").value - 1;
  const text = $("#note").value.trim();
  if (!text) {
    $("#error").textContent = "Добавьте текст записи.";
    return;
  }
  const finish = action === "result" && i >= 0;
  const original = i >= 0 && i < person.career.routes.length;
  const payload = {
    kind: action === "edit" ? "edit" : "fact",
    text,
    ref: id,
    category,
    memory_route: original ? i : -1,
    explore_key: original ? "" : roles[i]?.key || "",
    memory_effect: +$("#effect").value ? "сомнение" : "интерес",
  };
  if (action === "edit") payload.url = person.facts.find((f) => f.id === id)?.url || "";
  if (finish && original && !+$("#effect").value)
    Object.assign(payload, { kind: "step", route: i, skill: 0 });
  save(payload, i >= 0 ? "map" : "about", roles[i], finish);
}
function compare(i) {
  const a = roles[selected],
    b = roles[i];
  modal(
    tag("Сравнить с «" + a.role + "»") +
      "<select aria-label='Вторая профессия' id='second'>" +
      options(
        roles.map((r) => r.role),
        i,
      ) +
      "</select>" +
      [a, b]
        .map(
          (r) =>
            "<hr><h2>" +
            esc(r.role) +
            "</h2><p>" +
            esc(evidence(r)[0]?.text || r.example || r.question) +
            "</p>" +
            tag("Проба") +
            esc(r.trial),
        )
        .join("") +
      "<div class='actions'>" +
      button("role", "Перейти ко второй роли →", i) +
      "</div>",
  );
  $("#second").options[selected].disabled = true;
  $("#second").onchange = (e) => compare(+e.target.value);
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el || busy || !person) return;
  const cmd = el.dataset.action,
    i = +el.dataset.value,
    r = roles[selected];
  switch (cmd) {
    case "select":
      if (view() === "passport") return focusRole(i);
      if (view() === "about") fact = i;
      else if (view() === "tips") tip = i;
      else selected = i;
      return render();
    case "linkRole": {
      const f = person.facts.find(
        (x) => x.text === r.evidence[0].text && x.category !== "Самочувствие",
      );
      if (f) {
        record("edit", f.id, { role: f.route == null ? selected : undefined });
        if (!studio && !$("#relationId").disabled) $("#relationId").value = selected + 1;
      }
      return;
    }
    case "about":
      return go("about");
    case "role":
      dialog.close();
      return focusRole(i);
    case "fact":
      fact = person.facts.findIndex((f) => f.id === i);
      return go("about");
    case "compare":
      return compare((selected + 1) % roles.length);
    case "zoom":
      scale = Math.min(1.15, Math.max(0.7, scale + i * 0.15));
      $("#points").style.setProperty("--scale", scale);
      $("#scale").textContent = Math.round(scale * 100) + "%";
      return;
    case "choose":
      if (chosen() === selected) return record("result", 0);
      localStorage.setItem(key("trial"), r.key);
      tip = person.letters.length;
      status("Проба выбрана на этом устройстве");
      return go("tips");
    case "pause":
      localStorage.removeItem(key("trial"));
      return render();
    case "react":
      return save({ kind: "reaction", text: el.textContent, ref: i }, "tips");
    case "talk":
      if (!sessionStorage.getItem(key("draft")))
        sessionStorage.setItem(
          key("draft"),
          "Помоги разобраться, с чего начать. " +
            (view() === "tips" ? $("#right p").textContent : r.trial),
        );
      return go("chat");
    case "send": {
      const text = $("#draft").value.trim();
      if (text) return save({ kind: "chat", text: studio ? text : r.role + " — " + text }, "chat");
      return $("#draft").focus();
    }
    case "memory":
    case "edit":
    case "new":
      return record(cmd, i);
    case "commit":
      return commit(i);
    case "forget":
      if (i > 0)
        return modal(
          "<h2>Убрать запись?</h2><p>Запись исчезнет из истории. Показатели паспорта и карта профессий пересчитаются без неё.</p>" +
            button("remove", "Убрать", i, "primary removeNote"),
        );
      return modal(
        "<h2>Убрать запись?</h2><p>Запись перестанет влиять на подсказки. Если удалить ответ анкеты, поиск по исходному отчёту отключится. PDF и история чата сохранятся.</p>" +
          button("remove", "Убрать", i, "primary"),
      );
    case "remove":
      return save({ kind: "forget", ref: i }, "about");
  }
});
// Reconcile changes across tabs without interrupting note editing or a comparison.
if (studio) {
  let checking = false;
  const editors = "#mentorForm textarea, #composer #draft";
  window.addEventListener("storage", (e) => {
    if (e.key === "live-light") theme(e.newValue !== "false");
  });
  const canSync = () =>
    $("#accounts")?.hidden &&
    !document.querySelector(".roleTrigger[aria-expanded=true]") &&
    canRefreshEditor(editors) &&
    !document.body.classList.contains("picking") &&
    !dialog.open &&
    !document.hidden;
  async function syncPassport() {
    const current = person;
    if (checking || !current || busy || !canSync()) return;
    checking = true;
    try {
      const response = await apiFetch("/api/sofia/person/" + current.id + "/updates", {
        cache: "no-store",
      });
      if (!response.ok || (await response.json()).revision === current.revision) return;
      const latest = await request(current.id);
      if (
        current === person &&
        !busy &&
        canSync() &&
        latest.career &&
        latest.revision !== current.revision
      ) {
        const restore = latest.version === current.version && captureEditor(editors);
        applyProfile(latest, roles[selected]?.key);
        if (restore) restore();
      }
    } catch {
      /* Keep the already displayed profile offline. */
    } finally {
      checking = false;
    }
  }
  setInterval(syncPassport, 6000);
  window.addEventListener("focus", syncPassport);
  window.addEventListener("hashchange", syncPassport);
  document.addEventListener("visibilitychange", syncPassport);
}
picker.onchange = () =>
  run(async () => {
    await load(picker.value);
    status("");
  });
$("#theme").onclick = () => theme(!document.body.classList.contains("light"));
if (!studio) $("#points").ontransitionend = draw;
window.addEventListener("hashchange", () => {
  dialog.close();
  render();
});
if (!studio) window.addEventListener("resize", draw);
theme(localStorage.getItem("live-light") !== "false");
if (studio) {
  const previous = location.hash.slice(1);
  if (/^\d+$/.test(previous))
    history.replaceState(null, "", "#" + views[Math.floor((Number(previous) - 1) / 2)]);
  const team =
    window.sofiaInitial?.team ?? (await apiFetch("/api/sofia/team").then((r) => r.json()));
  setupAccounts(
    () => ({ people: team.people, id: person?.id }),
    (id) => {
      if (busy) return;
      picker.value = id;
      picker.onchange();
    },
  );
  picker.innerHTML = team.people
    .map((row) => `<option value="${row.id}">${esc(row.name)}</option>`)
    .join("");
  picker.value = new URL(location.href).searchParams.get("id") || "3";
  if (!picker.value) picker.value = "3";
}
picker.onchange();
