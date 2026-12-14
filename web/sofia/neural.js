import { brief } from "./career-guide.js?v=90";
export const neuralNames = [
  "Живая сеть",
  "Слияние ветвей",
  "К описанию",
  "Глубина",
  "Притяжение",
  "Ядро",
  "Раскрытие",
  "История",
  "Синтез",
];
export function neuralMode() {
  const n = Number(new URL(location.href).searchParams.get("neural"));
  return Number.isInteger(n) && neuralNames[n - 1] ? n : 0;
}
const mix = (a, b, u) => a + (b - a) * u;
const clamp = (u) => Math.max(0, Math.min(1, u));
const ease = (u) => u * u * (3 - 2 * u);
const pt = (x, y) => ({ x, y });
const N = 96;
let previous, layer;

// One reusable transparent WebGL layer for depth of field and perspective.
function depthLayer() {
  if (layer !== undefined) return layer;
  const el = document.createElement("canvas");
  el.className = "neuralDepth";
  const gl = el.getContext("webgl", { alpha: true, premultipliedAlpha: false });
  if (!gl) return (layer = null);
  const program = gl.createProgram();
  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(program, s);
    gl.deleteShader(s);
  }
  shader(
    gl.VERTEX_SHADER,
    `
  attribute vec4 position;
  attribute vec4 tint;
  uniform vec2 size;
  uniform float ratio;
  varying vec4 color;
  void main(){
    float z=position.z;
    float scale=1.0/(1.0-.029*z);
    vec2 pos=(position.xy/size*2.0-1.0)*vec2(1.,-1.);
    gl_Position=vec4(pos*scale,0.,1.);
    gl_PointSize=ratio*(position.w*scale+max(-z,0.)*3.);
    color=tint;
  }`,
  );
  shader(
    gl.FRAGMENT_SHADER,
    `
  precision mediump float;
  varying vec4 color;
  void main(){
    float d=length(gl_PointCoord-.5);
    gl_FragColor=vec4(color.rgb,color.a*(1.-smoothstep(.06,.5,d)));
  }`,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return (layer = null);
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  ["position", "tint"].forEach((name, i) => {
    const a = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 32, i * 16);
  });
  const size = gl.getUniformLocation(program, "size"),
    ratio = gl.getUniformLocation(program, "ratio");
  return (layer = {
    el,
    draw(data, n, w, h, d) {
      gl.viewport(0, 0, el.width, el.height);
      gl.uniform2f(size, w, h);
      gl.uniform1f(ratio, d);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.POINTS, 0, n / 8);
    },
  });
}
function rgb(hex) {
  const n = parseInt(hex.trim().slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export function neuralScene({ m, canvas, ctx, rows, active, domain, families, reduced }) {
  const depth = m === 4 || m === 9,
    tiers = m === 2 || m === 9,
    connect = m === 3 || m === 6 || m === 9;
  const gpu = depth ? depthLayer() : null;
  if (gpu) canvas.after(gpu.el);
  const buffer = gpu ? new Float32Array(8 * 48000) : null;
  const key = m + ":" + rows.map((r) => r.role).join("|");
  const prior = previous?.key === key ? previous.paths : null;
  const started = performance.now();
  let paths = [],
    w,
    h,
    d,
    mobile,
    core,
    px = 0,
    py = 0,
    tx = 0,
    ty = 0;
  let bounds;
  let seed = 127;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const dust = Array.from({ length: 2600 }, () => [
    random(),
    random() + random() - 1,
    random(),
    random(),
  ]);
  function add(members, a, b, bend = 0, width = 1, kind = "stream") {
    const id = kind + ":" + members.join(",");
    const points = Array.from({ length: N + 1 }, (_, j) => {
      const t = j / N;
      const ripple = (m === 1 || m === 9 ? 4 : 2) * Math.sin(t * 6 + members[0]);
      return pt(mix(a.x, b.x, t), mix(a.y, b.y, ease(t)) + (bend + ripple) * Math.sin(Math.PI * t));
    });
    const from = prior?.find((p) => p.id === id)?.points;
    paths.push({
      members,
      id,
      points,
      from,
      width,
      kind,
      count: Math.min(
        1600,
        Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * (m === 1 ? 4.3 : depth ? 4 : 2.8)),
      ),
    });
  }
  // Merge the closest pair in each family before connecting the larger branches.
  function hierarchy(group, sources, dest) {
    let clusters = group.map((i) => ({
      ids: [i],
      tasks: new Set(brief(rows[i]).tasks),
      point: sources[i],
    }));
    while (clusters.length > 1) {
      let score = -Infinity,
        pair;
      for (const a of clusters)
        for (const b of clusters)
          if (a !== b) {
            const similarity =
              [...a.tasks].filter((t) => b.tasks.has(t)).length /
              new Set([...a.tasks, ...b.tasks]).size;
            const s = similarity - (Math.abs(a.point.y - b.point.y) / h) * 0.08;
            if (s > score) {
              score = s;
              pair = [a, b];
            }
          }
      const [a, b] = pair;
      const u = (group.length - clusters.length + 1) / group.length;
      const joint = pt(
        mix(sources[group[0]].x, dest.x, u),
        mix((a.point.y + b.point.y) / 2, dest.y, u * 0.65),
      );
      for (const node of pair) add(node.ids, node.point, joint, 0, 1, "pair");
      clusters = clusters
        .filter((c) => !pair.includes(c))
        .concat({
          ids: [...a.ids, ...b.ids],
          tasks: new Set([...a.tasks, ...b.tasks]),
          point: joint,
        });
    }
    add(group, clusters[0].point, dest, 0, 1.2, "merge");
  }
  function layout(options) {
    ({ w, h, d, mobile } = options);
    const { x, y, sources, day } = options;
    paths = [];
    if (gpu && (gpu.el.width !== canvas.width || gpu.el.height !== canvas.height)) {
      gpu.el.width = canvas.width;
      gpu.el.height = canvas.height;
    }
    const title = document.querySelector("#right h2").getBoundingClientRect();
    const target = mobile
      ? pt(w * 0.5, h)
      : pt(w, title.bottom - canvas.getBoundingClientRect().top - 1);
    if (m === 1) {
      // Anchor both sides to the same rows. Only the interior moves with the camera.
      bounds = options.bounds;
      const { top, bottom } = bounds,
        span = bottom - top,
        mid = (top + bottom) / 2;
      const inset = Math.min(18, span * 0.25, sources[0].y - top, bottom - sources.at(-1).y);
      const limit = (v) => {
        const lo = top + inset,
          hi = bottom - inset;
        const edge = Math.max(lo, Math.min(hi, v));
        return edge + inset * 0.5 * Math.tanh(((v - edge) * 2) / inset);
      };
      families.forEach((group, k) => {
        const level = (k + 0.5) / families.length;
        const jointX = x(0.32 + 0.075 * Math.sin(k * 2));
        const joint = pt(jointX, limit(mid + options.pan + (level - 0.5) * span * options.zoom));
        group.forEach((i, j) => {
          const shift = j - (group.length - 1) / 2;
          const end = pt(w, sources[i].y);
          const node = pt(
            x(0.62 + 0.04 * Math.cos(k)),
            limit(mix(joint.y, end.y, 0.46) + Math.sin(k * 2.4 + 0.7) * span * 0.055),
          );
          add([i], sources[i], joint, (k % 2 ? 1 : -1) * 9 + shift * 4, 1, "leaf");
          add([i], joint, node, Math.sin(k * 3.7) * 13, 1, "flow");
          if (group.length > 1) {
            // Spread the extra grains along both curves instead of drawing a bright knot.
            for (const segment of paths.slice(-2)) {
              segment.familySize = group.length;
              segment.contactX = jointX;
              segment.radius = Math.max(15, Math.min(38, w * 0.075));
              segment.extra = Math.round((segment.count * 0.32) / Math.sqrt(group.length));
            }
          }
          add([i], node, end, Math.cos(k * 2) * 9, 1, "tip");
        });
      });
      for (const path of paths) for (const point of path.points) point.y = limit(point.y);
      return paths;
    }
    const chosen = families.findIndex((g) => g.includes(active));
    const root = pt(x(m === 6 ? 0.78 : connect ? 0.75 : 0.955), y(m === 5 ? 0.47 : 0.51));
    core = root;
    const weight = families.map((g, k) => (m === 7 ? (k === chosen ? 5 : 1) : 1));
    const total = weight.reduce((a, b) => a + b, 0);
    let offset = 0;
    families.forEach((g, k) => {
      const f = (offset + weight[k] / 2) / total;
      offset += weight[k];
      const sign = k % 2 ? 1 : -1,
        hot = k === chosen;
      let level = f;
      if (m === 5) level = hot ? 0.47 : k < chosen ? 0.06 + 0.24 * f : 0.69 + 0.26 * f;
      if (m === 8) level = mix(0.48, f, ease(clamp((day - k * 2) / 15)));
      const joint = pt(
        x(tiers ? 0.49 : m === 5 && hot ? 0.58 : 0.32 + 0.075 * Math.sin(k * 2)),
        y(level),
      );
      const node = pt(
        x(tiers ? 0.64 : 0.585 + 0.05 * Math.cos(k)),
        y(0.5 + (level - 0.5) * (m === 7 ? 0.86 : 0.56)),
      );
      if (tiers) hierarchy(g, sources, joint);
      else
        g.forEach((i, j) => {
          const shift = j - (g.length - 1) / 2;
          if (m === 7 && hot) {
            const tip = pt(x(0.41), y(level + (shift * 0.78 * weight[k]) / total / g.length));
            add([i], sources[i], tip, shift * 8, 1.45, "fan");
            add([i], tip, node, shift * 14, 1.4, "detail");
          } else if (m === 8) {
            const birth = 1 + ((i * 7) % 23),
              age = clamp((day - birth + 1) / 6);
            const end = pt(mix(sources[i].x, joint.x, age), mix(sources[i].y, joint.y, ease(age)));
            add([i], sources[i], end, age * sign * 13, 1, "growth");
            paths.at(-1).alpha =
              day < birth ? 0 : i % 4 === 1 ? 1 - 0.8 * clamp((day - 18) / 12) : 1;
          } else
            add(
              [i],
              sources[i],
              joint,
              m === 5 && hot ? shift * 1.8 : sign * 10 + shift * 5,
              1,
              "leaf",
            );
        });
      const visible = m !== 8 || g.some((i) => day >= ((i * 7) % 23) + 6);
      if (!visible) return;
      if (m !== 7 || !hot) add(g, joint, node, sign * (m === 5 ? 4 : 15), 1.15, "stem");
      add(g, node, root, -sign * (m === 1 ? 22 : 9), 1.1, "trunk");
    });
    if (connect) add([active], root, target, mobile ? 18 : -8, 1.15, "title");
    return paths;
  }
  function move(e) {
    const r = canvas.getBoundingClientRect();
    tx = e ? clamp((e.clientX - r.left) / w) - 0.5 : 0;
    ty = e ? clamp((e.clientY - r.top) / h) - 0.5 : 0;
  }
  const emphasis = (i, focus) => (i === focus ? 1 : domain[i] === domain[focus] ? 0.4 : 0);
  const levels = rows.map((_, i) => emphasis(i, active));
  let lastPaint = started;
  const blendB = rows.map(() => 0);
  function paint(now, focus, accent, dim, picking, second, partnerColor) {
    const t = reduced ? 0 : Math.max(0, now - started) / 1000;
    const morph = reduced || m === 1 || m === 8 ? 1 : ease(clamp(t / (m === 5 ? 0.95 : 0.68)));
    px += ((reduced ? 0 : tx) - px) * 0.12;
    py += ((reduced ? 0 : ty) - py) * 0.12;
    let n = 0;
    const colors = [dim, accent, accent],
      values = colors.map(rgb);
    // Smooth toward the new palette from the currently displayed colour, even on rapid clicks.
    const step = reduced ? 1 : 1 - Math.exp(-(now - lastPaint) / 135);
    lastPaint = now;
    const tintB = rgb(partnerColor);
    const streams =
      m === 1
        ? levels.map((value, i) => {
            const weight = (levels[i] = mix(
              value,
              picking ? Number(i === focus) : emphasis(i, focus),
              step,
            ));
            const amountB = (blendB[i] = mix(blendB[i], Number(picking && i === second), step));
            const tint = values[0].map((v, j) =>
              Math.round(255 * mix(mix(v, values[1][j], weight), tintB[j], amountB)),
            );
            return {
              color: "rgb(" + tint.join(",") + ")",
              opacity:
                mix(0.21, 0.88, Math.max(weight, amountB)) *
                (picking && i !== focus && i !== second ? 0.52 : 1),
            };
          })
        : null;
    const mode = (p) =>
      streams
        ? 0
        : p.kind === "title" || p.members.includes(focus)
          ? 2
          : domain[p.members[0]] === domain[focus] && m !== 1
            ? 1
            : 0;
    function dot(x, y, z, r, a, l) {
      if (gpu) {
        if (n >= buffer.length) return;
        const c = values[l];
        buffer[n++] = x;
        buffer[n++] = y;
        buffer[n++] = z;
        buffer[n++] = r;
        buffer[n++] = c[0];
        buffer[n++] = c[1];
        buffer[n++] = c[2];
        buffer[n++] = a;
      } else {
        if (streams) {
          const margin = Math.min(y - bounds.top, bounds.bottom - y);
          if (margin < 1) return;
          a *= ease(clamp((margin - 1) / 9));
        }
        ctx.globalAlpha = clamp(a);
        ctx.fillRect(x - r / 2, y - r / 2, r, r);
      }
    }
    for (let l = 0; l < 3; l++) {
      ctx.fillStyle = colors[l];
      for (const p of paths) {
        if (mode(p) !== l || p.alpha === 0) continue;
        const style = streams?.[p.members[0]];
        if (style) ctx.fillStyle = style.color;
        const opacity = style?.opacity ?? [gpu ? 0.24 : 0.21, 0.54, 0.88][l];
        const spread = (m === 1 ? 8 : m === 9 ? 5.5 : 3.4) * p.width;
        const fading = (p.alpha ?? 1) * (m === 7 && !l ? 0.36 : 1);
        for (let i = 0; i < p.count + (p.extra || 0); i++) {
          const [s, v, a, b] = dust[(i + p.members[0] * 59) % dust.length];
          const u = (s + t * (0.035 + 0.045 * b)) % 1,
            at = u * N,
            j = Math.floor(at);
          const A = p.points[j],
            B = p.points[j + 1];
          let x = mix(A.x, B.x, at - j),
            y = mix(A.y, B.y, at - j);
          if (p.from && morph < 1) {
            x = mix(p.from[j].x, x, morph);
            y = mix(p.from[j].y, y, morph);
          }
          // Same falloff in pixels on both sides, even for unequal branch lengths.
          const proximity = p.familySize ? ease(clamp(1 - Math.abs(x - p.contactX) / p.radius)) : 0;
          const envelope = Math.sin(u * Math.PI);
          const wave = Math.sin(u * 8 + t * 1.6 + p.members[0]) * (m === 1 ? 5 : 2);
          const glow = streams ? 0 : clamp(1 - Math.abs(x / w - ((t * 0.53) % 1.3)) * 7);
          const z = depth
            ? ((l === 2 ? 0.85 : l === 1 ? 0.2 : -0.72) + (b - 0.5) * 0.45) * envelope
            : 0;
          x += z * px * 12;
          y +=
            z * py * 23 +
            envelope * wave +
            v * spread * (0.35 + envelope + 0.35 * proximity) * (a > 0.8 ? 2 : 0.7);
          const r = (gpu ? (l === 2 ? 2.55 : 2.15) : 1) * (0.65 + a * 0.85 + glow * 0.48);
          const fade =
            p.kind === "tip"
              ? ease(clamp((1 - u) / 0.28))
              : streams && p.kind === "leaf"
                ? ease(clamp(u / 0.28))
                : 1;
          // Lift muted branches more than selected ones. Keep large families from flaring.
          const density = p.familySize
            ? mix(1, (1.15 + 0.76 * (1 - opacity)) / Math.sqrt(p.familySize), proximity)
            : 1;
          const extra = i >= p.count ? proximity : 1;
          dot(
            x,
            y,
            z,
            r * fade,
            opacity * (0.4 + b * 0.55 + glow * 0.36) * fading * fade * density * extra,
            l,
          );
        }
        if (m === 9) {
          const end = p.points[N];
          if (p.kind === "title") continue;
          for (let j = 0; j < 65; j++) {
            const [s, v, a, b] = dust[j];
            dot(
              end.x + v * 13,
              end.y + Math.sin(s * 6.28 + t) * a * 9,
              0,
              gpu ? 2 : 1.2,
              (l ? 0.38 : 0.12) * b,
              l,
            );
          }
        }
      }
    }
    if (m === 6) {
      const score = rows[focus].score / 100;
      const radius = Math.min(w, h) * (0.047 + score * 0.043) * (1 + 0.065 * Math.sin(t * 5));
      for (let i = 0; i < 450 + score * 1250; i++) {
        const [s, v, a, b] = dust[i],
          angle = t * 0.45 + s * 6.283;
        const rr = radius * Math.sqrt(1 - (2 * a - 1) ** 2) * (1 + v * 0.12);
        dot(
          core.x + Math.cos(angle) * rr,
          core.y + Math.sin(angle) * rr,
          0,
          b * 1.6 + 0.5,
          0.22 + b * 0.58,
          2,
        );
      }
    }
    if (gpu) gpu.draw(buffer, n, w, h, d);
  }
  return {
    layout,
    move,
    paint,
    dispose() {
      previous = { paths, key };
      gpu?.el.remove();
    },
  };
}
