import { selection, silhouettes } from "./silhouettes.js";
import { esc as h } from "./deck.js";
export const names = [
  "Контраст",
  "Орбиты",
  "Координаты",
  "Рельеф",
  "Спектр",
  "Три роли",
  "Маршрут",
  "Портфолио",
  "Дневник",
  "Диалог",
];
const pad = (i) => String(i).padStart(2, "0");
const initial = Number(new URL(location.href).searchParams.get("look"));
export let look = Number.isInteger(initial) && initial >= 1 && initial <= 10 ? initial : 1;
let focus = 0,
  owner;
const btn = (label, cmd, value = "", cls = "") =>
  `<button class="${cls}" data-cmd="${cmd}" data-val="${value}">${label}</button>`;
const pick = (label, i, cls = "") =>
  `<button class="pick ${cls}" data-cmd="pick" data-val="${i}" aria-pressed="${i === focus}">${label}</button>`;
const label = (t) => `<div class="micro">${t}</div>`;
const arrow = (t, cmd, value) => btn(t + " <span>↗</span>", cmd, value, "action");
const tabs = (arr) => `<div class="options">${arr.map((t, i) => pick(h(t), i)).join("")}</div>`;
const index = (n, max) =>
  `<div class="pager">${btn("←", "cycle", -1, "round")}<b>${pad(n + 1)} / ${pad(max)}</b>${btn("→", "cycle", 1, "round")}</div>`;
