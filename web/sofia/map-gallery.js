import { esc as h } from "./deck.js";

const concepts = [
  ["От портрета", "Потоки от силуэта ведут к профессиям. Выберите название."],
  ["Три основания", "Три предпочтения слева формируют оценку выбранной роли."],
  ["Орбиты", "На каждой странице ближайшая орбита соответствует лучшему совпадению."],
  [
    "Отпечатки",
    "У каждой роли три кольца. Длина дуги показывает ваш интерес к каждой из трёх сторон работы.",
  ],
  ["Подъём", "Профессии расположены по убыванию совпадения сверху вниз."],
  ["Партитура", "Высота волн показывает выраженность каждого из трёх предпочтений."],
  ["Компас", "Внутри — ваши шесть шкал. Цветом выделены три, важные для выбранной роли."],
  ["Течения", "У каждой профессии свой поток. Его длина соответствует совпадению."],
  ["Два пути", "Слева — профессии из отчёта, справа — дополнительные направления."],
  ["В фокусе", "Выберите соседнюю профессию или листайте список клавишами ↑ и ↓."],
];
const num = (n) => String(n).padStart(2, "0");
const $ = (s) => document.querySelector(s);
const tau = Math.PI * 2;
const polar = (x, y, rx, ry, t) => [x + rx * Math.cos(t), y + ry * Math.sin(t)];
export function gallery(api, ranking, look) {
  const body = document.body,
    left = $("#left"),
    art = $("#art"),
    p = api.p;
  body.classList.add("gallery");
  body.dataset.look = look;
  art.hidden = look !== 1;
  if (look === 1) art.dispatchEvent(new CustomEvent("resonate", { detail: [1, 3] }));
  const rank = ranking.findIndex((r) => r.index === api.selected),
    current = ranking[rank];
  const [title, hint] = concepts[look - 1];
  const original = ranking.filter((x) => x.page),
    other = ranking.filter((x) => !x.page);
  const pageSize = look === 9 ? 4 : 6;
  const list = look === 9 ? other : ranking;
  const page = Math.floor(Math.max(0, list.indexOf(current)) / pageSize);
  const pages = Math.ceil(list.length / pageSize);
  const rows = list.slice(page * pageSize, (page + 1) * pageSize);
  left.innerHTML = `<div class="map-head"><div><span class="kicker">${num(look)}</span><h1 id="concept">${title}</h1></div><div>
  <select id="careerChoice" aria-label="Все профессии">${ranking.map((x) => `<option value="${x.index}" ${x === current ? "selected" : ""}>${h(x.role)} · ${x.score}%</option>`).join("")}</select>
  <button class="primary" data-do="compare">Сравнить роли ↗</button></div></div>
  <div id="plot"><canvas aria-hidden="true"></canvas></div>
  <div class="map-tail"><span>${hint}</span><div><button id="less" aria-label="Назад по профессиям">←</button>　${look === 10 ? rank + 1 + " / " + ranking.length : page * pageSize + 1 + "–" + (page * pageSize + rows.length) + " из " + list.length}　<button id="more" aria-label="Дальше по профессиям">→</button></div></div>
  <div class="map-switch"><button data-design="${look === 1 ? 10 : look - 1}" aria-label="Предыдущий макет">←</button>${concepts.map(([name], i) => `<button data-design="${i + 1}" title="${h(name)}" aria-current="${look === i + 1}">${num(i + 1)}</button>`).join("")}<button data-design="${(look % 10) + 1}" aria-label="Следующий макет">→</button></div>`;
  const choose = (index) => {
    if (!api.busy()) {
      api.choose(index);
      api.render();
    }
  };
  const change = (n) => {
    if (innerWidth <= 950) window.scrollTo(0, 0);
    const url = new URL(location.href);
    url.searchParams.set("design", n);
    history.replaceState(null, "", url);
    api.render();
  };
  const advance = (step) =>
    choose(
      look === 10
        ? ranking[(rank + step + ranking.length) % ranking.length].index
        : list[((page + step + pages) % pages) * pageSize].index,
    );
  $("#less").onclick = () => advance(-1);
  $("#more").onclick = () => advance(1);
  $("#careerChoice").onchange = (e) => choose(+e.target.value);
  left
    .querySelectorAll("[data-design]")
    .forEach((b) => (b.onclick = () => change(+b.dataset.design)));
  function key(e) {
    if (
      e.target.closest("select,textarea,input,dialog") ||
      $("dialog").open ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey
    )
      return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight")
      change(((look + (e.key === "ArrowLeft" ? 8 : 10)) % 10) + 1);
    else if (look === 10 && ["ArrowUp", "ArrowDown"].includes(e.key)) {
      e.preventDefault();
      advance(e.key === "ArrowUp" ? -1 : 1);
    }
  }
  window.addEventListener("keydown", key);
  const plot = $("#plot"),
    canvas = plot.querySelector("canvas"),
    ctx = canvas.getContext("2d");
  if (look === 1) plot.prepend(art);
  const paths = [],
    labels = [];
  function label(x, y, s, major = false) {
    const el = document.createElement("span");
    el.className = "source" + (major ? " major" : "");
    el.textContent = s;
    place(el, x, y);
  }
  function place(el, x, y) {
    el.style.left = x + "%";
    el.style.top = y + "%";
    plot.append(el);
  }
  function node(row, x, y, size = 25) {
    const el = document.createElement("button");
    el.className = row === current ? "chosen" : "";
    el.style.setProperty("--size", size + "%");
    el.innerHTML = h(row.role) + " <b>" + row.score + "%</b>";
    el.dataset.do = "role:" + row.index;
    el.title = row.factors.map((f) => f.name).join(" · ");
    place(el, x, y);
    labels.push([row, el]);
  }
  function path(row, fn, count = 500, spread = 0.8, weight = 1) {
    paths.push({ row, fn, count, spread, weight });
  }
  function curve(row, a, b, c, d, count, spread, weight) {
    path(
      row,
      (t) => {
        const v = 1 - t;
        return [0, 1].map(
          (k) => v * v * v * a[k] + 3 * v * v * t * b[k] + 3 * v * t * t * c[k] + t * t * t * d[k],
        );
      },
      count,
      spread,
      weight,
    );
  }
  function ring(row, x, y, rx, ry, portion = 1, count = 700, spread = 0.6, weight = 1) {
    path(row, (t) => polar(x, y, rx, ry, -Math.PI / 2 + tau * t * portion), count, spread, weight);
  }
  const pos = (i) => ((i + 0.5) * 100) / rows.length;
  switch (look) {
    case 1:
      rows.forEach((row, i) => {
        const sign = i % 2 ? 1 : -1,
          y = [19, 49, 79][Math.floor(i / 2)],
          x = 50 + sign * 36;
        const sy = 22 + p.axes.indexOf(row.factors[0].name) * 10;
        curve(
          row,
          [50 + sign * 7, sy],
          [50 + sign * 20, sy - 9],
          [x - sign * 14, y + 7],
          [x, y],
          850,
          1.35,
        );
        node(row, x, y, 27);
      });
      label(50, 89, p.name);
      break;
    case 2:
      current.factors.forEach((f, i) => {
        const y = 19 + 31 * i;
        label(13, y, f.name + " · " + f.value);
        curve(true, [20, y], [34, y], [27, 50], [46, 50], f.weight * 37, 1.2);
      });
      ring(true, 46, 50, 4, 6, 1, 550);
      rows.forEach((row, i) => {
        curve(row, [46, 50], [62, 50], [51, pos(i)], [74, pos(i)], 640, 0.65);
        node(row, 84, pos(i), 32);
      });
      break;
    case 3:
      label(50, 50, p.name, true);
      rows.forEach((row, i) => {
        const rx = 17 + i * 4.4,
          ry = 17 + i * 4.85;
        ring(row, 50, 50, rx, ry, 1, 920, 0.45);
        const angle = [Math.PI, 0, -Math.PI / 2, Math.PI / 2, -0.72, 2.53][i];
        const [x, y] = polar(50, 50, rx, ry, angle);
        node(row, x + (i === 0 ? -6 : i === 1 ? 5 : 0), y, 25);
      });
      break;
    case 4:
      rows.forEach((row, i) => {
        const x = 17 + (i % 3) * 33,
          y = 19 + Math.floor(i / 3) * 49;
        row.factors.forEach((f, j) =>
          ring(row, x, y, 6 + 2.6 * j, 9 + 3.4 * j, f.value / 100, 630, 0.55, 1 - j * 0.14),
        );
        node(row, x, y + 21, 31);
      });
      break;
    case 5: {
      const coords = rows.map((_, i) => [68 - i * 11, pos(i)]);
      coords.slice(1).forEach(([x, y], i) => {
        const [xx, yy] = coords[i];
        curve(rows[i], [x, y], [xx + 6, y], [x - 6, yy], [xx, yy], 840, 1.5);
      });
      coords.forEach(([x, y], i) => {
        ring(rows[i], x, y, 2.2, 3, 1, 180);
        node(rows[i], x + 17, y, 29);
      });
      label(15, 7, "Ближе к профилю");
      break;
    }
    case 6:
      rows.forEach((row, i) => {
        const y = pos(i);
        node(row, 15, y, 29);
        row.factors.forEach((f, j) => {
          const x = 41 + j * 23;
          label(x, y + 3, f.name);
          path(
            row,
            (t) => [
              x - 8 + t * 16,
              y - 3 - Math.sin(t * Math.PI) * f.value * 0.04 * (0.5 + 0.5 * Math.sin(t * 150)),
            ],
            420,
            1,
            1 - j * 0.15,
          );
        });
      });
      break;
    case 7: {
      const vertices = p.scores.map((v, i) =>
        polar(50, 48, v * 0.25, v * 0.32, (i * tau) / 6 - Math.PI / 2),
      );
      [1, 2, 3].forEach((j) => ring(false, 50, 48, j * 8.3, j * 10.6, 1, 650, 0.25, 0.6));
      vertices.forEach(([x, y], i) => {
        const next = vertices[(i + 1) % 6],
          lit = current.factors.some((f) => f.name === p.axes[i]);
        curve(lit, [50, 48], [50, 48], [x, y], [x, y], 520, 0.84);
        curve(true, [x, y], [x, y], next, next, 350, 0.42);
        label(...polar(50, 48, 31, 39, (i * tau) / 6 - Math.PI / 2), p.axes[i]);
      });
      node(current, 50, 48, 32);
      break;
    }
    case 8:
      rows.forEach((row, i) => {
        const y = pos(i);
        node(row, 16, y, 31);
        for (let j = 0; j < 3; j++)
          path(
            row,
            (t) => [
              33 + t * 0.65 * row.score,
              y + Math.sin(t * 15 + i + j * 0.85) * Math.sin(Math.PI * t) * (2 + j),
            ],
            560,
            0.78,
            1 - j * 0.16,
          );
      });
      break;
    case 9:
      label(19, 6, "Из отчёта", true);
      label(81, 6, "Из каталога", true);
      [original, rows].forEach((side, j) =>
        side.forEach((row, i) => {
          const y = 15 + ((i + 0.5) * 80) / side.length,
            x = j ? 82 : 18;
          curve(row, [50, 52], [j ? 63 : 37, 52], [50, y], [x, y], 800, 1.4);
          node(row, x, y, 34);
        }),
      );
      label(50, 52, p.name);
      break;
    case 10:
      for (let j = 0; j < 5; j++)
        path(
          true,
          (t) =>
            polar(
              50,
              50,
              26 + 3 * Math.sin(t * 6.28 * 3 + j),
              30 + j * 1.6 + 4 * Math.cos(t * tau * 4 + j),
              t * tau,
            ),
          1050,
          1.4,
          1 - j * 0.13,
        );
      node(current, 50, 50, 39);
      [
        [-2, 17, 12],
        [-1, 82, 12],
        [1, 82, 87],
        [2, 17, 87],
      ].forEach(([k, x, y]) =>
        node(ranking[(rank + k + ranking.length) % ranking.length], x, y, 30),
      );
      break;
  }
  if (look === 7) {
    $("#less").onclick = () => choose(ranking[(rank + ranking.length - 1) % ranking.length].index);
    $("#more").onclick = () => choose(ranking[(rank + 1) % ranking.length].index);
    $(".map-tail div").childNodes[1].textContent =
      "　" + (rank + 1) + " / " + ranking.length + "　";
  }
  return animate(ctx, paths, labels, current, () => {
    if (look === 1) $("main").prepend(art);
    window.removeEventListener("keydown", key);
  });
}
function animate(ctx, paths, labels, current, unlisten) {
  const canvas = ctx.canvas,
    plot = canvas.parentElement,
    reduce = matchMedia("(prefers-reduced-motion:reduce)");
  let frame,
    last = -100,
    hover = null,
    mouseX = -100,
    mouseY = -100;
  for (const [row, el] of labels) {
    el.onpointerenter = () => (hover = row);
    el.onpointerleave = () => (hover = null);
  }
  plot.onpointermove = (e) => {
    const rect = plot.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
  };
  plot.onpointerleave = () => (mouseX = mouseY = -100);
  for (const path of paths) {
    path.samples = Array.from({ length: 257 }, (_, i) => path.fn(i / 256));
    path.dots = Array.from({ length: path.count }, (_, i) => [
      i / path.count,
      0.028 + 0.058 * Math.random(),
      Math.random() * tau,
      (Math.random() + Math.random() - 1) * path.spread,
      Math.random(),
    ]);
  }
  function paint(ms) {
    frame = requestAnimationFrame(paint);
    if (ms - last < (reduce.matches ? 200 : 32)) return;
    last = ms;
    const t = reduce.matches ? 0 : ms * 0.001,
      w = canvas.clientWidth,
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
    for (const path of paths) {
      const lit = path.row === true || path.row === (hover || current);
      ctx.fillStyle = lit ? accent : ink;
      for (const [start, speed, phase, offset, size] of path.dots) {
        const u = (start + t * speed) % 1,
          v = u * 256,
          k = v | 0,
          b = v - k,
          a = path.samples[k],
          c = path.samples[k + 1];
        const envelope = Math.sin(Math.PI * u),
          pulse = Math.sin(u * 13 - t * 1.8 + phase * 0.27);
        let x = (a[0] + (c[0] - a[0]) * b + offset * Math.cos(phase + t * 0.5)) * w * 0.01;
        let y =
          (a[1] + (c[1] - a[1]) * b + offset * 1.75 + envelope * pulse * path.spread * 0.88) *
          h *
          0.01;
        const dx = x - mouseX,
          dy = y - mouseY;
        if (!reduce.matches && Math.abs(dx) < 65 && Math.abs(dy) < 65) {
          const bump = Math.max(0, 1 - (dx * dx + dy * dy) / 4225);
          x += bump * 6 * Math.cos(phase);
          y += bump * 9 * Math.sin(phase);
        }
        const radius = (0.72 + size * 1.08) * (lit ? 1.2 : 0.92);
        ctx.globalAlpha =
          path.weight * (lit ? 0.88 : 0.48) * (0.56 + 0.44 * Math.cos(phase + t * 1.7 + u * 4));
        ctx.fillRect(x, y, radius, radius);
      }
    }
  }
  frame = requestAnimationFrame(paint);
  return () => {
    unlisten();
    cancelAnimationFrame(frame);
    document.body.classList.remove("gallery");
    delete document.body.dataset.look;
  };
}
