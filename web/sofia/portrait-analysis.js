import { apiFetch } from "./api-fetch.js";
import { esc as h } from "./deck.js";
const num = (n) => String(n + 1).padStart(2, "0");
const interpretations = new Map();
const captions = [
  "Какие задачи вас увлекают",
  "Как вы находите решение",
  "Как вы участвуете в общей работе",
  "Что определяет выбор места",
  "Как вам удобно работать",
  "Что требует больше сил",
  "Как вы выбираете направление",
];

function radar(c) {
  const xy = (j, v) => {
    const angle = (j * 2 * Math.PI) / c.values.length;
    return [145 + v * Math.sin(angle), 103 - v * Math.cos(angle)];
  };
  const ring = (values) => values.map((v, j) => xy(j, v * 0.78).join(",")).join(" ");
  return `<svg class="webPlot" viewBox="38 -4 214 214" aria-hidden="true">
    ${[25, 50, 75, 100].map((v) => '<polygon points="' + ring(c.values.map(() => v)) + '"/>').join("")}
    ${c.labels.map((_, j) => '<path d="M145 103 L' + xy(j, 78).join(" ") + '"/>').join("")}
    <polygon class="area" points="${ring(c.values)}"/>
    ${c.values
      .map((v, j) => {
        const [x, y] = xy(j, v * 0.78),
          [tx, ty] = xy(j, 94);
        return `<g data-pick="${j}"><circle cx="${x}" cy="${y}" r="3.3"/><circle cx="${tx}" cy="${ty}" r="11" fill="transparent"/><text x="${tx}" y="${ty + 4}">${num(j)}</text></g>`;
      })
      .join("")}</svg>`;
}
function matrix(c) {
  const [x, y] = c.point;
  return `<div class="teamPlot" role="img" aria-label="Совместная работа ${x} из 100, инициатива ${y} из 100">
    <span>Больше инициативы</span><div><span>Самостоятельно</span><span>Вместе</span>
    <i style="left:${x}%;bottom:${y}%"></i></div><span>По готовой задаче</span></div>`;
}
function plot(c, i) {
  const simple = i === 3 || i === 5,
    poles = !!c.left;
  const order = c.values.map((_, j) => j);
  if (simple) order.sort((a, b) => c.values[b] - c.values[a]);
  return (
    (simple || poles ? "" : c.point ? matrix(c) : radar(c)) +
    '<div class="measures ' +
    (simple ? "levels" : poles ? "poles" : "legend") +
    '">' +
    order
      .map((j) => {
        const v = c.values[j],
          name = h(c.labels[j]);
        const line = '<i style="--value:' + v + '%"></i>';
        const text = poles
          ? "<span>" + h(c.left[j]) + "</span><span>" + name + "</span>" + line
          : (simple ? "" : "<small>" + num(j) + "</small>") +
            "<span>" +
            name +
            "</span><b>" +
            v +
            "</b>" +
            (simple ? line : "");
        return `<button data-pick="${j}" aria-pressed="false" aria-label="${poles ? h(c.left[j]) + " — " : ""}${name}, ${v} из 100">${text}</button>`;
      })
      .join("") +
    "</div>"
  );
}
function section(c, i) {
  return `<div class="analysis" inert>
    <div class="analysisTitle"><div class="kicker">${num(i)} / 07 · ${h(c.title)}</div>
      <h2>${captions[i]}</h2></div>
    <div class="analysisChart">${plot(c, i)}</div>
    <div class="metricNote"></div>
    <div class="finding"><div class="kicker">Вывод Sofia AI</div><h3>${h(c.headline)}</h3>
      <p>${h(c.insight)}</p></div></div>`;
}

function bindChart(panel, c) {
  const note = panel.querySelector(".metricNote");
  function pick(j) {
    for (const b of panel.querySelectorAll("[data-pick]")) {
      const on = +b.dataset.pick === j;
      if (b.tagName === "BUTTON") b.setAttribute("aria-pressed", on);
      b.classList.toggle("lit", on);
    }
    const label = c.left && c.values[j] < 50 ? c.left[j] : c.labels[j];
    note.textContent = label + " · " + c.detail[j];
  }
  pick(c.values.indexOf(Math.max(...c.values)));
  panel.onclick = (e) => {
    const target = e.target.closest("[data-pick]");
    if (target) pick(+target.dataset.pick);
  };
}

// Share the same grid tracks across chapters so that switching never resizes the canvas.
export function portraitSections(root, p) {
  root.innerHTML = '<div class="portraitSections">' + p.portrait.map(section).join("") + "</div>";
  const panels = [...root.querySelectorAll(".analysis")];
  panels.forEach((panel, i) => bindChart(panel, p.portrait[i]));
  let timer;
  function select(i) {
    clearTimeout(timer);
    panels.forEach((el, n) => {
      el.inert = n !== i;
    });
    const paragraph = panels[i].querySelector(".finding p");
    const key = [p.id, p.version, p.revision, i].join("/");
    const display = (text) => {
      if (text && paragraph.isConnected && paragraph.textContent !== text)
        paragraph.textContent = text;
    };
    // Always show the computed survey conclusion, even if local inference is offline.
    // Only request interpretations when the reader stays on a chapter.
    if (interpretations.has(key)) {
      interpretations.get(key).then(display);
      return;
    }
    timer = setTimeout(() => {
      if (document.hidden || !paragraph.isConnected) return;
      const task = apiFetch(
        "/api/sofia/person/" + p.id + "/portrait/" + i + "?revision=" + p.revision,
        { cache: "no-store" },
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => data?.insight)
        .catch(() => null);
      interpretations.set(key, task);
      if (interpretations.size > 140) interpretations.delete(interpretations.keys().next().value);
      task.then((text) => {
        if (!text) interpretations.delete(key);
        display(text);
      });
    }, 700);
  }
  return { select, dispose: () => clearTimeout(timer) };
}
