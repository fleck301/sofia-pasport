import { field } from "./career-guide.js?v=90";

const clamp = (v, l, h) => Math.max(l, Math.min(h, v));
const pt = (x, y) => ({ x, y });
const smooth = (t) => t * t * (3 - 2 * t);
const num = (i) => String(i + 1).padStart(2, "0");
const dots = Array.from({ length: 2400 }, () => [
  Math.random(),
  Math.random() + Math.random() - 1,
  Math.random(),
]);
export function drawRoutes({
  canvas,
  surface,
  tools,
  head,
  items,
  list,
  rows,
  current,
  second,
  targets,
  mode,
  s,
  select,
  evidenceState,
}) {
  const ctx = canvas.getContext("2d"),
    reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ctl = new AbortController(),
    on = (el, n, f) => el.addEventListener(n, f, { signal: ctl.signal, passive: false });
  const groups = [...new Set(rows.map(field))].map((f) => rows.filter((r) => field(r) === f));
  const pair = [current, second],
    family = rows.filter((r) => field(r) === field(current));
  let w,
    h,
    top,
    mobile,
    paths = [],
    focus = current,
    drag,
    frame,
    last = -100,
    historyRows = rows,
    sources;
  const start = performance.now();
  tools.innerHTML =
    '<button aria-label="Отдалить">−</button><button aria-label="Сбросить масштаб"></button><button aria-label="Приблизить">+</button><span></span>';
  const summary = tools.lastChild,
    control = tools.children;
  function highlight(r) {
    focus = r;
    const kin = mode === 5 ? pair : rows.filter((t) => field(t) === field(r));
    head.querySelector("small").textContent = field(r);
    summary.textContent =
      (mode === 5 ? "Сравнение" : kin.length === 1 ? "Отдельная роль" : "Связаны") +
      " · " +
      kin.map((t) => num(rows.indexOf(t))).join(" / ");
    items.forEach((el, i) => {
      const a = rows[i];
      el.classList.toggle("lead", a === r || (mode === 5 && a === current));
      el.classList.toggle("kin", a !== r && kin.includes(a));
      el.classList.toggle("quiet", !kin.includes(a));
      el.setAttribute("aria-pressed", mode === 5 ? pair.includes(a) : a === current);
    });
  }
  items.forEach((el, i) => {
    for (const n of ["pointerenter", "focus"]) on(el, n, () => highlight(rows[i]));
    for (const n of ["pointerleave", "blur"]) on(el, n, () => highlight(current));
  });
  for (const { row, b } of targets) {
    on(b, "pointerenter", () => highlight(row));
    on(b, "pointerleave", () => highlight(current));
  }
  highlight(current);
  function add(members, a, b, c1, c2, kind = "", strength = 1) {
    const pts = [];
    for (let j = 0; j <= 100; j++) {
      const t = j / 100,
        v = 1 - t;
      pts.push(
        pt(
          v ** 3 * a.x + 3 * v * v * t * c1.x + 3 * v * t * t * c2.x + t ** 3 * b.x,
          v ** 3 * a.y + 3 * v * v * t * c1.y + 3 * v * t * t * c2.y + t ** 3 * b.y,
        ),
      );
    }
    const len = pts.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0);
    paths.push({ members, pts, kind, strength, count: Math.min(2300, Math.ceil(len * 3.8)) });
  }
  function curve(g, a, b, kind = "", strength = 1) {
    const dx = (b.x - a.x) * 0.49;
    add(g, a, b, pt(a.x + dx, a.y), pt(b.x - dx, b.y), kind, strength);
  }
  function layout() {
    const box = canvas.getBoundingClientRect(),
      d = Math.min(2, devicePixelRatio),
      l = list.getBoundingClientRect();
    w = box.width;
    h = box.height;
    mobile = innerWidth <= 790;
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
    }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    paths = [];
    top = head.offsetHeight + head.offsetTop + 14;
    const span = h - top - 18,
      mid = top + span / 2;
    s.pan = clamp(s.pan, -span * 0.35, span * 0.35);
    const y = (t) => clamp(mid + span * (t - 0.5) * s.zoom + s.pan, top, h - 10);
    const x = (t) => clamp(t * w * s.zoom, mobile ? 34 : 5, w - 6);
    sources = items.map((el, i) => {
      const b = el.getBoundingClientRect();
      return pt(
        mobile ? 25 : 0,
        mobile
          ? top + (span * (i + 0.5)) / items.length
          : clamp(b.top + b.height / 2, l.top, l.bottom) - box.top,
      );
    });
    const origin = (r) => sources[rows.indexOf(r)];
    control[1].textContent = Math.round(s.zoom * 100) + "%";
    control[0].disabled = s.zoom <= 0.6;
    control[2].disabled = s.zoom >= 1.55;
    // Curves turn back towards the rows; the join belongs only to that family.
    function loop(g, k, wide = false) {
      const a = g.includes(current) ? current : g[0],
        p = origin(a);
      const length = wide ? 0.86 : 0.26 + 0.11 * (k % 4);
      const X = x(length);
      if (g.length === 1) {
        curve(g, p, pt(x(0.18), p.y - 6), "fade");
        return;
      }
      const rest = g.filter((r) => r !== a);
      const mean = rest.reduce((sum, r) => sum + origin(r).y, 0) / rest.length;
      const center = clamp((p.y + mean) / 2 + s.pan + (wide ? -span * 0.09 : 0), top, h - 10);
      const hub = pt(X, center);
      const turn = mean > p.y ? 1 : -1;
      add([a], p, hub, pt(X * 0.65, p.y), pt(X, center - turn * 38), "in");
      rest.forEach((r, i) => {
        const end = origin(r);
        add([r], hub, end, pt(X, center + turn * (34 + i * 14)), pt(X * 0.65, end.y), "return");
      });
    }
    if (mode === 1 || mode === 4) {
      groups.forEach((g, k) => loop(g, k, g.includes(current)));
    }
    if (mode === 2 || mode === 7) {
      const open = mode === 2 || s.zoom <= 0.91;
      const joint = pt(w * (open ? 0.29 : 0.69), y(0.5));
      for (const r of rows)
        curve(
          [r],
          origin(r),
          family.includes(r) ? joint : pt(w * 0.15, origin(r).y - 8),
          family.includes(r) ? "" : "fade",
        );
      targets.forEach(({ row, b }, i) => {
        b.hidden = !open;
        if (!open) return;
        const yy = top + (span * (i + 0.5)) / targets.length;
        b.style.left = "55%";
        b.style.top = yy + "px";
        curve([row], joint, pt(w * 0.54, yy), "answer");
      });
      if (!open) {
        [-1, 0, 1].forEach((i) => curve([current], joint, pt(w, y(0.5 + 0.25 * i)), "fade"));
        summary.textContent = "− Открыть ветви";
      }
    }
    if (mode === 3) {
      const q = document.querySelector(".routeQuote").getBoundingClientRect();
      const end = mobile ? pt(w / 2, h) : pt(w, q.top + q.height / 2 - box.top);
      const joint = pt(x(0.54), y(0.46));
      rows.forEach((r) =>
        curve(
          [r],
          origin(r),
          family.includes(r) ? joint : pt(x(0.23), origin(r).y - 13),
          family.includes(r) ? "" : "fade",
        ),
      );
      curve([current], joint, end);
    }
    if (mode === 5) {
      const headers = document.querySelectorAll(".pairTitle");
      pair.forEach((r, i) => {
        const b = headers[i].getBoundingClientRect();
        const end = mobile ? pt(w * (i ? 0.7 : 0.3), h) : pt(w, b.top + b.height / 2 - box.top);
        const sign = i ? 1 : -1;
        const joint = pt(x(0.47), y(0.48 + sign * 0.045));
        const split = pt(x(0.69), y(0.48 - sign * 0.045));
        curve([r], origin(r), joint);
        add(
          [r],
          joint,
          split,
          pt(joint.x + w * 0.09, joint.y),
          pt(split.x - w * 0.09, split.y),
          "cross",
        );
        curve([r], split, end);
      });
    }
    if (mode === 6 || mode === 8) {
      const order = mode === 6 ? rows : historyRows;
      const visible = order.filter((r) => !r.future);
      const familyNames = [...new Set(visible.map(field))];
      const root = pt(x(0.91), y(0.48));
      if (mode === 6) {
        const rising = rows.filter((r) => r.score > r.old);
        if (rising.length) {
          const branch = pt(x(0.66), y(0.08));
          rising.forEach((r) => curve([r], origin(r), branch, "gain", 1.15));
          curve(rising, branch, root, "gain", 1.2);
        }
      }
      for (const r of rows) {
        const n = visible.findIndex((t) => r.index === t.index);
        if (n < 0) continue;
        const rank = familyNames.indexOf(field(r));
        const joint = pt(x(0.51 + 0.045 * Math.sin(rank)), y((rank + 0.5) / familyNames.length));
        if (mode === 6 && r.old !== r.score) {
          const old = pt(x(0.53), y((r.rank + 0.5) / rows.length));
          curve([r], sources[r.rank], old, "ghost");
          curve([r], old, root, "ghost");
        }
        const bend = (visible[n].score - r.old) * 4;
        add(
          [r],
          origin(r),
          joint,
          pt(x(0.22), origin(r).y),
          pt(x(0.36), joint.y - bend),
          "",
          visible[n].score < r.old ? 0.5 : 1,
        );
      }
      familyNames.forEach((name, i) => {
        const g = rows.filter((r) => field(r) === name && visible.some((v) => v.index === r.index));
        curve(
          g,
          pt(x(0.51 + 0.045 * Math.sin(i)), y((i + 0.5) / familyNames.length)),
          root,
          "trunk",
        );
      });
    }
  }
  function scale(z) {
    s.zoom = clamp(Math.round(z * 100) / 100, 0.6, 1.55);
    layout();
  }
  control[0].onclick = () => scale(s.zoom - 0.15);
  control[1].onclick = () => {
    s.pan = 0;
    scale(1);
  };
  control[2].onclick = () => scale(s.zoom + 0.15);
  on(surface, "wheel", (e) => {
    e.preventDefault();
    scale(s.zoom * Math.exp(-e.deltaY * 0.002));
  });
  function nearest(e) {
    const rect = canvas.getBoundingClientRect(),
      x = e.clientX - rect.left,
      y = e.clientY - rect.top;
    let hit = null,
      gap = 13;
    for (const { members, pts, kind } of paths) {
      if (kind === "ghost") continue;
      for (const p of pts) {
        const distance = Math.hypot(x - p.x, y - p.y);
        if (distance < gap) {
          gap = distance;
          hit = members.includes(current) ? current : members[0];
        }
      }
    }
    return hit;
  }
  on(surface, "pointerdown", (e) => {
    if (e.target === surface) {
      drag = { y: e.clientY, pan: s.pan };
      surface.setPointerCapture(e.pointerId);
    }
  });
  on(surface, "pointermove", (e) => {
    if (e.target !== surface) return;
    if (drag) {
      s.pan = drag.pan + e.clientY - drag.y;
      layout();
      return;
    }
    const r = nearest(e);
    if ((r || current) !== focus) highlight(r || current);
    surface.style.cursor = r ? "pointer" : "grab";
  });
  on(surface, "pointerup", (e) => {
    if (drag && Math.abs(drag.y - e.clientY) < 5) {
      const r = nearest(e);
      if (r) select(r);
    }
    drag = null;
  });
  on(surface, "lostpointercapture", () => (drag = null));
  on(surface, "pointerleave", () => highlight(current));
  on(list, "scroll", layout);
  const observer = new ResizeObserver(layout);
  [canvas, list, head, ...items, document.querySelector("#right")].forEach((el) =>
    observer.observe(el),
  );
  layout();
  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (now - last < (reduce ? 220 : 33)) return;
    last = now;
    const t = reduce ? 0 : Math.max(0, now - start) / 1000;
    const style = getComputedStyle(document.body),
      accent = style.getPropertyValue("--accent"),
      dim = style.getPropertyValue("--dim");
    ctx.clearRect(0, 0, w, h);
    for (const { members, pts, kind, count, strength } of paths) {
      const on = members.includes(focus),
        kin = mode === 5 || members.some((r) => field(r) === field(focus)),
        ghost = kind === "ghost";
      const state = mode === 4 ? evidenceState(members[0]) : 0;
      const density = [1, 0.68, 0.76, 0.33][state];
      ctx.fillStyle = ghost || (!kin && kind !== "gain") ? dim : accent;
      const alpha =
        (ghost ? 0.17 : kind === "gain" ? 0.63 : on ? 0.85 : kin ? 0.6 : 0.24) * strength;
      for (let j = 0; j < count * density; j++) {
        const [u, v, a] = dots[j],
          s = (u + t * (0.035 + 0.055 * a)) % 1;
        if (state === 2 && Math.sin(s * 52 - t * 2) < -0.18) continue;
        const k = s * 100,
          i = Math.floor(k),
          A = pts[i],
          B = pts[i + 1];
        const wave = Math.sin(Math.PI * s),
          phase = kind === "return" ? 0.5 : 0;
        const impulse = clamp(1 - Math.abs(s * 0.5 + phase - ((t * 0.48) % 1)) * 9, 0, 1);
        const size = 0.7 + a * 0.8 + impulse * (kin ? 0.85 : 0.2);
        const spread = (on ? 5 : 4) + wave * 4;
        ctx.globalAlpha = clamp(
          alpha * (0.42 + a * 0.55 + impulse * 0.36) * (kind === "fade" ? (1 - s) ** 2 : 1),
          0,
          1,
        );
        ctx.fillRect(
          A.x + (B.x - A.x) * (k - i) + v * wave * 2,
          A.y +
            (B.y - A.y) * (k - i) +
            v * spread * (0.2 + wave) +
            wave * Math.sin(s * 8 + t * 1.6) * 2,
          size,
          size,
        );
      }
    }
    if (mobile)
      sources.forEach(({ y }, i) => {
        ctx.font = "11px monospace";
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = field(rows[i]) === field(focus) ? accent : dim;
        ctx.fillText(num(i), 1, y + 3);
      });
  }
  draw(start);
  return {
    history(next) {
      historyRows = next;
      layout();
    },
    dispose() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      ctl.abort();
      surface.style.cursor = "";
    },
  };
}
