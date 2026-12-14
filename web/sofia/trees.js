import { esc } from "./deck.js";
import { fit } from "./role-fit.js";

const $ = (s) => document.querySelector(s);
const names = [
  "Крона",
  "Дельта",
  "Корни",
  "Родословная",
  "Папоротник",
  "Проводники",
  "Бонсай",
  "Три вершины",
  "Сосна",
  "Кристалл",
];
const answers = [
  "Придумывать",
  "Общаться",
  "Анализировать",
  "Мастерить",
  "Организовывать",
  "Работать самостоятельно",
];
const variant = () => Number(new URL(location.href).searchParams.get("tree"));
export const treeNumber = () =>
  Number.isInteger(variant()) && variant() > 0 && variant() <= 10 ? variant() : 0;
let answer = -1,
  personKey,
  previous = "",
  autopick = false;
export function preview(api) {
  const key = api.key("tree");
  if (personKey !== key) {
    personKey = key;
    answer = -1;
    previous = "";
    autopick = false;
  }
  const p = api.p;
  if (!treeNumber() || answer < 0) return p;
  return {
    ...p,
    scores: p.scores.map((v, i) => Math.max(0, Math.min(100, v + (i === answer ? 25 : -12)))),
  };
}

// Assign each leaf once. Every child shares the labelled preference with its sibling.
function branches(rows, selected, p) {
  const axes = p.axes.map((name, i) => ({ name, i, value: p.scores[i] }));
  const groups = [];
  const used = new Set();
  for (let j = 0; j < 3; j++) {
    const options = axes
      .map((axis) => {
        const matches = rows.filter(
          (r) => !used.has(r) && r.factors.some((f) => f.name === axis.name),
        );
        const value = (r) =>
          r.score +
          r.factors.find((f) => f.name === axis.name).weight * 0.4 +
          (r === selected ? 150 : 0);
        matches.sort((a, b) => value(b) - value(a));
        const pair = matches.slice(0, 2);
        const priority =
          (axis.i === answer && j === 0 ? 500 : 0) +
          axis.value * 0.3 +
          pair.reduce((n, r) => n + value(r), 0) -
          (groups.some((g) => g.i === axis.i) ? 90 : 0);
        return { ...axis, pair, priority };
      })
      .filter((x) => x.pair.length);
    const best = options.sort((a, b) => b.priority - a.priority)[0];
    best.pair.forEach((r) => used.add(r));
    groups.push(best);
  }
  return groups;
}

