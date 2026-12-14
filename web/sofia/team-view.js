import { esc as h } from "./deck.js";
import { switcher } from "./switcher.js?v=1";
import { fit } from "./role-fit.js?v=2";
const date = (t) => new Date(t).toLocaleDateString("ru", { day: "numeric", month: "short" });
const num = (n) => String(n).padStart(2, "0");
const icon = {
  home: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  team: "M15 21v-2a6 6 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4a4 4 0 0 1 0 7M17 14q4 1 4 7",
  studio: "M3 4h18v13H9l-6 4zM7 9h10M7 13h6",
  pulse: "M1 12h6l3-8 4 16 3-8h6",
  inspector: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6M7 10l2 2 4-4",
  copilot: "M12 2q1 9 10 10-9 1-10 10-1-9-10-10 9-1 10-10z",
  lab: "M8 3h8M10 3v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8",
  dataset: "M3 6a9 3 0 1 1 18 0 9 3 0 1 1-18 0m0 0v12a9 3 0 0 0 18 0V6M3 12a9 3 0 0 0 18 0",
  analytics: "M4 20v-7M11 20V4M18 20V9",
};
export const needsHelp = (x) => x.level < 3 && (x.support || x.pending > 0 || x.level >= 1);
export function shell(tab, sections, rows, p, content) {
  const counts = {
    studio: rows.filter((x) => x.pending).length,
    pulse: rows.filter(needsHelp).length,
  };
  const area = (title, keys) =>
    `<div class="railGroup"><small>${title}</small>${keys.map((k) => `<a href="#${k === "team" ? "people" : k}/${p.id}" ${tab === k || (tab === "people" && k === "team") ? 'aria-current="page"' : ""}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" aria-hidden="true"><path d="${icon[k]}"/></svg>${sections[k]}${counts[k] ? `<b>${counts[k]}</b>` : ""}</a>`).join("")}</div>`;
  return `<aside class="rail"><a class="studioBrand" href="#home/${p.id}"><img src="/sofia/mark.svg" alt="">Sofia Pasport</a>
  <nav aria-label="Команда">${area("Рабочая область", ["home", "team", "pulse", "studio"])}${area("Инструменты", ["inspector", "copilot", "lab", "dataset", "analytics"])}</nav>
  <div class="railBottom"><span id="localModel" role="status">Qwen · Проверка…</span><small>Локально · 20 демопрофилей</small></div></aside>
  <section class="workspace"><header><button id="showRail" aria-label="Навигация" aria-expanded="false"><svg viewBox="0 0 24 24" width="21" height="21" stroke="currentColor"><path d="M3 6h18M3 12h18M3 18h18"/></svg></button><span class="crumb">Команда <i>/</i> ${sections[tab]}</span>
  <a class="goMember" href="./motion.html?id=${p.id}#passport">Кабинет участника ↗</a><button class="theme-toggle" data-cmd="theme" aria-label="Сменить тему">◐</button>${switcher(p, true)}</header>
  <div class="desk">${content}</div></section>`;
}
export function energy(row) {
  const items = row.checkins || [],
    recent = items.at(-1);
  if (!recent) return '<span class="hint">Без оценки</span>';
  return `<span class="energyMark ${row.support ? "low" : ""}">${recent.value}/5 <span class="ticks">${items
    .slice(-7)
    .map((x) => `<i title="${date(x.at)} · ${x.value}/5" style="height:${x.value * 20}%"></i>`)
    .join("")}</span></span>`;
}
export function statusLine(row) {
  if (row.level === 3) return row.status === "expired" ? "Подписка истекла" : "Без продления";
  if (row.pending) return "Ждёт ответа";
  if (row.support) return "Мало сил";
  if (row.contact && !row.returned) return "Ждём отклика";
  if (row.idle >= 7) return "Пауза от недели";
  if (row.idle >= 4) return "Пауза в занятиях";
  if (row.days <= 3) return "Скоро продление";
  return "В ритме";
}
export function pulseCard(x) {
  const last = x.checkins?.at(-1);
  return `<div class="signal"><div class="row"><small>Самочувствие</small>${energy(x)}</div>
  ${
    last
      ? `<p class="hint">Отметка участника · ${date(last.at)}</p>
    ${
      x.checkins.length > 1
        ? `<details class="energyHistory"><summary>Динамика самочувствия</summary>${x.checkins
            .slice()
            .reverse()
            .map(
              (m) =>
                `<div class="row"><span>${new Date(m.at).toLocaleString("ru", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span><b>${m.value}/5</b></div>`,
            )
            .join("")}</details>`
        : ""
    }`
      : ""
  }
  <h3>${statusLine(x)}</h3>
  <p>${x.pending && x.level < 3 ? "В чате есть вопрос участника. Ответьте на него в Studio. " : ""}${x.pending && !x.support && x.level < 3 ? "" : h(x.action)}</p>
  ${x.level < 3 ? `<a class="primary" href="#studio/${x.id}${x.support && !x.pending ? "/support" : x.idle >= 7 ? "/return" : ""}">${x.pending ? "Ответить в Studio" : "Написать в Studio"} ↗</a>` : ""}</div>`;
}
const bar = (n) => `<div class="track"><i style="width:${n}%"></i></div>`;
function progress(p) {
  const roles = [...p.career.routes.map((r, j) => ({ ...r, key: "r" + j })), ...p.atlas];
  const facts = (key) =>
    p.facts.filter((f) => (f.explore_key || "r" + (f.route ?? f.career_index)) === key);
  const survey = { ...p, scores: p.surveyScores || p.scores };
  const ranking = roles
    .map((r) => ({ ...r, score: fit(p, r, facts(r.key)).score, base: fit(survey, r, []).score }))
    .sort((a, b) => b.score - a.score);
  return `<article><div class="row"><h2>Карта профессий</h2><a href="./motion.html?id=${p.id}#map">Открыть ↗</a></div>
    <p class="hint">Совпадение по анкете и после новых записей</p>
    ${ranking
      .map((r) => {
        const v = p.progress.find((x) => x.key === r.key),
          plan = p.practice[r.key];
        return `<details><summary><span>${h(r.role)}</span><b>${r.base === r.score ? "" : `<small>${r.base}% → </small>`}${r.score}%</b></summary>
      <small>Активность профессии · ${v?.reading ? v.reading.percent + "%" : v ? "Нет оценки" : "Нет записей"}</small>
      ${bar(v?.reading?.percent || 0)}<p>${h(plan.provider)} · план ${plan.cycle}</p>
      ${plan.steps.map((s, j) => `<p><b>${s.result ? "✓" : num(j + 1)}　${h(s.title)}</b><br>${h(p.facts.find((f) => f.id === s.result)?.text || s.task)}</p>`).join("")}</details>`;
      })
      .join("")}</article>`;
}
export function member(p, row, art, workLink) {
  const data = p.facts.filter((f) => f.id > 0);
  const changes = new Map();
  for (const f of [...data].reverse()) {
    for (const impact of f.impacts || []) {
      const before = changes.get(impact.label)?.before ?? impact.before;
      if (before === impact.after) changes.delete(impact.label);
      else changes.set(impact.label, { before, after: impact.after });
    }
  }
  const metrics = [
    ["Записи", data.length, "history"],
    ["Изменённые шкалы", changes.size, "shifts"],
    ["Результаты", row.outcomes, "practice"],
  ];
  const top = p.facts.find((f) => f.category === "Цель");
  return `<div class="memberTop"><div><small>Паспорт ${num(p.id)} · ${p.age} ${p.age % 100 >= 11 && p.age % 100 <= 14 ? "лет" : p.age % 10 === 1 ? "год" : [2, 3, 4].includes(p.age % 10) ? "года" : "лет"}</small><h1>${h(p.name)}</h1>
    <p>${h(top?.text || p.title)}</p><div class="flex"><a class="primary" href="#studio/${p.id}">В Studio ↗</a>
    ${p.pages.length ? `<button data-cmd="reader" class="ghost">Отчёт · ${p.pages.length} стр.</button>` : ""}<a href="#pulse/${p.id}">Pulse ↗</a></div></div>
    ${art}</div>
    <div class="metrics">${metrics.map(([t, v, section]) => `<button class="metric" data-scroll="${section}"><small>${t} ↗</small><div class="stat">${v}</div></button>`).join("")}
      <a class="metric" href="#studio/${p.id}"><small>Заметки ментора ↗</small><div class="stat">${row.observations}</div></a>
    </div>
    <div class="layout"><div class="stack">
    ${
      p.career
        ? `<article class="teamPortrait"><select id="chapter" aria-label="Раздел паспорта">
    ${p.portrait.map((c, i) => `<option value="${i}">${num(i + 1)}　${h(c.title)}</option>`).join("")}</select><div id="chapters"></div></article>`
        : ""
    }
    <article id="shifts"><h2>Что изменилось</h2>
    ${
      [...changes]
        .map(
          ([
            name,
            x,
          ]) => `<div class="row"><span>${h(name)}</span><b>${x.before} → ${x.after}</b></div>
    <div class="track delta"><i style="width:${Math.max(x.after, x.before)}%"></i><i style="left:${Math.min(x.before, x.after)}%;width:${Math.abs(x.after - x.before)}%;background:var(--${x.after > x.before ? "accent" : "alert"})"></i></div>`,
        )
        .join("") || "<p>Оценки совпадают с исходной анкетой.</p>"
    }</article>
    <article id="history"><div class="row"><h2>История паспорта</h2><a href="./motion.html?id=${p.id}#about">Обо мне ↗</a></div>
    ${
      [
        ...data,
        ...p.assessments.map((f) => ({ ...f, category: "Анкета", text: f.changes.join(" · ") })),
      ]
        .sort((a, b) => b.at.localeCompare(a.at))
        .map(
          (f) =>
            `<div class="entry"><small>${date(f.at)} · ${h(f.source || f.category)}${f.role ? " · " + h(f.role) : ""}</small><p>${h(f.text)}</p>${workLink(f)}<b>${(f.impacts || []).map((i) => h(i.label) + " " + i.before + " → " + i.after).join(" · ")}</b></div>`,
        )
        .join("") || "<p>Пока нет новых записей.</p>"
    }
    <details><summary>Из анкеты</summary>${p.facts
      .filter((f) => f.id < 0)
      .map((f) => `<p><b>${h(f.category)}</b><br>${h(f.text)}</p>`)
      .join("")}</details>
    </article></div><div class="stack"><article>${pulseCard(row)}</article>
    <article id="practice"><div class="row"><h2>Практика</h2><a href="./motion.html?id=${p.id}#tips">Советы ↗</a></div>
    ${
      p.progress
        .map(
          (
            v,
          ) => `<div class="entry"><small>${date(v.at)} · шаги ${v.steps} / 3</small><h3>${h(v.role)}</h3>
    <div class="row">${h(v.reading?.stage || "Есть записи")}<b>${v.reading ? v.reading.percent + "%" : ""}</b></div>${bar(v.reading?.percent || 0)}</div>`,
        )
        .join("") || "<p>Нет записей о профессиях.</p>"
    }</article>
    ${p.career ? progress(p) : ""}</div></div>`;
}