const count = [0, 3, 6, 3, 3, 6, 3, 4, 3, 4, 3];
export function sendSignal(i = focus, n = count[look] || 6) {
  const control = document.querySelector(".portrait-art");
  if (control) control.dataset.signal = [i, n].join(",");
  control?.dispatchEvent(new CustomEvent("resonate", { detail: [i, n] }));
}
export function controls(person) {
  if (!look || (look === 1 && !selection())) return "";
  const comparing = look === 1 && person.gender === "female" && selection() > 0;
  const key = comparing ? "silhouette" : "look";
  const selected = comparing ? selection() : look;
  const titles = comparing ? silhouettes : names;
  return `<div class="lookbar" aria-label="${comparing ? "Выбор силуэта" : "Выбор макета"}">${btn("←", key, selected - 1 || 10, "flip")}<a class="looktitle" href="${comparing ? "./contrast.html" : "./gallery.html"}" title="${comparing ? "Все силуэты" : "Все 10 макетов"}">${pad(selected)} <span>${titles[selected - 1]}</span></a><div class="digits">${titles.map((t, i) => `<button data-cmd="${key}" data-val="${i + 1}" title="${t}" aria-label="${i + 1}. ${t}" aria-pressed="${i + 1 === selected}">${pad(i + 1)}</button>`).join("")}</div>${btn("→", key, (selected % 10) + 1, "flip")}<button class="endlook" data-cmd="${key}" data-val="0" aria-label="Закрыть просмотр">×</button></div>`;
}
export function changeLook(next) {
  look = next;
  focus = 0;
  const url = new URL(location.href);
  if (look) url.searchParams.set("look", look);
  else url.searchParams.delete("look");
  history.replaceState(null, "", url);
}
export function selectFeature(i, p) {
  const n = count[look];
  focus = (i + n) % n;
  const panel = document.querySelector(".scene");
  panel.parentElement.style.setProperty("--choice", focus);
  const from = document.activeElement?.dataset.cmd;
  panel.innerHTML = content(p);
  if (from === "pick")
    panel.querySelector(".pick[aria-pressed=true]")?.focus({ preventScroll: true });
  sendSignal();
}
export function cycleFeature(d, p) {
  selectFeature(focus + d, p);
}
export function stage(p) {
  if (p.id !== owner) {
    focus = 0;
    owner = p.id;
  }
  return `<section class="proposal l${look}"><div class="art-slot"><div class="calibration" aria-hidden="true"></div></div><div class="scene">${content(p)}</div></section>`;
}
export function port() {
  return `<div class="portrait-art" aria-hidden="true"><canvas></canvas></div>`;
}
export function dock(p, part, i) {
  const control = document.querySelector(".portrait-art");
  if (!control) return;
  document.body.dataset.look = String(look);

  const isCover = part === "cover";
  const palette = new URLSearchParams(location.search).get("palette") || "pearl";
  const aurora = isCover && look === 1 && palette !== "mono";
  document.body.dataset.palette = isCover && look === 1 ? palette : "";
  document.body.classList.toggle("aurora", aurora);
  const holder = document.querySelector(isCover ? ".art-slot" : ".identity-field");
  if (control.parentElement !== holder) holder.append(control);
  control.dataset.mode = document.body.dataset.palette === "pearl" ? 3 : isCover ? look : 0;
  control.dataset.inverse =
    document.body.dataset.palette === "pearl"
      ? 3
      : aurora && palette === "aurora"
        ? 2
        : isCover && [1, 2, 3, 4, 5, 7, 8, 10].includes(look)
          ? 1
          : 0;
  document.querySelector(".companion").hidden = isCover;
  if (!isCover) sendSignal(i, 6);
  else if (look) sendSignal();
}
function content(p) {
  const [first, last] = p.name.split(" ").map(h);
  const rs = p.career.routes,
    r = rs[focus % 3],
    skill = rs[Math.floor(focus / 2)];
  const all = rs.flatMap((r) => r.skills);
  const goal = h(p.facts.find((x) => x.category === "Цель")?.text || p.career.drive);
  const facts = [
    ["Моя цель", goal],
    ["Моя мотивация", h(p.career.drive)],
    ["Среда", h(p.career.setting)],
    ["Как я учусь", h(p.career.learning)],
  ];
  const pro = +p.age < 18 ? "Junior" : "Pro";
  const title = h(p.title),
    role = h(r.role),
    person = h(p.name);
  const action = arrow("К пробе", "route-open", focus * 2);
  const report = arrow("Открыть отчёт", "reader", 1);
  const download = `<a class="getpdf" href="/api/sofia/person/${p.id}/pdf" download>↓　PDF · ${p.pages.length} стр.</a>`;
  const byline = label(`SOFIA ${pro}　/　${pad(p.id)}`);
  const rr = (t) => rs.map((v, i) => pick(t(v, i), i)).join("");
  switch (look) {
    case 1:
      return `<div class="edge-info">${label("Карта профессий")}<div class="edge-stats">${btn(rs.length + "<small>из отчёта</small>", "map-view", "report")}${btn((p.atlas || []).length + "<small>для поиска</small>", "map-view", "explore")}</div>${btn(h(p.atlas?.find((c) => c.state === "Есть основание")?.role || "Исследовать направления") + " ↗", "map-view", "explore", "feature-link")}</div><div class="editorial">${byline}<h1>${first}<br><em>${last}</em></h1><p class="job">${h(p.job)}　·　${p.age}</p>${tabs(["Цель", "Мотивация", "Среда"])}<p class="copy">${facts[focus][1]}</p><div class="actions">${report}${download}</div></div>`;
    case 2:
      return `<div class="orbit"><div class="ring"></div><div class="dial" aria-hidden="true">${pad(focus + 1)}<small> / 06</small></div>${all.map((s, i) => pick(`<i></i>${h(s)}`, i, "sat sat" + i)).join("")}</div><div class="orbitinfo">${label("Карта навыков　 /　 " + pad(focus + 1))}<h1>${h(all[focus])}</h1><p class="violet">${h(skill.role)}</p><p class="copy">${h(focus % 2 ? skill.gap : skill.example)}</p>${arrow("Открыть на карте", "route-open", focus)}</div>`;
    case 3:
      return `<div class="locator" aria-hidden="true"><i>+</i><span>${pad(focus + 1)} / 03</span></div><div class="console">${label("Направления")}<h1>Мой выбор</h1><div class="list">${rr((v, i) => `<b>${pad(i + 1)}</b>${h(v.role)}<span>↗</span>`)}</div></div><div class="detailbox">${label("Практическая проба")}<h2>${h(r.artifact)}</h2><p class="copy">${h(r.trial)}</p>${arrow("Записать результат", "project", focus * 2)}</div>`;
    case 4:
      return `<div class="poster-title">${label("Паспорт　/　" + person)}<h1>${role}</h1></div><div class="poster-foot"><div>${label("Навык для развития")}<h2>${h(r.skills[1])}</h2><p>${h(r.gap)}</p></div>${index(focus, 3)}${action}</div>`;
    case 5:
      return `<div class="spectrum">${label(person + "　 /　 Предпочтения")}<h1>${h(p.axes[focus])}</h1><div class="gauge">${p.scores[focus]}<small> / 100</small></div><p>${h(p.pages[6 + focus * 2].tip)}</p>${arrow("Разобрать в отчёте", "reader", 7 + focus * 2)}</div><div class="barsheet">${p.axes.map((a, i) => pick(`<span>${h(a)}</span><i style="--meter:${p.scores[i]}%"></i><strong>${p.scores[i]}</strong>`, i)).join("")}<small>Условная шкала интересов по анкете</small></div>`;
    case 6:
      return `<div class="roles-title">${label("Три возможные роли")}<h1>${role}</h1></div><div class="carousel">${btn("←", "cycle", -1, "round")}<div>${h(r.example)}<br>${btn("Перейти к навыкам ↗", "route-open", focus * 2, "textlink")}</div>${btn("→", "cycle", 1, "round")}</div><div class="role-index">${rr((v, i) => `<b>${pad(i + 1)}</b> ${h(v.role)}`)}</div>`;
    case 7: {
      const steps = [
        ["Выбрать задачу", p.step],
        ["Собрать материал", rs[0].artifact],
        ["Проверить результат", rs[0].criterion],
        ["Обсудить со специалистом", p.career.advice],
      ];
      return `<div class="path-number">${pad(focus + 1)}<small> / 04</small></div><div class="journey"><div>${label(person + "　/　 План на месяц")}<h1>Ближайший шаг</h1></div><div class="step-list">${steps.map(([t], i) => pick(`<b>${pad(i + 1)}</b> ${t}`, i)).join("")}</div><div class="task"><p>${h(steps[focus][1])}</p>${focus === 0 ? arrow("Посмотреть пробу", "route-open", 0) : focus === 3 ? arrow("К советам", "part", "advice") : arrow("Добавить работу", "project", 0)}</div></div>`;
    }
    case 8:
      return `<div class="folio-left">${label("Личное портфолио")}<h1>${first}<br>${last}</h1></div><div class="folio-body">${label("Из опыта　/　" + pad(focus + 1))}<h1>${h(r.skills[0])}</h1><p class="copy">${h(r.example)}</p><div class="folio-case">${label("Идея для кейса")}<h2>${h(r.artifact)}</h2></div><div class="actions">${arrow("Добавить работу", "project", focus * 2)}${index(focus, 3)}</div></div>`;
    case 9:
      return `<div class="notebook">${byline}<h1>${first} <i>${last}</i></h1><div class="bookmarks">${facts.map(([a], i) => pick(a, i)).join("")}</div><blockquote>${facts[focus][1]}</blockquote><div class="actions">${arrow("Дополнить паспорт", "add")}${btn("Все записи ↗", "part", "bio", "textlink")}</div></div>`;
    case 10:
      return `<div class="conversation"><span class="spark">✦</span><h1>${first}, что хотите<br><em>разобрать?</em></h1>${tabs(["Опыт", "Сомнение", "Планы"])}<div class="quote">${h([p.proof, p.barrier, p.step][focus])}</div><div class="askline">${btn(["Как применить этот опыт?", "Как проверить это сомнение?", "Как сделать первый шаг?"][focus] + " <span>↑</span>", "ask-look", focus)}</div><small>${p.subscription.status === "expired" ? "История чата доступна для чтения" : "Вопрос откроется в чате для редактирования"}</small></div>`;
  }
}