// Layouts use a 100 × 100 artboard. Fork points are shared by trunk and crown.
const layouts = [
  {
    root: [50, 94],
    stem: [
      [50, 94],
      [48, 78],
      [51, 64],
    ],
    forks: [
      [21, 49],
      [50, 30],
      [79, 49],
    ],
    ends: [
      [14, 32],
      [14, 11],
      [36, 9],
      [64, 9],
      [86, 11],
      [86, 32],
    ],
    kind: "wood",
  },
  {
    root: [9, 50],
    stem: [
      [9, 50],
      [20, 50],
      [29, 50],
    ],
    forks: [
      [46, 17],
      [52, 50],
      [46, 83],
    ],
    ends: [
      [83, 8],
      [83, 25],
      [83, 42],
      [83, 58],
      [83, 75],
      [83, 92],
    ],
    kind: "river",
  },
  {
    root: [50, 6],
    stem: [
      [50, 6],
      [51, 16],
      [50, 24],
    ],
    forks: [
      [19, 39],
      [50, 47],
      [81, 39],
    ],
    ends: [
      [15, 63],
      [15, 87],
      [50, 70],
      [50, 92],
      [85, 63],
      [85, 87],
    ],
    kind: "root",
  },
  {
    root: [50, 49],
    stem: [
      [50, 49],
      [50, 55],
    ],
    forks: [
      [20, 50],
      [50, 73],
      [80, 50],
    ],
    ends: [
      [15, 16],
      [15, 84],
      [37, 91],
      [63, 91],
      [85, 84],
      [85, 16],
    ],
    kind: "arch",
  },
  {
    root: [49, 94],
    stem: [
      [49, 94],
      [55, 72],
      [46, 46],
      [51, 23],
    ],
    forks: [
      [33, 72],
      [67, 46],
      [34, 23],
    ],
    ends: [
      [14, 64],
      [14, 87],
      [86, 32],
      [86, 57],
      [14, 9],
      [14, 34],
    ],
    kind: "fern",
    from: [1, 2, 3],
  },
  {
    root: [9, 51],
    stem: [
      [9, 51],
      [25, 51],
    ],
    forks: [
      [44, 17],
      [44, 51],
      [44, 84],
    ],
    ends: [
      [83, 8],
      [83, 25],
      [83, 42],
      [83, 59],
      [83, 76],
      [83, 92],
    ],
    kind: "wire",
  },
  {
    root: [19, 92],
    stem: [
      [19, 92],
      [37, 81],
      [26, 64],
      [44, 47],
      [39, 27],
    ],
    forks: [
      [58, 79],
      [62, 49],
      [55, 19],
    ],
    ends: [
      [85, 70],
      [85, 91],
      [85, 39],
      [85, 59],
      [85, 8],
      [85, 26],
    ],
    kind: "bonsai",
    from: [1, 3, 4],
  },
  {
    root: [50, 91],
    stem: [
      [50, 91],
      [50, 79],
    ],
    forks: [
      [16, 55],
      [50, 43],
      [84, 55],
    ],
    ends: [
      [15, 12],
      [15, 32],
      [50, 8],
      [50, 27],
      [85, 12],
      [85, 32],
    ],
    kind: "peak",
  },
  {
    root: [50, 94],
    stem: [
      [50, 94],
      [50, 70],
      [50, 43],
      [50, 18],
    ],
    forks: [
      [50, 70],
      [50, 43],
      [50, 18],
    ],
    ends: [
      [15, 82],
      [85, 82],
      [19, 53],
      [81, 53],
      [23, 26],
      [77, 26],
    ],
    kind: "pine",
    from: [1, 2, 3],
  },
  {
    root: [50, 51],
    stem: [
      [50, 51],
      [50, 51],
    ],
    forks: [
      [50, 23],
      [30, 64],
      [70, 64],
    ],
    ends: [
      [31, 7],
      [69, 7],
      [14, 43],
      [15, 88],
      [86, 43],
      [85, 88],
    ],
    kind: "gem",
  },
];
const two = (i) => String(i).padStart(2, "0");
export function showTrees(api, rows, model) {
  const look = treeNumber(),
    layout = layouts[look - 1],
    body = document.body;
  const selected = autopick ? null : rows.find((r) => r.index === api.selected);
  const groups = branches(rows, selected, model);
  const active = selected || groups[0].pair[0];
  autopick = false;
  api.choose(active.index);
  const key = [api.p.id, look, answer, api.p.revision].join("|");
  const grow = previous !== key;
  previous = key;
  body.classList.add("gallery", "forest");
  body.dataset.tree = look;
  const update = (n) => {
    const url = new URL(location.href);
    url.searchParams.set("tree", n);
    history.replaceState(null, "", url);
    api.render();
  };
  const answersHTML = answers
    .map((x, i) => `<option value="${i}" ${answer === i ? "selected" : ""}>${x}</option>`)
    .join("");
  $("#left").innerHTML =
    `<div class="map-head"><div><span class="kicker">${two(look)}</span><h1 id="concept">${names[look - 1]}</h1></div><div>
    <select id="allJobs" aria-label="Все профессии">${rows.map((r) => `<option value="${r.index}" ${r === active ? "selected" : ""}>${esc(r.role)} · ${r.score}%</option>`).join("")}</select>
    <button data-do="compare" class="primary">Сравнить роли ↗</button></div></div>
    <div class="testAnswer"><label>Что вам интереснее? <select id="scenario"><option value="-1">Мои ответы</option>${answersHTML}</select></label>
    <button id="replay">↻ Вырастить заново</button></div>
    <div id="plot"><canvas aria-hidden="true"></canvas></div>
    <div class="treeLegend">${answer < 0 ? "Из паспорта · Выберите интерес на развилке или профессию на конце ветки." : "Пример ответа · Паспорт не меняется."} ${answer < 0 ? "" : '<button class="link" id="restore">Вернуть мои ответы</button>'}</div>
    <div class="map-switch">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => `<button data-tree-to="${n === 0 ? ((look + 8) % 10) + 1 : n === 11 ? (look % 10) + 1 : n}" title="${names[n - 1] || (n ? "Следующий" : "Предыдущий")}" aria-current="${n === look}">${n === 0 ? "←" : n === 11 ? "→" : two(n)}</button>`).join("")}</div>`;
  const selectAnswer = (i) => {
    answer = i;
    autopick = true;
    api.render();
  };
  $("#scenario").onchange = (e) => selectAnswer(+e.target.value);
  if ($("#restore")) $("#restore").onclick = () => selectAnswer(-1);
  $("#replay").onclick = () => {
    previous = "";
    api.render();
  };
  $("#allJobs").onchange = (e) => {
    api.choose(+e.target.value);
    api.render();
  };
  document
    .querySelectorAll("[data-tree-to]")
    .forEach((b) => (b.onclick = () => update(+b.dataset.treeTo)));
  function arrows(e) {
    if (
      e.target.closest("select,input,textarea,dialog") ||
      $("dialog").open ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey
    )
      return;
    if (["ArrowLeft", "ArrowRight"].includes(e.key))
      update(((look + (e.key === "ArrowLeft" ? 8 : 10)) % 10) + 1);
  }
  window.addEventListener("keydown", arrows);
  const plot = $("#plot"),
    edges = [],
    links = [];
  function anchor(point, cls, text, delay) {
    const el = document.createElement(cls === "origin" ? "span" : "button");
    el.className = cls;
    el.style.cssText = `left:${point[0]}%;top:${point[1]}%;--delay:${grow ? delay : 0}ms`;
    el.innerHTML = text;
    plot.append(el);
    return el;
  }
  anchor(layout.root, "origin", esc(api.p.name.split(" ")[0]), 0);
  const { stem, kind } = layout;
  function edge(a, b, rows, depth, seed) {
    if (a[0] === b[0] && a[1] === b[1]) return;
    edges.push({ a, b, rows, depth, seed });
  }
  for (let i = 1; i < stem.length; i++) {
    edge(
      stem[i - 1],
      stem[i],
      groups.flatMap((g, k) => ((layout.from?.[k] ?? stem.length - 1) >= i ? g.pair : [])),
      0,
      i,
    );
  }
  groups.forEach((g, i) => {
    const f = layout.forks[i],
      src = stem[layout.from?.[i] ?? stem.length - 1];
    edge(src, f, g.pair, 1, i);
    const tag = anchor(f, "fork" + (g.pair.includes(active) ? " lit" : ""), esc(g.name), 320);
    tag.onclick = () => selectAnswer(g.i);
    tag.title = "Посмотреть пример ответа · " + answers[g.i];
    g.pair.forEach((r, j) => {
      const dest = layout.ends[2 * i + j];
      edge(f, dest, [r], 2, 2 * i + j);
      const el = anchor(
        dest,
        "job" + (r === active ? " chosen" : ""),
        esc(r.role) + " <b>" + r.score + "%</b>",
        640,
      );
      el.dataset.do = "role:" + r.index;
      links.push([el, r]);
    });
  });
  if (grow) plot.classList.add("growing");
  const stop = drawTree(plot, edges, kind, links, active, grow);
  return {
    active,
    preview: answer >= 0,
    cleanup() {
      stop();
      window.removeEventListener("keydown", arrows);
      body.classList.remove("gallery", "forest");
      delete body.dataset.tree;
    },
  };
}

