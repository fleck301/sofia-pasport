import { neuralMode, neuralNames, neuralScene } from "./neural.js?v=115";
import { field, brief } from "./career-guide.js?v=90";

const modes = [
  ["Обратное дерево", "Ветви одного направления сходятся в общий ствол."],
  ["Семейства", "Одна крона объединяет профессии одного направления."],
  [
    "Притяжение",
    "В центре выбранная роль. Во внутреннем кольце её семейство, во внешнем — остальные.",
  ],
  ["ДНК", "У родственных профессий длиннее общий участок спирали."],
  ["Совпадения", "Длина ветви показывает совпадение с профилем. Дуги объединяют родственные роли."],
  ["Нейронное дерево", "Импульс проходит через развилку ко всем профессиям одного направления."],
  ["Слияние", "Толщина потока зависит от совпадения. Родственные потоки складываются."],
  ["Эволюция", "Сценарий за 30 дней · слева исходные оценки, справа прогноз."],
  ["Дендрограмма", "Сначала объединяются роли со схожими задачами внутри направления."],
  ["Живые корни", "Проследите, как корни одного семейства переплетаются и расходятся."],
];
const num = (i) => String(i + 1).padStart(2, "0");
export function forestMode() {
  if (neuralMode()) return 10 + neuralMode();
  const n = Number(new URL(location.href).searchParams.get("forest"));
  return Number.isInteger(n) && modes[n - 1] ? n : 0;
}
const clamp = (v, l, h) => Math.max(l, Math.min(h, v));
const point = (x, y) => ({ x, y });
const $ = (s) => document.querySelector(s);
let camera;
export function forest(canvas, rows, selected, surface, choose, api) {
  const standard = !forestMode(),
    variant = standard ? 1 : neuralMode(),
    m = variant || forestMode(),
    body = document.body,
    ctx = canvas.getContext("2d");
  const streams = variant === 1;
  const list = $(".careers"),
    items = [...list.children],
    tools = $("#gesture");
  let active = rows.findIndex((r) => r.index === selected);
  const ids = rows.map((_, i) => i);
  const domain = rows.map(field),
    families = [...new Set(domain)].map((f) => ids.filter((i) => domain[i] === f));
  const reduced = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const key = api.p.id + "-" + forestMode(),
    previous = !streams && camera?.key === key ? camera : null;
  let zoom = previous?.zoom ?? 1,
    pan = previous?.pan ?? 0,
    day = previous?.day ?? 30;
  let w,
    h,
    mobile,
    paths = [],
    labels = [],
    guide = [],
    focus = active,
    frame,
    last = -100,
    drag,
    start = performance.now();
  body.dataset.forest = m;
  if (variant) {
    body.dataset.neural = m;
    const r = items[active].getBoundingClientRect(),
      b = list.getBoundingClientRect();
    list.scrollTop += r.top - b.top + (r.height - b.height) / 2;
  }
  const scene = variant
    ? neuralScene({ m, canvas, ctx, rows, active, domain, families, reduced })
    : null;
  const ctl = new AbortController(),
    listen = (el, name, fn) =>
      el.addEventListener(name, fn, { signal: ctl.signal, passive: false });
  const bar = document.createElement("div");
  bar.className = "forestBar";
  if (!standard) $("main").before(bar);
  (variant ? neuralNames.map((n) => [n]) : modes).forEach(([name], i) => {
    const b = document.createElement("button");
    b.innerHTML = "<b>" + num(i) + "</b>" + name;
    b.setAttribute("aria-pressed", m === i + 1);
    b.onclick = () => {
      const url = new URL(location.href);
      url.searchParams.set(variant ? "neural" : "forest", i + 1);
      history.replaceState(null, "", url);
      api.render();
    };
    bar.append(b);
  });
  if (variant) {
    const base = document.createElement("a"),
      u = new URL(location.href);
    u.searchParams.delete("neural");
    u.searchParams.set("forest", 6);
    base.href = u;
    base.textContent = "Оригинал 06 ↗";
    bar.append(base);
  }
  const note = document.createElement("div");
  note.className = "forestNote";
  note.innerHTML = "<strong></strong><span>" + modes[m - 1][1] + "</span>";
  if (variant)
    note.lastChild.textContent = m === 8 ? "Демо · изменения за 30 дней без записи в паспорт" : "";
  surface.parentElement.append(note);
  if (!streams) {
    const url = new URL(location.href);
    url.searchParams.delete("forest");
    url.searchParams.delete("neural");
    tools.innerHTML =
      '<button aria-label="Отдалить">−</button><button aria-label="Сбросить масштаб"></button><button aria-label="Приблизить">+</button><a>Исходная карта ↗</a>';
    tools.lastChild.href = url;
  }
  if (m === 8) {
    const range = document.createElement("input");
    Object.assign(range, { type: "range", min: 1, max: 30, value: day });
    range.setAttribute("aria-label", "День сценария");
    range.oninput = () => {
      day = +range.value;
      layout();
      highlight(focus);
    };
    note.append(range);
  }
  let picking = false,
    second = -1,
    locked = false;
  const stacked = matchMedia("(max-width:790px)");
  if (streams) listen(stacked, "change", () => highlight(active));
  function previewPair(index) {
    second = index === selectedIndex() ? -1 : rows.findIndex((r) => r.index === index);
  }
  function selectedIndex() {
    return rows[active].index;
  }
  function highlight(i) {
    focus = streams ? active : i;
    i = focus;
    const peers = ids.filter((j) => domain[i] === domain[j]);
    note.firstChild.textContent =
      (m === 8 ? "День " + day + " · " : "") + domain[i] + " / " + peers.map(num).join(" · ");
    if (picking) {
      note.firstChild.textContent = stacked.matches
        ? locked
          ? "Сравнение ниже"
          : "Выберите пару"
        : locked
          ? "Выберите другую ветвь, чтобы заменить вторую роль"
          : "Выберите вторую профессию или ветвь";
    }
    items.forEach((el, j) => {
      el.classList.toggle("lead", i === j);
      el.classList.toggle("kin", !picking && i !== j && domain[i] === domain[j]);
      el.classList.toggle("partner", locked && j === second);
      el.classList.toggle("quiet", domain[i] !== domain[j]);
      el.setAttribute("aria-pressed", j === active || (locked && j === second));
    });
  }
  if (streams)
    items.forEach((el, i) => {
      for (const type of ["pointerenter", "focus"])
        listen(el, type, () => {
          if (picking && !locked) previewPair(rows[i].index);
        });
      for (const type of ["pointerleave", "blur"])
        listen(el, type, () => {
          if (picking && !locked) second = -1;
        });
    });
  if (!streams)
    items.forEach((el, i) => {
      listen(el, "pointerenter", () => highlight(i));
      listen(el, "pointerleave", () => highlight(active));
      listen(el, "focus", () => highlight(i));
      listen(el, "blur", () => highlight(active));
    });
  highlight(active);
  // Each segment owns the indices of the professions that flow through it.
  function path(members, points, width = 1, scatter = 3) {
    paths.push({ members, points, width, scatter });
  }
  function curve(members, a, b, width = 1, bend = 0, scatter = 3) {
    const n = Math.max(24, Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) / 2));
    path(
      members,
      Array.from({ length: n + 1 }, (_, k) => {
        const t = k / n;
        return point(
          a.x + (b.x - a.x) * t,
          a.y + (b.y - a.y) * t * t * (3 - 2 * t) + bend * Math.sin(Math.PI * t),
        );
      }),
      width,
      scatter,
    );
  }
  function layout() {
    const b = canvas.getBoundingClientRect(),
      l = list.getBoundingClientRect(),
      d = Math.min(2, devicePixelRatio);
    w = b.width;
    h = b.height;
    mobile = innerWidth <= 790 && !streams;
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
    }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    paths = [];
    labels = [];
    guide = [];
    const top = Math.max(m === 8 ? 122 : 96, note.offsetHeight + 42),
      span = h - top - 18,
      mid = top + span * 0.5;
    pan = clamp(pan, -span * zoom * 0.42, span * zoom * 0.42);
    const y = (t) => mid + pan + (t - 0.5) * span * zoom;
    const x = (t) => (mobile ? 26 : 0) + (w - (mobile ? 26 : 0)) * t;
    const root = point(x(0.95), y(0.5));
    const sources = items.map((el, i) => {
      const r = el.getBoundingClientRect(),
        cy = r.top + r.height / 2;
      if (mobile) labels.push([num(i), 2, top + (span * (i + 0.5)) / rows.length, [i]]);
      return point(
        x(0),
        mobile ? top + (span * (i + 0.5)) / rows.length : clamp(cy, l.top, l.bottom) - b.top,
      );
    });
    if (!streams) tools.children[1].textContent = Math.round(zoom * 100) + "%";
    if (scene) {
      const bounds = { top: l.top - b.top, bottom: l.bottom - b.top };
      paths = scene.layout({ w, h, d, x, y, sources, mobile, day, labels, bounds, zoom, pan });
      return;
    }
    const branch = (i, p, ...args) => curve([i], sources[i], p, ...args);
    if (m === 3) {
      const cx = x(0.59),
        cy = y(0.5),
        radius = Math.min(w * 0.32, span * 0.39) * Math.sqrt(zoom);
      const inner = ids.filter((i) => i !== active && domain[i] === domain[active]),
        outer = ids.filter((i) => domain[i] !== domain[active]);
      for (const [set, r] of [
        [outer, radius],
        [inner, radius * 0.5],
        [[active], 0],
      ]) {
        if (r) guide.push([cx, cy, r]);
        set.forEach((i, j) => {
          const angle = (Math.PI * 2 * j) / set.length - Math.PI * 0.5;
          const dest = point(cx + r * Math.cos(angle), cy + r * Math.sin(angle));
          branch(i, point(dest.x - 14, dest.y), 1.2, (j % 2 ? 1 : -1) * r * 0.13);
          labels.push([num(i), dest.x - 7, dest.y, [i]]);
        });
      }
      return;
    }
    if (m === 5 || m === 8) {
      const startX = 0.065,
        endX = 0.89;
      for (const k of m === 5 ? [0, 25, 50, 75, 100] : [1, 10, 20, 30]) {
        const xx = x(startX + (endX - startX) * (m === 5 ? k / 100 : (k - 1) / 29));
        guide.push([xx, top, xx, h - 10]);
        labels.push([m === 5 ? k + "%" : k + " д.", xx - 10, top - 10, []]);
      }
      ids.forEach((i) => {
        const score = rows[i].score,
          base = (i + 0.5) / rows.length;
        if (m === 5) {
          const yy = y(base),
            end = x(startX + ((endX - startX) * score) / 100);
          branch(i, point(x(0.24), yy));
          curve([i], point(x(0.24), yy), point(end, yy), 1.4, 0, 2);
          labels.push([num(i), end + 5, yy, [i]]);
        } else {
          const delta = [-6, -4, 9, 5, -8, 3, 5, -3, 7, 1, 4][i % 11];
          const future = (t) =>
            clamp(
              score + Math.round(delta * (t < 0.4 ? t * 0.5 : 0.2 + ((t - 0.4) * 4) / 3)),
              0,
              100,
            );
          const family = families.find((g) => g.includes(i));
          const origin =
            (family.reduce((sum, id) => sum + id, 0) / family.length + 0.5) / rows.length;
          const split = 0.12 + 0.08 * family.indexOf(i);
          const yy = (t) => {
            const u = clamp((t - split) * 3, 0, 1);
            return y(origin + (base - origin) * u * u * (3 - 2 * u) - (future(t) - score) * 0.003);
          };
          branch(i, point(x(startX), yy(0)));
          const pts = Array.from({ length: day }, (_, j) =>
            point(x(startX + ((endX - startX) * j) / 29), yy(j / 29)),
          );
          if (day > 1) path([i], pts, 1.3, 2);
          const end = pts.at(-1);
          if ((day - 1) / 29 > split + 0.29 || i === active || family.length === 1)
            labels.push([future((day - 1) / 29) + "%", end.x + 5, end.y, [i]]);
        }
      });
      if (m === 5)
        for (const g of families)
          if (g.length > 1) {
            const a = y((g[0] + 0.5) / rows.length),
              b = y((g.at(-1) + 0.5) / rows.length);
            path(
              g,
              Array.from({ length: 61 }, (_, j) =>
                point(x(0.24 + 0.09 * Math.sin((Math.PI * j) / 60)), a + ((b - a) * j) / 60),
              ),
              1,
              1,
            );
          }
      return;
    }
    families.forEach((g, k) => {
      const f = (k + 0.5) / families.length,
        yy = y(f),
        sign = k % 2 ? 1 : -1;
      const hub = point(x(0.34), yy);
      if (m === 1) {
        g.forEach((i) => branch(i, hub));
        curve(g, hub, point(x(0.72), root.y + (yy - root.y) * 0.16), 1.6, sign * 10);
        curve(g, point(x(0.72), root.y + (yy - root.y) * 0.16), root, 1.3);
      } else if (m === 2) {
        const trunk = point(x(0.48), yy);
        g.forEach((i, j) => {
          const offset = (j - (g.length - 1) / 2) * Math.min(17, span / families.length / g.length);
          branch(i, trunk, 1, offset * 0.4);
          const tip = point(x(0.86 + 0.055 * Math.cos(j * 2 + k)), yy + offset);
          curve([i], trunk, tip, 1.2, offset * 0.52, 5);
          labels.push([num(i), tip.x + 4, tip.y, [i]]);
        });
      } else if (m === 4) {
        g.forEach((i, j) => {
          const p = Array.from({ length: 141 }, (_, n) => {
            const t = n / 140;
            return point(
              x((g.length > 1 ? 0.22 : 0.52) + (g.length > 1 ? 0.73 : 0.43) * t),
              yy +
                Math.sin(t * 10 + k + (j * Math.PI * 2) / Math.max(2, g.length)) *
                  Math.min(23, (span / families.length) * 0.33) *
                  Math.sin(Math.PI * t),
            );
          });
          branch(i, p[0]);
          path([i], p, 1.15, 2);
          if (j === 0 && g.length > 1)
            for (let n = 8; n < 140; n += 7)
              curve(g, p[n], point(p[n].x, 2 * yy - p[n].y), 0.45, 0, 1);
        });
      } else if (m === 6) {
        const joint = point(x(0.35 + 0.1 * Math.sin(k * 3)), yy);
        g.forEach((i) => branch(i, joint, 1, sign * 12, 4));
        const node = point(x(0.69 + 0.06 * Math.cos(k)), y(0.5 + (f - 0.5) * 0.58));
        curve(g, joint, node, 1.6, -sign * 20, 6);
        curve(g, node, root, 1, sign * 13);
        for (const p of [joint, node]) path(g, [p, p], 4, 12);
      } else if (m === 7) {
        const width = (i) => 1 + rows[i].score / 14;
        const sum = g.reduce((s, i) => s + width(i), 0);
        let offset = -sum / 2;
        for (const i of g) {
          const thickness = width(i);
          branch(i, point(x(0.49), yy + offset + thickness / 2), thickness, 0, 2);
          offset += thickness;
        }
        curve(g, point(x(0.49), yy), point(x(0.92), y(0.5 + (f - 0.5) * 0.45)), sum, 0, 3);
      } else if (m === 9) {
        const overlap = (a, b) =>
          brief(rows[a]).tasks.filter((t) => brief(rows[b]).tasks.includes(t)).length;
        let clusters = g.map((i) => ({ ids: [i], p: sources[i] }));
        function elbow(c, dest) {
          const corner = point(dest.x, c.p.y);
          curve(c.ids, c.p, corner, 1, 0, 1);
          curve(c.ids, corner, dest, 1, 0, 1);
        }
        while (clusters.length > 1) {
          let best = -1,
            pair;
          for (const a of clusters)
            for (const b of clusters)
              if (a !== b) {
                const similarity = Math.max(
                  ...a.ids.flatMap((i) => b.ids.map((j) => overlap(i, j))),
                );
                if (similarity > best) {
                  best = similarity;
                  pair = [a, b];
                }
              }
          const [a, b] = pair,
            p = point(
              x(0.16 + (0.43 * (g.length - clusters.length)) / Math.max(1, g.length - 1)),
              (a.p.y + b.p.y) / 2,
            );
          elbow(a, p);
          elbow(b, p);
          clusters = clusters
            .filter((c) => !pair.includes(c))
            .concat({ p, ids: a.ids.concat(b.ids) });
        }
        const c = clusters[0],
          end = point(x(0.77), c.p.y);
        elbow(c, end);
        curve(g, end, point(end.x, root.y), 1, 0, 1);
        curve(g, point(end.x, root.y), root, 1, 0, 1);
      } else {
        g.forEach((i, j) => {
          const pts = Array.from({ length: 161 }, (_, n) => {
            const t = n / 160,
              blend = t * t * (3 - 2 * t);
            const wave =
              Math.sin(t * 11 + k) * 24 + Math.sin(t * 31 + i) * 6 + Math.cos(16 * t + j) * 10;
            return point(
              x(t * (0.89 + 0.05 * Math.sin(i))),
              sources[i].y * (1 - blend) +
                yy * blend +
                wave * Math.sin(Math.PI * t) +
                (j - (g.length - 1) / 2) * 16 * t,
            );
          });
          path([i], pts, 1.5, 5);
          for (let n = 48; n < 150; n += 32)
            curve(
              [i],
              pts[n],
              point(pts[n].x + w * 0.11, pts[n].y + Math.sin(i + n) * 26),
              0.55,
              sign * 8,
              2,
            );
        });
      }
    });
  }
  function nearest(e) {
    const b = canvas.getBoundingClientRect(),
      x = e.clientX - b.left,
      y = e.clientY - b.top;
    let gap = 14,
      hit = -1;
    function test(px, py, members) {
      const d = Math.hypot(px - x, py - y);
      if (d < gap && members.length) {
        gap = d;
        hit = members.includes(active) ? active : members[0];
      }
    }
    for (const { points, members, alpha } of paths)
      if (alpha !== 0) for (const p of points) test(p.x, p.y, members);
    for (const [, px, py, g] of labels) test(px + 6, py, g);
    return hit;
  }
  if (streams) {
    listen(surface, "click", (e) => {
      const i = nearest(e);
      if (i >= 0 && i !== active) choose(rows[i].index);
    });
  } else {
    function scale(n) {
      zoom = clamp(n, 0.75, 1.85);
      layout();
    }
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
      drag = { y: e.clientY, pan };
      surface.setPointerCapture(e.pointerId);
    });
  }
  listen(surface, "pointermove", (e) => {
    scene?.move(e);
    if (drag) {
      pan = drag.pan + e.clientY - drag.y;
      layout();
      return;
    }
    const i = nearest(e);
    surface.style.cursor = i < 0 ? (streams ? "default" : "grab") : "pointer";
    if (picking && !locked) second = i === active ? -1 : i;
    if (!streams && focus !== (i < 0 ? active : i)) highlight(i < 0 ? active : i);
  });
  listen(surface, "pointerup", (e) => {
    if (drag && Math.abs(drag.y - e.clientY) < 5) {
      const i = nearest(e);
      if (i >= 0 && i !== active) choose(rows[i].index);
    }
    drag = null;
  });
  listen(surface, "lostpointercapture", () => (drag = null));
  listen(surface, "pointerleave", () => {
    scene?.move(null);
    if (!locked) second = -1;
    highlight(active);
  });
  listen(list, "scroll", layout);
  const observer = new ResizeObserver(layout);
  const observed = [canvas, list, ...items];
  if (!streams) observed.push($("#right"), $("#right h2"));
  observed.forEach((el) => observer.observe(el));
  layout();
  const noise = Array.from({ length: 1200 }, () => [
    Math.random(),
    Math.random() + Math.random() - 1,
    Math.random(),
  ]);
  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (now - last < (reduced ? 160 : 33)) return;
    last = now;
    const css = getComputedStyle(body),
      accent = css.getPropertyValue("--accent"),
      dim = css.getPropertyValue("--dim");
    const t = reduced ? 0 : (now - start) / 1000;
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 1;
    ctx.strokeStyle = dim;
    ctx.globalAlpha = 0.2;
    for (const g of guide) {
      ctx.beginPath();
      if (g.length === 3) ctx.arc(...g, 0, Math.PI * 2);
      else {
        ctx.moveTo(g[0], g[1]);
        ctx.lineTo(g[2], g[3]);
      }
      ctx.stroke();
    }
    const level = (members) =>
      members.includes(focus) ? 2 : members.some((i) => domain[i] === domain[focus]) ? 1 : 0;
    if (scene)
      scene.paint(
        now,
        focus,
        picking ? css.getPropertyValue("--pair-first") : accent,
        dim,
        picking,
        second,
        css.getPropertyValue("--partner"),
      );
    else {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, m === 8 ? 110 : 78, w, h);
      ctx.clip();
      for (let l = 0; l <= 2; l++)
        for (const { points: p, members, width, scatter } of paths) {
          if (l !== level(members)) continue;
          const n = p.length - 1;
          ctx.strokeStyle = ctx.fillStyle = l ? accent : dim;
          ctx.globalAlpha = [0.17, 0.39, 0.8][l];
          ctx.lineWidth = width * (l === 2 && m !== 7 ? 1.6 : 1);
          ctx.beginPath();
          ctx.moveTo(p[0].x, p[0].y);
          for (let j = 1; j <= n; j++) ctx.lineTo(p[j].x, p[j].y);
          ctx.stroke();
          const count = Math.min(noise.length, n === 1 ? 80 : Math.max(42, n * 2));
          for (let j = 0; j < count; j++) {
            const [u, v, a] = noise[j],
              s = (u + t * 0.06) % 1,
              pos = s * n,
              index = Math.floor(pos);
            const A = p[index],
              B = p[index + 1],
              r = pos - index;
            const pulse = Math.max(0, 1 - Math.abs(s - ((t * (m === 6 ? 0.92 : 0.5)) % 1)) * 9);
            ctx.globalAlpha = (l === 2 ? 0.68 : l ? 0.42 : 0.22) * (0.25 + a * 0.65 + pulse * 0.48);
            const size = 0.75 + a + (l ? pulse : 0);
            ctx.fillRect(
              A.x + (B.x - A.x) * r + (n === 1 ? (a - 0.5) * scatter : 0),
              A.y +
                (B.y - A.y) * r +
                v * (scatter + width * 0.6) +
                Math.sin(t * 2 + s * 12) * scatter * 0.22,
              size,
              size,
            );
          }
        }
      ctx.restore();
    }
    ctx.textBaseline = "middle";
    for (const [str, px, py, members] of labels) {
      const l = level(members);
      ctx.font = (l === 2 ? "bold " : "") + (mobile ? 10 : 12) + "px monospace";
      ctx.fillStyle = l ? accent : dim;
      ctx.globalAlpha = l ? 1 : 0.8;
      ctx.fillText(str, px, py);
    }
  }
  draw(start);
  const dispose = () => {
    scene?.dispose();
    delete body.dataset.neural;
    camera = { key, zoom, pan, day };
    cancelAnimationFrame(frame);
    observer.disconnect();
    ctl.abort();
    bar.remove();
    note.remove();
    surface.style.cursor = "";
    delete body.dataset.forest;
    body.classList.remove("related");
  };
  if (streams) {
    dispose.pick = (on) => {
      picking = on;
      locked = false;
      second = -1;
      highlight(active);
    };
    dispose.previewPair = (index) => {
      previewPair(index);
      locked = true;
      highlight(active);
    };
  }
  if (streams)
    dispose.selectRole = (index) => {
      items[active].classList.remove("active");
      active = rows.findIndex((r) => r.index === index);
      items[active].classList.add("active");
      highlight(active);
    };
  return dispose;
}
