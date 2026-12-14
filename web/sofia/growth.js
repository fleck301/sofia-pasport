import { esc } from "./deck.js";
const names = [
  "Поток",
  "Крона",
  "Два крыла",
  "Каскад",
  "Спираль роста",
  "Схема",
  "Истоки",
  "Веер",
  "Ступени",
  "Магистраль",
];
const responses = [
  "Люблю придумывать идеи",
  "Нравится общаться с людьми",
  "Ищу закономерности в данных",
  "Люблю собирать руками",
  "Умею организовать работу",
  "Предпочитаю работать самостоятельно",
];
const num = (i) => String(i).padStart(2, "0");
export function growthNumber() {
  const n = Number(new URL(location.href).searchParams.get("grow"));
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : 0;
}
const sessions = new Map();
function session(api) {
  const key = api.key("growth");
  if (!sessions.has(key))
    sessions.set(key, { answers: [], expanded: new Set(), extras: new Set(), known: new Set() });
  return sessions.get(key);
}
function build(api, ranking, s) {
  const root = { id: "root", text: api.p.name.split(" ")[0], kids: [] };
  const branch = (id, text, rows, axis) => {
    if (!rows.length) return;
    const group = { id, text, axis, kids: [], more: rows.length > 2 };
    root.kids.push(group);
    for (const r of rows.slice(0, axis == null || s.expanded.has(id) ? rows.length : 2)) {
      const leaf = { id: id + "-" + r.index, text: r.role, role: r, kids: [] };
      group.kids.push(leaf);
      for (const f of r.facts)
        leaf.kids.push({ id: leaf.id + "-" + f.id, text: f.text, kids: [], fact: true });
    }
  };
  const base = ranking.filter((r) => r.page || r.facts.length || s.extras.has(r.index));
  if (!base.length) base.push(...ranking.slice(0, 3));
  for (const [i, name] of api.p.axes.entries())
    branch(
      "p" + i,
      name,
      base.filter((r) => r.factors[0].name === name),
    );
  for (const i of s.answers) {
    const rows = ranking.filter((r) => r.factors.some((f) => f.name === api.p.axes[i]));
    const relevance = (r) => r.factors.find((f) => f.name === api.p.axes[i]).weight;
    rows.sort(
      (a, b) => Number(base.includes(a)) - Number(base.includes(b)) || relevance(b) - relevance(a),
    );
    branch("a" + i, responses[i], rows, i);
  }
  return root;
}