function drawTree(plot, edges, kind, links, active, grow) {
  const canvas = plot.querySelector("canvas"),
    ctx = canvas.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion:reduce)");
  const start = performance.now();
  let frame,
    hover,
    last = -100,
    px = -100,
    py = -100;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
  const tau = Math.PI * 2;
  for (const [el, row] of links) {
    el.onpointerenter = () => (hover = row);
    el.onpointerleave = () => (hover = null);
  }
  plot.onpointermove = (e) => {
    const r = plot.getBoundingClientRect();
    px = e.clientX - r.left;
    py = e.clientY - r.top;
  };
  plot.onpointerleave = () => (px = py = -100);
  const stems = edges.filter((e) => !e.depth).length;
  const woody = ["wood", "root", "bonsai", "fern", "pine"].includes(kind);
  for (const e of edges) {
    const { a, b, depth, seed } = e,
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      len = Math.hypot(dx, dy);
    const sign = seed % 2 ? 1 : -1;
    const density = kind === "wire" ? 0.32 : kind === "gem" ? 0.56 : 1;
    e.width = [1.85, 1.16, 0.66][depth] * density;
    e.from = depth === 0 ? ((seed - 1) * 0.38) / stems : depth === 1 ? 0.38 : 0.69;
    e.duration = depth === 0 ? 0.38 / stems : 0.31;
    e.samples = Array.from({ length: 201 }, (_, k) => {
      const u = k / 200,
        arc = Math.sin(Math.PI * u);
      let x = a[0] + dx * u,
        y = a[1] + dy * u;
      if (kind === "wire") {
        x = a[0] + dx * (clamp(u * 2) * 0.48 + clamp((u - 0.62) / 0.38) * 0.52);
        y = a[1] + dy * clamp((u - 0.5) / 0.12);
      } else if (kind === "gem") {
        x = a[0] + dx * (0.65 * clamp(u * 2) + 0.35 * clamp(2 * u - 1));
      } else if (kind === "river") {
        y = a[1] + dy * smooth(u) + arc * Math.sin(u * tau + seed) * 1.2;
      } else if (kind === "arch") {
        y = a[1] + dy * smooth(u) - arc * (depth === 1 ? 14 : 3);
        x += arc * sign * (depth === 2 ? 4 : 0);
      } else if (kind === "peak") {
        y += arc * (depth === 1 ? 6 : -1);
        x += arc * sign * (depth === 2 ? 7 : 1);
      } else {
        const bend = kind === "root" ? 6 : kind === "bonsai" ? 4 : kind === "fern" ? 3 : 2.5;
        const sway = arc * (bend * sign + 0.9 * Math.sin(10 * u + seed));
        x += (sway * dy) / len;
        y -= (sway * dx) / len;
        if (kind === "wood") y += arc * dx * 0.13 * Math.sign(dx);
        if (kind === "pine") y += arc * 3;
      }
      return [x, y];
    });
    const count = Math.round((18 + len) * [27, 20, 12][depth]);
    e.dots = Array.from({ length: count }, (_, i) => [
      i / count,
      Math.random() * tau,
      Math.random() - 0.5,
      Math.random(),
    ]);
  }
  function tick(ms) {
    frame = requestAnimationFrame(tick);
    if (ms - last < (reduce.matches ? 220 : 32)) return;
    last = ms;
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      d = Math.min(2, devicePixelRatio);
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
    }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const css = getComputedStyle(document.body),
      ink = css.getPropertyValue("--text"),
      accent = css.getPropertyValue("--accent");
    const time = reduce.matches ? 0 : (ms - start) / 1000;
    for (const e of edges) {
      const lit = e.rows.includes(hover || active),
        progress = reduce.matches || !grow ? 1 : clamp((time - e.from) / e.duration);
      if (progress <= 0) continue;
      const points = e.samples.map(([x, y], i) => [
        (w * x) / 100,
        (h * y) / 100 +
          (woody || kind === "river"
            ? Math.sin(i * 0.01571) * Math.sin(time * 1.5 + e.seed + i * 0.033) * 2
            : 0),
      ]);
      const at = (u) => points[Math.min(200, Math.round(200 * u))];
      ctx.fillStyle = ctx.strokeStyle = lit ? accent : ink;
      ctx.globalAlpha = lit ? 0.48 : 0.21;
      ctx.lineWidth = kind === "wire" ? 1.8 : kind === "gem" ? 1.25 : 0.75;
      ctx.beginPath();
      for (let i = 0; i <= progress * 200; i++) ctx.lineTo(...points[i]);
      ctx.stroke();
      if (woody) {
        for (let j = 1; j <= 7; j++) {
          const u = j * 0.107;
          if (u > progress) break;
          const [x, y] = at(u),
            [tx, ty] = at(u + 0.05),
            s = j % 2 ? 1 : -1;
          const size = (1 - u * 0.6) * Math.min(w, h) * 0.043;
          const angle = Math.atan2(ty - y, tx - x) + s * (kind === "pine" ? 1.15 : 0.62);
          const dx = size * Math.cos(angle),
            dy = size * Math.sin(angle);
          ctx.globalAlpha = lit ? 0.42 : 0.22;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(
            x + dx * 0.65 - dy * 0.22,
            y + dy * 0.65 + dx * 0.22,
            x + dx,
            y + dy,
          );
          ctx.stroke();
          if (kind === "fern" || kind === "bonsai") {
            ctx.beginPath();
            ctx.ellipse(x + dx * 0.9, y + dy * 0.9, size * 0.5, size * 0.13, angle, 0, tau);
            ctx.fill();
          }
        }
      }
      for (const [t, phase, bias, size] of e.dots) {
        const u = (t + time * (0.045 + 0.045 * size)) % 1;
        if (u > progress) continue;
        const f = u * 200,
          k = f | 0,
          a = points[k],
          b = points[k + 1];
        const wave = Math.sin(time * 1.25 + u * 9 + phase);
        const scatter = e.width * Math.min(w, h) * 0.017 * (1 - 0.52 * u) * (size > 0.88 ? 2.4 : 1);
        let x = a[0] + (b[0] - a[0]) * (f - k) + scatter * Math.cos(phase) * bias;
        let y = a[1] + (b[1] - a[1]) * (f - k) + scatter * (wave * 0.33 + bias);
        if (!reduce.matches) {
          const weight = clamp(1 - ((x - px) ** 2 + (y - py) ** 2) / 3500);
          x += 6 * weight * Math.cos(phase);
          y += 6 * weight * wave;
        }
        ctx.globalAlpha = (lit ? 0.81 : 0.44) * (0.67 + 0.32 * wave);
        const radius = 0.65 + size * (lit ? 1.25 : 0.86);
        ctx.fillRect(x, y, radius, radius);
      }
    }
  }
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
