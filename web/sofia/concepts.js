import { brief, field } from "./career-guide.js?v=90";
import { fit } from "./role-fit.js";
import { esc } from "./deck.js";

const names = ["Направления", "Навыки", "Фокус", "Переходы", "Живое дерево"];
const tips = [
  "Выберите направление, чтобы увидеть все профессии в нём",
  "Выберите навык, чтобы подсветить связанные профессии",
  "Яркая ветвь ведёт к выбранной роли, светлые — к близким",
  "Выберите номер из списка для разбора перехода",
  "Примерьте новый ответ и посмотрите, как изменится рейтинг",
];
export function concept() {
  const v = Number(new URL(location.href).searchParams.get("concept"));
  return Number.isInteger(v) && names[v - 1] ? v : 0;
}
let example = null;
export function forecast(api, p, x, facts) {
  if (concept() !== 5 || example !== api.p.id) return {};
  const scores = p.scores.map((n, i) => Math.max(0, Math.min(100, n + [20, 0, 0, -18, 0, 0][i])));
  const projected = fit({ ...p, scores }, x, facts);
  return { ...projected, delta: projected.score - fit(p, x, facts).score };
}
const $ = (s) => document.querySelector(s);
const tasks = (r) => brief(r).tasks;
const shared = (a, b) => tasks(a).filter((t) => tasks(b).includes(t));
const rank = (i) => String(i + 1).padStart(2, "0");
const cap = (x, min, max) => Math.max(min, Math.min(max, x));
export function showConcept(canvas, rows, selected, surface, choose, api, effect) {
  const mode = concept(),
    body = document.body,
    list = $(".careers"),
    items = [...list.children],
    tools = $("#gesture");
  const current = rows.find((r) => r.index === selected),
    art = $("#art"),
    right = $("#right");
  const live = mode === 5 && example === api.p.id;
  const bar = document.createElement("div");
  body.dataset.concept = mode;
  bar.className = "conceptBar";
  $("main").before(bar);
  names.forEach((name, i) => {
    const btn = document.createElement("button");
    btn.innerHTML = "<small>" + rank(i) + "</small> " + name;
    btn.setAttribute("aria-pressed", mode === i + 1);
    btn.onclick = () => {
      const url = new URL(location.href);
      url.searchParams.set("concept", i + 1);
      history.replaceState(null, "", url);
      api.render();
    };
    bar.append(btn);
  });
  const original = document.createElement("a"),
    url = new URL(location.href);
  url.searchParams.delete("concept");
  original.href = url;
  original.textContent = "Исходная карта ↗";
  bar.append(original);
  const hint = document.createElement("div");
  hint.className = "conceptHint";
  hint.textContent = tips[mode - 1];
  surface.parentElement.append(hint);
  const groups = [];
  function add(label, roles, sub = "") {
    if (roles.length) groups.push({ label, roles, sub });
  }
  const related = rows
    .filter((r) => r !== current && field(r) === field(current))
    .sort((a, b) => shared(current, b).length - shared(current, a).length);
  const byField = [...new Set(rows.map(field))];
  if (mode === 1 || mode === 5) {
    for (const name of byField) {
      const members = rows.filter((r) => field(r) === name);
      add(
        name,
        members,
        mode === 1
          ? members.map((r) => rank(rows.indexOf(r))).join(" · ")
          : members[0].factors[0].name,
      );
    }
    if (live)
      add(
        "Новый акцент",
        rows.filter((r) => r.delta > 0),
        "Творчество ↑",
      );
  }
  if (mode === 2) {
    const skills = [...new Set(rows.flatMap(tasks))].map((t) => ({
      t,
      roles: rows.filter((r) => tasks(r).includes(t)),
    }));
    skills.sort(
      (a, b) =>
        Number(b.roles.includes(current)) - Number(a.roles.includes(current)) ||
        b.roles.length - a.roles.length,
    );
    for (const { t, roles } of skills
      .filter((x) => x.roles.includes(current) || x.roles.length > 1)
      .slice(0, 7))
      add(t, roles, roles.map((r) => rank(rows.indexOf(r))).join(" · "));
  }
  if (mode === 3) {
    const cluster = [current, ...related];
    const common = tasks(current).filter(
      (t) => related.length && related.every((r) => tasks(r).includes(t)),
    );
    add(
      common[0] || field(current),
      cluster,
      cluster.map((r) => rank(rows.indexOf(r))).join(" · "),
    );
    hint.textContent = related.length
      ? "В одном направлении с выбранной ролью ещё " + related.length + " · Подсвечены слева"
      : "В этом направлении пока одна профессия";
  }
  let transition = 0;
  if (mode === 4) {
    for (const r of related) {
      const diff = tasks(r).find((t) => !tasks(current).includes(t));
      add("К роли " + rank(rows.indexOf(r)), [r], diff || brief(r).result);
    }
    if (!related.length) {
      hint.textContent = "В этом направлении одна роль. Выберите другую профессию слева.";
      add(field(current), [current], "Нет соседних ролей");
    }
  }
  const sheet = document.createElement("div");
  if (mode === 4 && related.length) {
    right.prepend(sheet);
    sheet.className = "changeSheet";
    right.querySelectorAll(":scope > :not(.changeSheet)").forEach((el) => (el.hidden = true));
  }
  function change(i) {
    transition = i;
    const r = related[i],
      same = shared(current, r),
      more = tasks(r).filter((t) => !same.includes(t));
    sheet.innerHTML =
      '<div class="kicker">Переход ' +
      rank(rows.indexOf(current)) +
      " → " +
      rank(rows.indexOf(r)) +
      "</div><h2>" +
      esc(r.role) +
      "</h2><p>" +
      esc(brief(r).description) +
      '</p><hr><div class="kicker">Общее с текущей ролью</div><p>' +
      esc(same.join(" · ") || field(r)) +
      '</p><div class="kicker">Что меняется</div><p>' +
      esc(more.join(" · ") || brief(r).result) +
      '</p><button class="primary">Перейти к роли →</button>';
    sheet.querySelector("button").onclick = () => choose(r.index);
  }
  if (mode === 4 && related.length) change(0);
  if (mode === 5) {
    const box = document.createElement("div");
    box.className = "tryFact";
    box.innerHTML =
      "<small>Сценарий · без записи в паспорт</small><button>" +
      (live
        ? "↶ Вернуть исходные оценки"
        : "＋ Мне интереснее придумать форму изделия, чем собирать его") +
      "</button>";
    if (live) {
      box.insertAdjacentHTML(
        "beforeend",
        "<small>Творчество +20 · Практика −18 · пределы 0–100</small>",
      );
      $(".factorNote").textContent = "Интересы в сценарии";
      rows.forEach((r, i) => {
        if (r.delta)
          items[i]
            .querySelector("strong")
            .insertAdjacentHTML(
              "afterbegin",
              "<em>" + (r.delta > 0 ? "+" : "") + r.delta + "</em>",
            );
      });
    }
    box.querySelector("button").onclick = () => {
      example = live ? null : api.p.id;
      api.render();
    };
    $("#left").insertBefore(box, list);
  }
  let focus = -1,
    hover = null,
    zoom = 1,
    pan = 0,
    drag,
    frame,
    paths = [],
    w,
    h,
    cy,
    cx,
    size,
    last = -100;
  const signal = new AbortController();
  const listen = (el, type, fn) =>
    el.addEventListener(type, fn, { signal: signal.signal, passive: false });
  function highlight() {
    const lit = hover
      ? groups.filter((g) => g.roles.includes(hover))
      : focus >= 0
        ? [groups[focus]]
        : mode === 4
          ? [groups[transition]]
          : groups.filter((g) => g.roles.includes(current));
    for (const g of groups) {
      g.on = lit.includes(g);
      g.btn.setAttribute("aria-pressed", g.on);
    }
    items.forEach((el, i) => {
      const peer = lit.some((g) => g.roles.includes(rows[i]));
      el.classList.toggle("peer", peer);
      el.classList.toggle(
        "mutedRole",
        !peer && (focus >= 0 || hover !== null || mode === 3 || mode === 4),
      );
    });
  }
  groups.forEach((g, i) => {
    const btn = document.createElement("button");
    g.btn = btn;
    btn.className = "junction";
    btn.innerHTML = esc(g.label) + "<small>" + esc(g.sub) + "</small>";
    btn.onclick = () => {
      if (mode === 3 && related.length) return choose(related[0].index);
      if (mode === 4 && related.length) change(i);
      else focus = focus === i ? -1 : i;
      highlight();
    };
    listen(btn, "pointerenter", () => {
      if (mode !== 4) {
        groups.forEach((x) => (x.on = x === g));
        items.forEach((el, n) => {
          el.classList.toggle("peer", g.roles.includes(rows[n]));
          el.classList.toggle("mutedRole", !g.roles.includes(rows[n]));
        });
      }
    });
    listen(btn, "pointerleave", highlight);
    surface.append(btn);
  });
  items.forEach((el, i) => {
    if (mode === 4 || mode === 3) return;
    listen(el, "pointerenter", () => {
      hover = rows[i];
      highlight();
    });
    listen(el, "pointerleave", () => {
      hover = null;
      highlight();
    });
  });
  highlight();
  tools.innerHTML =
    '<button aria-label="Отдалить">−</button><button aria-label="Сбросить масштаб">100%</button><button aria-label="Приблизить">+</button>';
  const ctx = canvas.getContext("2d"),
    start = performance.now(),
    reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function layout() {
    const b = canvas.getBoundingClientRect(),
      m = art.parentElement.getBoundingClientRect(),
      l = list.getBoundingClientRect();
    w = b.width;
    h = b.height;
    const d = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
    }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const mobile = innerWidth <= 790;
    const wide = mode === 3;
    size = Math.min(w * (wide ? 0.72 : 0.48), h * 0.65) * Math.sqrt(zoom);
    cx = w * (mode === 4 ? 0.27 : wide ? 0.66 : 0.76);
    pan = cap(pan, -h * zoom * 0.4, h * zoom * 0.4);
    cy = h * 0.5 + pan;
    art.style.setProperty("--portrait-x", b.left - m.left + cx + "px");
    art.style.setProperty("--portrait-y", b.top - m.top + cy + "px");
    art.style.setProperty("--portrait-size", size + "px");
    paths = [];
    const line = (x, y, X, Y, g, r) => paths.push({ x, y, X, Y, g, r });
    function source(r, x, y, g) {
      const rect = items[rows.indexOf(r)].getBoundingClientRect(),
        mid = rect.top + rect.height / 2;
      if (!mobile && (mid < l.top || mid > l.bottom)) return;
      line(
        mobile ? 21 : 0,
        mobile ? (h * (rows.indexOf(r) + 0.5)) / rows.length : mid - b.top,
        x,
        y,
        g,
        r,
      );
    }
    if (mode === 4) source(current, cx - size * 0.16, cy, null);
    groups.forEach((g, i) => {
      const pos = (i + 0.5) / groups.length - 0.5;
      const y = cy + pos * Math.min(h - 10, groups.length * (mode === 4 ? 125 : 86)) * zoom;
      const x = w * (mode === 4 ? 0.74 : wide ? 0.27 : mode === 2 ? 0.42 : 0.36);
      const width = Math.min(175, w * (wide ? 0.36 : 0.44)) * cap(zoom, 0.8, 1.1);
      Object.assign(g.btn.style, { left: x + "px", top: y + "px", width: width + "px" });
      if (mode === 4) line(cx + size * 0.12, cy + pos * size * 0.38, x - width / 2, y, g);
      else {
        g.roles.forEach((r) => source(r, x - width / 2, y, g));
        line(x + width / 2, y, cx - size * 0.12, cy + pos * size * 0.6, g);
      }
    });
    tools.children[1].textContent = Math.round(zoom * 100) + "%";
  }
  const scale = (z) => {
    zoom = cap(z, 0.75, 1.8);
    layout();
  };
  tools.children[0].onclick = () => scale(zoom - 0.15);
  tools.children[1].onclick = () => {
    pan = 0;
    scale(1);
  };
  tools.children[2].onclick = () => scale(zoom + 0.15);
  listen(surface, "wheel", (e) => {
    e.preventDefault();
    scale(zoom * Math.exp(-e.deltaY * 0.002));
  });
  listen(surface, "pointerdown", (e) => {
    if (e.target === surface && e.pointerType !== "touch") {
      drag = e.clientY - pan;
      surface.setPointerCapture(e.pointerId);
    }
  });
  listen(surface, "pointermove", (e) => {
    if (drag != null) {
      pan = e.clientY - drag;
      layout();
    }
  });
  listen(surface, "lostpointercapture", () => (drag = null));
  listen(list, "scroll", layout);
  const resize = new ResizeObserver(layout);
  [canvas, list, ...items].forEach((el) => resize.observe(el));
  layout();
  const dots = Array.from({ length: 900 }, () => [
    Math.random(),
    Math.random() + Math.random() - 1,
    Math.random(),
  ]);
  function paint(now) {
    frame = requestAnimationFrame(paint);
    if (now - last < (reduce ? 150 : 33)) return;
    last = now;
    const t = reduce ? 0 : (now - start) / 1000,
      style = getComputedStyle(body);
    effect.values[1] = reduce ? 1 : Math.min(1, t * 1.8 - 1);
    ctx.clearRect(0, 0, w, h);
    for (const { x, y, X, Y, g, r } of paths) {
      if (x === 21 && r) {
        ctx.globalAlpha = 1;
        ctx.font = "11px monospace";
        ctx.fillStyle = style.getPropertyValue(g?.on ? "--accent" : "--dim");
        ctx.fillText(rank(rows.indexOf(r)), 1, y + 4);
      }
      const on = !g || g.on,
        hot = on && (!r || r === current || r === hover);
      ctx.fillStyle = style.getPropertyValue(on ? "--accent" : "--dim");
      const count = Math.min(900, Math.ceil(Math.hypot(X - x, Y - y) * 3));
      for (let i = 0; i < count; i++) {
        const [seed, j, a] = dots[i],
          u = (seed + t * 0.035) % 1;
        const glow = Math.max(0, 1 - Math.abs(u - ((t * 0.54) % 1)) * 7);
        const spread = Math.sin(u * Math.PI);
        const yy =
          y + (Y - y) * u * u * (3 - 2 * u) + spread * (j * 10 + Math.sin(u * 9 + t + y) * 3);
        ctx.globalAlpha = (hot ? 0.6 : on ? 0.36 : 0.15) * (0.4 + a * 0.5 + glow * 0.55);
        const s = (hot ? 1.4 : 1) + a * 0.55;
        ctx.fillRect(x + (X - x) * u, yy, s, s);
      }
    }
  }
  paint(start);
  return () => {
    signal.abort();
    resize.disconnect();
    cancelAnimationFrame(frame);
    hint.remove();
    bar.remove();
    delete body.dataset.concept;
    body.classList.remove("related");
  };
}