// Each subtree occupies as many lanes as it has terminal nodes.
function arrange(root, n) {
  const nodes = [],
    vertical = [2, 4, 7].includes(n),
    split = [3, 7].includes(n);
  const count = (t) => (t.size = t.kids.reduce((v, c) => v + count(c), 0) || 1);
  count(root);
  function place(t, parent, d, start, side) {
    const slot = start + (t.size - 1) / 2;
    let x = d * 274 * side,
      y = slot * 111;
    if (vertical) {
      x = slot * 236;
      y = d * 154 * (n === 2 ? -1 : side);
    }
    if (n === 5) {
      x = side * d * 263 + Math.sin(slot * 0.9) * 50;
      y = slot * 132 + (d === 1 ? 26 : 0);
    }
    if (n === 8) {
      y = slot * (d === 1 ? 92 : 138);
      x = d * 282 - Math.min(55, Math.abs(slot) * 19);
    }
    if (n === 9) {
      x = d * 256 + slot * 58;
      y = slot * 110 + d * 63;
    }
    if (n === 10) {
      x = d === 0 ? -330 : d === 1 ? 0 : 310 * (d - 1);
      y = slot * 113;
    }
    Object.assign(t, { parent, d, x, y });
    nodes.push(t);
    if (!parent && split) return;
    for (const child of t.kids) {
      place(child, t, d + 1, start, side);
      start += child.size;
    }
  }
  place(root, null, 0, (1 - root.size) / 2, 1);
  if (split)
    for (const sign of [1, -1]) {
      const group = root.kids.filter((_, i) => i % 2 === (sign === 1 ? 0 : 1));
      let start = (1 - group.reduce((a, b) => a + b.size, 0)) / 2;
      for (const t of group) {
        place(t, root, 1, start, sign);
        start += t.size;
      }
    }
  return nodes;
}
function line(t, n) {
  let { x: a, y: b } = t.parent,
    { x, y } = t;
  if ([1, 6, 10].includes(n)) {
    a += t.d === 1 ? 65 : t.d === 2 ? 91 : 101;
    x -= t.d === 1 ? 91 : 101;
  }
  const m = (x + a) / 2,
    k = (y + b) / 2;
  const head = "M" + a + " " + b + " ";
  switch (n) {
    case 2:
      return head + "C" + a + " " + k + " " + x + " " + k + " " + x + " " + y;
    case 4:
      return head + "V" + k + " H" + x + " V" + y;
    case 6:
      return head + "H" + m + " V" + y + " H" + x;
    case 7:
      return head + "Q" + x + " " + b + " " + x + " " + y;
    case 8:
      return head + "Q" + m + " " + y + " " + x + " " + y;
    case 9:
      return head + "h80 L" + (x - 80) + " " + y + " H" + x;
    case 10:
      return head + "H" + (a + 34) + " V" + y + " H" + x;
    case 5:
      return (
        head +
        "C" +
        (a + 132) +
        " " +
        (b - 106) +
        " " +
        (x - 119) +
        " " +
        (y + 91) +
        " " +
        x +
        " " +
        y
      );
    default:
      return (
        head +
        "C" +
        (a + (x - a) * 0.55) +
        " " +
        b +
        " " +
        (x - (x - a) * 0.55) +
        " " +
        y +
        " " +
        x +
        " " +
        y
      );
  }
}
export function grow(api, rows) {
  const s = session(api),
    n = growthNumber(),
    body = document.body,
    box = document.querySelector("#surface");
  const right = document.querySelector("#right"),
    left = document.querySelector("#left");
  body.classList.add("growing");
  const controller = new AbortController();
  const on = (el, type, fn) =>
    el.addEventListener(type, fn, { signal: controller.signal, passive: false });
  let root = build(api, rows, s);
  if (!root.kids.some((g) => g.kids.some((t) => t.role.index === api.selected))) {
    s.extras.add(api.selected);
    root = build(api, rows, s);
  }

  const nodes = arrange(root, n);
  const path = new Set();
  const matches = nodes.filter((t) => t.role?.index === api.selected);
  const chosen = matches.find((t) => t.id === s.leaf) || matches.at(-1);
  for (let t = chosen; t; t = t.parent) path.add(t);
  const fresh = (t) => !s.known.has(t.id);
  const options = responses
    .map((r, i) =>
      rows.some((row) => row.factors.some((f) => f.name === api.p.axes[i]))
        ? '<option value="' +
          i +
          '">' +
          (s.answers.includes(i) ? "− Убрать · " : "＋ ") +
          r +
          "</option>"
        : "",
    )
    .join("");
  box.innerHTML = `<div class="growthTop"><b><i>${num(n)}</i> ${names[n - 1]}</b>
    <select aria-label="Пример ответа"><option value="">＋ Добавить ответ</option>${options}</select>
    <button data-reset title="Сбросить пример" aria-label="Сбросить пример">↺</button></div>
    <div class="board g${n}"><div class="world">
    <svg width="1" height="1" aria-hidden="true">${nodes
      .slice(1)
      .map(
        (
          t,
        ) => `<g class="${path.has(t) ? "lit" : ""} ${fresh(t) ? "sprout" : ""}" style="--wait:${(t.d - 1) * 190}ms">
    <path id="edge${t.id}" d="${line(t, n)}" pathLength="1"/>
    <use href="#edge${t.id}" class="dust"/><use href="#edge${t.id}" class="spark"/></g>`,
      )
      .join("")}</svg>
    ${nodes.map((t, j) => `<button class="vertex depth${t.d} ${path.has(t) ? "lit" : ""} ${fresh(t) ? "bud" : ""}" style="left:${t.x}px;top:${t.y}px;--wait:${t.d * 190}ms" data-node="${j}" title="${esc(t.text)}"><span>${esc(t.text)}</span><b>${t.role ? t.role.score + "%" : t.more ? (s.expanded.has(t.id) ? "−" : "+") : t.fact ? "↗" : t.kids.length}</b></button>`).join("")}
    </div><div class="zooms"><button data-z="out" aria-label="Отдалить">−</button><button data-z="one"></button><button data-z="in" aria-label="Приблизить">+</button><button data-z="fit" aria-label="Показать всё" title="Показать всё">⛶</button></div></div>
    <div class="growthNote">Ветви · ${root.kids.length}　 Связи с профессиями · ${nodes.filter((t) => t.role).length}　 · ${s.answers.length ? "Пример без записи в паспорт" : "Добавьте ответ, чтобы вырастить ветвь"}</div>
    <div class="growthNav">${names.map((v, i) => `<button data-look="${i + 1}" title="${v}" aria-pressed="${n === i + 1}">${num(i + 1)}</button>`).join("")}</div>`;
  s.known = new Set(nodes.map((t) => t.id));
  const board = box.querySelector(".board"),
    world = box.querySelector(".world");
  let z = 1,
    x = 0,
    y = 0;
  function draw() {
    world.style.transform = "translate(" + x + "px," + y + "px) scale(" + z + ")";
    board.style.backgroundSize = 24 * z + "px " + 24 * z + "px";
    board.style.backgroundPosition = x + "px " + y + "px";
    box.querySelector("[data-z=one]").textContent = Math.round(z * 100) + "%";
  }
  function fitAll() {
    const xs = nodes.map((t) => t.x),
      ys = nodes.map((t) => t.y);
    const l = Math.min(...xs),
      r = Math.max(...xs),
      u = Math.min(...ys),
      b = Math.max(...ys);
    z = Math.min(
      1.22,
      (board.clientWidth - 24) / (r - l + 222),
      (board.clientHeight - 80) / (b - u + 92),
    );
    x = (board.clientWidth - (r + l) * z) / 2;
    y = (board.clientHeight - 44 - (b + u) * z) / 2;
    draw();
  }
  function zoom(next, cx = board.clientWidth / 2, cy = board.clientHeight / 2) {
    auto = false;
    const scale = Math.min(3, Math.max(0.06, next));
    x = cx + ((x - cx) * scale) / z;
    y = cy + ((y - cy) * scale) / z;
    z = scale;
    draw();
  }
  fitAll();
  if (s.camera?.n === n && !s.camera.auto) {
    ({ x, y, z } = s.camera);
    draw();
  }
  let auto = s.camera?.n !== n || s.camera.auto;
  let width = board.clientWidth,
    height = board.clientHeight;
  const resize = new ResizeObserver(() => {
    if (width !== board.clientWidth || height !== board.clientHeight) {
      width = board.clientWidth;
      height = board.clientHeight;
      fitAll();
      auto = true;
    }
  });
  resize.observe(board);
  on(board, "wheel", (e) => {
    e.preventDefault();
    const r = board.getBoundingClientRect();
    zoom(z * Math.exp(-e.deltaY * 0.0025), e.clientX - r.left, e.clientY - r.top);
  });
  const pointers = new Map();
  on(board, "pointerdown", (e) => {
    if (e.target.closest("button")) return;
    board.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
    body.classList.remove("showRole");
  });
  on(board, "pointermove", (e) => {
    const old = pointers.get(e.pointerId);
    if (!old) return;
    const other = [...pointers.values()].find((o) => o !== old);
    if (other) {
      const dist = (o) => Math.hypot(o.clientX - other.clientX, o.clientY - other.clientY);
      const rect = board.getBoundingClientRect();
      zoom(
        (z * dist(e)) / Math.max(1, dist(old)),
        other.clientX - rect.left,
        other.clientY - rect.top,
      );
    } else {
      auto = false;
      x += e.clientX - old.clientX;
      y += e.clientY - old.clientY;
      draw();
    }
    pointers.set(e.pointerId, e);
  });
  on(board, "lostpointercapture", (e) => pointers.delete(e.pointerId));
  on(box.querySelector("select"), "change", (e) => {
    const i = +e.target.value;
    if (s.answers.includes(i)) {
      s.answers = s.answers.filter((a) => a !== i);
      api.choose(0);
    } else s.answers.push(i);
    auto = true;
    s.expanded.delete("a" + i);
    api.render();
  });
  on(box, "click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const d = btn.dataset;
    if (d.look) {
      const url = new URL(location.href);
      url.searchParams.set("grow", d.look);
      history.replaceState(null, "", url);
      s.known.clear();
      api.render();
    } else if (d.z) {
      if (d.z === "fit") {
        fitAll();
        auto = true;
      } else zoom(d.z === "one" ? 1 : z * (d.z === "in" ? 1.25 : 0.8));
    } else if ("reset" in d) {
      sessions.delete(api.key("growth"));
      api.choose(0);
      api.render();
    } else if (d.node != null) {
      const t = nodes[d.node];
      if (t.role) {
        s.leaf = t.id;
        api.choose(t.role.index);
        api.render();
        body.classList.add("showRole");
      } else if (t.more) {
        auto = true;
        if (s.expanded.has(t.id)) s.expanded.delete(t.id);
        else s.expanded.add(t.id);
        api.render();
      } else if (t.fact) api.modal("<p>" + esc(t.text) + "</p>");
      else if (!t.d) {
        fitAll();
        auto = true;
      } else {
        zoom(1.2);
        x = board.clientWidth / 2 - t.x * z;
        y = board.clientHeight / 2 - t.y * z;
        draw();
      }
    }
  });
  on(left, "click", (e) => {
    const b = e.target.closest(".careers button");
    if (b) {
      auto = true;
      e.stopPropagation();
      api.choose(+b.dataset.do.split(":")[1]);
      api.render();
      body.classList.add("showRole");
    }
  });
  on(right, "click", (e) => {
    if (e.target.closest(".closeInfo")) body.classList.remove("showRole");
  });
  on(document, "keydown", (e) => {
    if (e.key === "Escape") body.classList.remove("showRole");
  });
  return () => {
    s.camera = { x, y, z, n, auto };
    controller.abort();
    resize.disconnect();
    body.classList.remove("growing", "showRole");
  };
}
