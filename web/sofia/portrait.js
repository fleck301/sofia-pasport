import { selection } from "./silhouettes.js";
// Sample an authored luminance map once. Each particle keeps its own depth and phase.
const sources = new Map();
async function luminance(file) {
  const img = new Image();
  img.src = new URL(file, import.meta.url).href;
  await img.decode();
  const map = document.createElement("canvas");
  map.width = map.height = 1024;
  const ctx = map.getContext("2d");
  ctx.drawImage(img, 0, 0, 1024, 1024);
  return ctx.getImageData(0, 0, 1024, 1024).data;
}
// Blend only the diffuse interior grain, fading out before the jaw and hair.
async function withFaceGrain(file, hair) {
  const [base, texture] = await Promise.all([luminance(file), luminance("./geometry/dust.webp")]);
  // Use the broken highlights of the short waves for the side-parted crown.
  // Blend into the longer locks along the temples, above the cheek line.
  for (let y = 0; y < 405; y++) {
    const t = Math.max(0, Math.min(1, (375 - y) / 145));
    for (let x = 0; x < 1024; x++) {
      const dx = (x - 460) / 1024;
      const sx = Math.round(490 + dx * 1090 + 58 * Math.cos(y / 104));
      const sy = Math.round(y * 0.87 + 28 * Math.sin(8 * dx) - 22 * Math.exp(-((dx / 0.12) ** 2)));
      const inside = sx >= 0 && sx < 1024 && sy >= 0;
      const wave = inside ? texture[4 * (1024 * sy + sx)] : 0;
      const root = 458 + 0.24 * y;
      const part = Math.exp(-(((x - root) / 16) ** 2)) * Math.exp(-(((y - 70) / 62) ** 2));
      const i = 4 * (1024 * y + x);
      base[i] += t * t * (3 - 2 * t) * (wave * (1 - 0.82 * part) - base[i]);
    }
  }
  if (hair) {
    // Place tapered locks inside the temples, clear of the ears.
    const locks = [
      [[-1, 0.42, 350]],
      [[1, 0.48, 370]],
      [[-1, 0.57, 415]],
      [
        [1, 0.4, 420],
        [-1, 0.22, 280],
      ],
      [
        [-1, 0.48, 382],
        [1, 0.3, 315],
      ],
      [[1, 0.61, 390]],
      [[-1, 0.34, 455]],
      [[1, 0.37, 450]],
      [
        [-1, 0.52, 360],
        [-1, 0.29, 408],
      ],
      [
        [1, 0.41, 405],
        [-1, 0.39, 378],
      ],
    ][hair - 1];
    for (const [side, bend, tip] of locks) {
      for (let y = 70; y < tip; y++) {
        const t = (y - 70) / (tip - 70);
        const center =
          496 + side * (22 + 101 * Math.sin(t * 1.75) - 60 * bend * Math.sin(t * Math.PI));
        const width = 1.5 + 6 * Math.sin(Math.PI * t);
        for (let x = Math.floor(center - 3 * width); x <= center + 3 * width; x++) {
          const d = (x - center) / width;
          base[4 * (1024 * y + x)] += 37 * Math.exp(-d * d) * Math.sin(Math.PI * t) ** 0.8;
        }
      }
    }
  }
  for (let y = 140; y < 565; y++) {
    for (let x = 330; x < 670; x++) {
      const radius = ((x - 498) / 162) ** 2 + ((y - 352) / 208) ** 2;
      if (radius >= 1) continue;
      const i = 4 * (y * 1024 + x);
      const fade = Math.min(1, (1 - radius) * 2.4);
      base[i] += fade * Math.min(38, texture[i]) * 1.35;
    }
  }
  return base;
}
export function portrait(canvas, person, effect) {
  const host = canvas.parentElement;
  let revision = 0,
    stop;
  async function load() {
    const token = ++revision;
    const compare = new URL(location.href).searchParams.get("look") === "1";
    const id = person.gender === "female" ? (compare && selection()) || 5 : 0;
    const file =
      id === 5
        ? "./geometry/dust-female.webp"
        : id
          ? `./geometry/contrast-${id}.webp`
          : "./geometry/dust.webp";
    const n = Number(new URLSearchParams(location.search).get("hair"));
    const hair = id === 5 && Number.isInteger(n) && n >= 1 && n <= 10 ? n : 0;
    const choice = Number(new URLSearchParams(location.search).get("cut") ?? 31);
    const cut =
      id === 5 && !hair && Number.isInteger(choice) && choice >= 1 && choice <= 31 ? choice : 0;
    const key =
      cut === 31
        ? "./geometry/dust-female-reference.webp"
        : cut === 26
          ? "./geometry/wave26-mark57.webp"
          : cut
            ? "./geometry/wave26-" + cut + ".webp"
            : file + ":" + hair;
    if (!sources.has(key)) {
      if (sources.size >= 3) sources.delete(sources.keys().next().value);
      sources.set(
        key,
        cut ? luminance(key) : id === 5 ? withFaceGrain(file, hair) : luminance(file),
      );
    }
    try {
      const pixels = await sources.get(key);
      if (token !== revision) return;
      host.dataset.cut = String(cut);
      const points = cloud(person.id, pixels, cut === 26 ? 26 : cut ? 0 : id, hair);
      if (!stop) stop = render(canvas, points, effect);
      else host.dispatchEvent(new CustomEvent("cloud", { detail: points }));
      host.dataset.silhouette = String(id);
    } catch (error) {
      sources.delete(key);
      console.error("Sofia portrait", error);
    }
  }
  host.addEventListener("silhouette", load);
  load();
  return () => {
    revision++;
    host.removeEventListener("silhouette", load);
    stop?.();
  };
}
function cloud(seed, pixels, style, haircut) {
  let state = seed * 907 + 17;
  const rnd = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const scatter = () => rnd() + rnd() + rnd() - 1.5;
  const out = new Float32Array(137000 * 6);
  let i = 0;
  while (i < out.length) {
    const u = rnd(),
      v = rnd(),
      l = pixels[4 * (((v * 1024) | 0) * 1024 + ((u * 1024) | 0))] / 255;
    if (rnd() > l * 0.93 + 0.0015) continue;
    const loose = rnd() ** 13,
      offset = loose * 0.24;
    let x = (u - 0.48) * 1.99,
      y = (v - 0.5) * 1.95 + 0.053;
    if (style === 1) {
      // Feather every edge in particle space, keeping the individual grains crisp.
      const crown = Math.max(0, 1 - v * 2.5);
      const neck = Math.exp(-(((v - 0.56) / 0.17) ** 2));
      const spread = (0.034 + 0.093 * rnd() ** 3) * (1 + 0.42 * crown - 0.32 * neck);
      if (Math.abs(x) > 0.32) x += Math.sign(x) * 0.037 * neck;
      const strand = Math.sin(25 * y + 7 * x) + 0.5 * Math.sin(48 * y - 11 * x);
      x += spread * (scatter() + 0.24 * strand);
      y += spread * (0.82 * scatter() + 0.13 * Math.sin(22 * x + 9 * y));
    }
    let opacity = 1;
    if (style === 26) {
      const crownArc = 0.027 + 2.9 * (u - 0.49) ** 2;
      const crown = Math.exp(-(((v - crownArc) / 0.042) ** 2) - ((u - 0.49) / 0.18) ** 4);
      const fringe = (0.006 + 0.18 * rnd() ** 5) * (1 - 0.36 * crown);
      x += fringe * scatter();
      y += fringe * 0.78 * scatter();
      opacity = (0.86 + 0.28 / (1 + Math.exp(-8 * x))) * (1 - 0.7 * fringe);
      opacity *= 1 + 0.12 * crown;
      const temple = Math.exp(
        -(((u - (0.405 - 0.35 * v)) / 0.064) ** 2) - ((v - 0.16) / 0.13) ** 2,
      );
      const shoulder = Math.exp(-(((u - 0.26) / 0.2) ** 4) - ((v - 0.87) / 0.12) ** 4);
      opacity *= (1 + 0.28 * temple) * (1 - 0.32 * shoulder);
      // Break the inner hairline into short locks near the part.
      const dx = u - 0.49;
      const hairline = 0.115 + 2.0 * dx * dx;
      const roots = Math.max(0, 1 - (dx / 0.17) ** 2 - ((v - hairline) / 0.065) ** 2);
      const lock = Math.sin(77 * dx + 14 * v) + 0.42 * Math.sin(139 * dx - 19 * v);
      y += roots * (0.009 * lock + 0.026 * loose);
      x += roots * 0.01 * lock;
      opacity *= 1 - 0.18 * roots * Math.max(0, lock);
      // Feather points from the outer shoulder into the shared portrait margins.
      const shoulderBand = Math.exp(-(((v - 0.79) / 0.105) ** 4));
      const outer = Math.min(1, Math.max(0, (Math.abs(x) - 0.28) / 0.27));
      const haze = shoulderBand * outer * loose ** 0.38;
      x += Math.sign(x) * 0.23 * haze;
      y += 0.075 * haze * Math.sin(2111 * u + 1379 * v);
      opacity *= 1 - 0.53 * haze;
    }
    if (style === 5) {
      // Taper the original waves outside the face, releasing them above the shoulders.
      const t = Math.max(0, Math.min(1, (v - 0.56) / 0.18));
      const hair = 1 - t * t * (3 - 2 * t);
      const dx = u - 0.485;
      // Fold the top contour into a side part. The displacement ends above the temples.
      const top = Math.max(0, 1 - (v / 0.24) ** 2);
      const crest = Math.exp(-(((dx - 0.07) / 0.11) ** 2));
      x += top * (0.052 * crest - 0.035);
      y += top * (0.05 - 0.052 * crest);
      const edge = Math.max(0, Math.abs(dx) - 0.154);
      x -= Math.sign(dx) * edge * (0.79 - 0.42 * top) * hair;
      opacity -= hair * Math.min(0.74, edge * 4.6);
      opacity *= 1 - 0.16 * Math.max(0, 1 - v * 3.5);
      x += hair * (0.1 * dx + 0.012);
      y += hair * (0.115 * v - 0.026);
      // Shape the bust below the jaw, blending smoothly from neck to shoulders.
      const torso = 1 - hair;
      x *= 1 - 0.14 * torso;
      y += 0.075 * torso * Math.min(1, Math.abs(x)) ** 1.6;
      if (haircut) {
        const side = Math.sign(dx);
        const outer = Math.min(1, Math.max(0, (Math.abs(dx) - 0.115) / 0.075));
        const length = Math.min(1, Math.max(0, (v - 0.19) / 0.53));
        const lower = Math.min(1, Math.max(0, (0.77 - v) / 0.08));
        const wave = Math.sin(length * 7);
        const shapes = [
          -0.09 * length,
          -0.14 * Math.sin(length * Math.PI),
          side * 0.19 * length,
          0.1 * Math.sin(length * 11),
          side * 0.13 * Math.sin(length * Math.PI),
          0.12 * length,
          -0.1 * wave,
          side > 0 ? 0.17 * wave : -0.09 * length,
          0.16 * wave,
          0.19 * Math.sin(length * Math.PI) - 0.1 * length,
        ];
        x += side * outer * lower * 0.24 * shapes[haircut - 1];
      }
      const grain = hair * (0.013 + 0.044 * rnd() ** 4) * (0.34 + 0.66 * Math.min(1, v / 0.32));
      x += grain * scatter();
      y += grain * scatter();
      // Feather the outer locks and shoulders using the existing loose grains.
      const rim = Math.min(1, Math.max(0, (Math.abs(x) - 0.23) / 0.34));
      const fringe = rim * Math.pow(loose, 0.36 - 0.16 * torso);
      x += Math.sign(x) * (0.24 + 0.08 * torso) * fringe;
      y += (0.062 + 0.05 * torso) * fringe * Math.sin(u * 1731 + v * 941);
      opacity *= 1 - 0.55 * fringe;
    }
    out[i++] = x + offset * (rnd() - 0.35);
    out[i++] = y + offset * (rnd() - 0.5);
    out[i++] = 0.72 - x * x * 0.7 + loose * (rnd() - 0.5) * 2;
    out[i++] =
      opacity *
      (0.34 + 0.53 * Math.sqrt(l)) *
      (1 - 0.44 * loose) *
      Math.min(1, u * 12, (1 - u) * 12);
    out[i++] = rnd();
    out[i++] = loose;
  }
  return out;
}
function render(canvas, points, effect) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
  });
  let frame,
    shown = false,
    disposed = false,
    dx = 0,
    dy = 0,
    driftX = 0,
    driftY = 0;
  const control = canvas.parentElement;
  const handlers = new AbortController();
  let pulseAt = -10000;
  control.addEventListener(
    "saved",
    () => {
      pulseAt = performance.now();
    },
    { signal: handlers.signal },
  );
  const opts = { passive: true, signal: handlers.signal };
  // Follow the pointer with a short delay. The gap drives the particles
  // in the direction of travel and falls to zero when the pointer stops.
  let pointerX = 0,
    pointerY = 0,
    trailX = 0,
    trailY = 0,
    pullX = 0,
    pullY = 0,
    stir = 0,
    tracking = false;
  let activeUntil = 0;
  function move(e) {
    if (reduce.matches) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.height) return;
    activeUntil = performance.now() + 600;
    pointerX = (2 * (e.clientX - rect.left) - rect.width) / rect.height;
    pointerY = (2 * (e.clientY - rect.top)) / rect.height - 1;
    if (!tracking) {
      trailX = pointerX;
      trailY = pointerY;
      tracking = true;
    }
    dx = (e.clientX / innerWidth - 0.5) * 0.05;
    dy = (e.clientY / innerHeight - 0.5) * 0.036;
  }
  function leave() {
    tracking = false;
    dx = dy = 0;
  }
  window.addEventListener("pointermove", move, opts);
  document.documentElement.addEventListener("pointerleave", leave, opts);
  window.addEventListener("blur", leave, opts);
  window.addEventListener(
    "pointerup",
    (e) => {
      if (e.pointerType !== "mouse") leave();
    },
    opts,
  );
  function smooth(step = 1) {
    const ease = (rate) => 1 - (1 - rate) ** step;
    driftX += (dx - driftX) * ease(0.085);
    driftY += (dy - driftY) * ease(0.085);
    const vx = pointerX - trailX,
      vy = pointerY - trailY;
    trailX += vx * ease(0.19);
    trailY += vy * ease(0.19);
    const gain = tracking ? 0.048 / (0.19 + Math.hypot(vx, vy)) : 0;
    pullX += (vx * gain - pullX) * ease(0.39);
    pullY += (vy * gain - pullY) * ease(0.39);
    // Let the fine grains settle a little later than the directional drift.
    const speed = Math.hypot(pullX, pullY);
    stir += (speed - stir) * ease(speed > stir ? 0.58 : 0.14);
    if (reduce.matches) driftX = driftY = pullX = pullY = stir = 0;
  }
  let aim = 0.45,
    current = 0.45,
    target = [-0.26, -0.54];
  function signal(index = 0, count = 6) {
    aim = 0.12 + (0.76 * (index % count)) / Math.max(1, count - 1);

    if (control.dataset.mode === "2" && control.closest(".l2")) {
      target = [index % 2 ? 0.29 : -0.29, [-0.54, -0.08, 0.51][Math.floor(index / 2) % 3]];
    }
  }
  // Smooth jumps between distant days; preserve exact positions for reduced motion.
  let assembly = null;
  function progress(step) {
    if (effect?.values[0] !== 3) return (assembly = null);
    const to = effect.values[1];
    if (reduce.matches || assembly === null || Math.abs(to - assembly) < 0.0005)
      return (assembly = to);
    return (assembly += (to - assembly) * (1 - 0.72 ** step));
  }
  let redraw = () => {};
  control.addEventListener(
    "cloud",
    (e) => {
      points = e.detail;
      if (gl && gl.canvas === canvas && !gl.isContextLost()) {
        gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
      }
      redraw();
    },
    opts,
  );
  document.addEventListener(
    "click",
    (e) => {
      if (
        !control.dataset.feedback &&
        !reduce.matches &&
        e.target.closest("button") &&
        control.getClientRects().length
      )
        pulseAt = performance.now();
    },
    opts,
  );
  if (control.dataset.signal) signal(...control.dataset.signal.split(",").map(Number));
  control.addEventListener(
    "resonate",
    (e) => {
      signal(...e.detail);
      if (reduce.matches) {
        current = aim;
        redraw();
      }
    },
    opts,
  );
  document.addEventListener(
    "pointerover",
    (e) => {
      const el = e.target.closest(
        ".pick,.branch,.subnav button,.energy button,.step-list button,.route-info,.fact,.entry,.note,.bubble,.pager button,.carousel button",
      );
      if (
        !el ||
        reduce.matches ||
        (e.relatedTarget instanceof Node && el.contains(e.relatedTarget))
      )
        return;
      if (el.matches(".pick")) {
        signal(+el.dataset.val, document.querySelectorAll(".scene .pick").length);
        return;
      }
      if (el.matches(".branch")) {
        signal(+el.dataset.val, 6);
        return;
      }
      const siblings = Array.from(el.parentElement.children);
      signal(siblings.indexOf(el), Math.max(2, siblings.length));
    },
    opts,
  );
  function fallback() {
    const copy = canvas.cloneNode();
    canvas.replaceWith(copy);
    canvas = copy;
    const ctx = copy.getContext("2d");
    let last = -100;
    function paint(ms) {
      if (!shown || disposed) return;
      if (!reduce.matches) frame = requestAnimationFrame(paint);
      if (ms - last < 40) return;
      last = ms;
      const w = copy.clientWidth,
        h = copy.clientHeight;
      if (!w || !h) return;
      if (copy.width !== w || copy.height !== h) {
        copy.width = w;
        copy.height = h;
      }
      ctx.clearRect(0, 0, w, h);
      smooth();
      ctx.fillStyle =
        control.dataset.inverse === "3"
          ? "#24242e"
          : control.dataset.inverse === "2"
            ? "#c1b4ff"
            : Number(control.dataset.inverse)
              ? "#faf9ff"
              : "#7851da";
      const time = reduce.matches ? 0 : ms / 1000;
      current += (aim - current) * 0.11;
      const day = progress(1);
      for (let i = 0; i < points.length; i += 36) {
        const x = points[i],
          y = points[i + 1],
          seed = points[i + 4],
          phase = time * 1.4 + seed * 75;
        const spread =
          day === null ? 0 : (1 - day) * (0.006 + 0.18 * ((seed * 1227.47) % 1) ** 2.6);
        const depth = 0.12 + seed * 0.32 + points[i + 5] * 0.52;
        const weight = Math.exp(-4 * ((x - trailX) ** 2 + (y - trailY) ** 2));
        const drag = weight * (0.23 + seed * 0.85);
        const shake = weight * weight * stir * (0.48 + seed * 0.85);
        const jitter = 0.004 + points[i + 5] * 0.07;
        ctx.globalAlpha = Math.min(
          1,
          points[i + 3] *
            (0.64 +
              0.25 * Math.cos(phase) +
              (day === null ? 0.4 * Math.exp(-(((x * 0.5 + 0.5 - current) * 5) ** 2)) : 0.3 * day)),
        );
        const size = Math.max(1, (h / 350) * (0.8 + seed ** 4 * 1.35));
        ctx.fillRect(
          w / 2 +
            ((x +
              spread * Math.cos(seed * 859) +
              shake * Math.sin(phase + time * 7) +
              drag * pullX +
              driftX * depth +
              Math.sin(phase) * jitter) *
              h) /
              2,
          ((1 +
            y +
            0.78 * spread * Math.sin(seed * 859) +
            shake * Math.cos(phase * 1.4 + time * 5) +
            drag * pullY +
            driftY * depth +
            Math.cos(phase * 0.85) * jitter) *
            h) /
            2,
          size,
          size,
        );
      }
    }
    function repaint() {
      cancelAnimationFrame(frame);
      last = -100;
      paint(performance.now());
    }
    redraw = repaint;
    const observer = new IntersectionObserver(([entry]) => {
      shown = entry.isIntersecting;
      repaint();
    });
    const resize = new ResizeObserver(repaint);
    observer.observe(copy);
    resize.observe(copy);
    reduce.addEventListener("change", repaint);
    return () => {
      disposed = true;
      handlers.abort();
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      reduce.removeEventListener("change", repaint);
    };
  }
  if (!gl) return fallback();
  const program = gl.createProgram();
  function add(type, source) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    gl.attachShader(program, sh);
    gl.deleteShader(sh);
  }
  add(
    gl.VERTEX_SHADER,
    `attribute vec3 pos,detail;
uniform float pulseAge,time,ratio,scale,focus,mode,contrast,stir,fadeShoulders;
uniform vec2 shift,target,trail,pull;
${effect ? "uniform vec4 scene;" : ""}
varying vec4 tint;
void main(){
 float seed=detail.y*93.7;
 float loose=detail.z;
 vec2 p=pos.xy;
 float zone=clamp(.5+pos.y*.41,0.,1.);
 float band=exp(-pow(abs(zone-focus)*7.,2.));
 float flow=time*(1.1+loose)+seed;
 float flutter=.0014+loose*.069;
 p+=vec2(sin(flow+pos.y*6.),cos(flow*.87+pos.x*3.))*flutter;
 p.x+=.013*sin(5.*pos.y+time*.94+pos.z*.5)*(.41+loose);
 p.y+=.009*cos(6.*pos.x+time*.91+loose);
 p+=shift*(.12+detail.y*.32+loose*.52);
 float thread=sin(pos.y*93.+time*1.65+sin(pos.x*6.+time)*1.9);
 float drift=sin(time*.95+pos.y*7.);
 float light=.96,grain=1.;
 vec3 color=mix(vec3(.25,.14,.65),vec3(.69,.57,1.),clamp(.52+.35*pos.x+.2*sin(seed)+loose*.21,0.,1.));
 if(contrast>.5)color=vec3(.98,.977,.966);
 if(mode==1.){
   if(contrast>2.5) color=vec3(.02,.023,.034);
   else if(contrast>1.5){
     float hue=smoothstep(-.55,.72,pos.x+.28*pos.y+.14*sin(seed));
     color=mix(vec3(.34,.75,1.),vec3(.74,.57,1.),hue);
     color=mix(color,vec3(1.,.82,.95),smoothstep(.32,.78,pos.x-.28*pos.y));
   }
   float split=step(0.,pos.x);
   light=(.7+.55*split)*(.74+.26*pos.z+.21*sin(pos.y*9.+time));
   grain=.82+.23*split;
   p.x+=.23*loose*max(0.,pos.x+.13)*sin(flow*.45);
 }
 if(mode==2.){
   vec2 d=target-p;
   band=exp(-dot(d,d)*10.);
   light=.53+band*1.56+.28*sin(p.y*17.+time);
   p+=band*(.22*d+.041*vec2(sin(flow*.6),cos(flow*.6)));
   color=mix(vec3(.81,.87,.74),vec3(.95,1.,.77),band);
 }
 if(mode==3.){
   if(contrast>2.5) color=vec3(.14,.14,.18);
   float side=1.-smoothstep(-.24,.38,pos.x);
   light=(.39+1.48*side)*(.73+.32*pos.z+pow(abs(thread),8.)*.91);
   p.x+=.17*loose*max(0.,p.x);
   grain=.86;
 }
 if(mode==4.){
    float layer=p.y+.042*cos(p.x*7.+time*.9)+.03*pos.z;
    p.y+=.62*(floor(layer*34.+.5)/34.-layer);
    light=.36+1.02*pow(abs(sin(layer*106.81+time)),5.);
    p.x+=.21*loose*drift;
 }
 if(mode==5.){
   float stripe=floor(p.x*52.+.5)/52.;
   p.x=mix(p.x,stripe,.83);
   p.y+=.04*sin(18.*stripe+time*2.)*(1.+band);
   color=mix(vec3(.32,.54,.98),vec3(.42,1.,1.),band);
   light=.54+.9*band+.24*cos(stripe*44.+time*1.4);
 }
 if(mode==6.){
   p.x+=.12*loose*cos(7.*p.y+time);
   color=mix(vec3(.30,.24,.51),vec3(.87,.69,.99),.5+.43*sin(p.y*5.+time));
   light=.82+.22*pos.z;
 }
 if(mode==7.){
   color=mix(vec3(.32,.46,.37),vec3(.75,1.,.43),band);
   light=.7+1.22*band+.13*thread;
   p.x+=.022*thread;
 }
 if(mode==8.){
    p.x+=.26*loose*max(0.,.4+p.x)*sin(flow*.34);
    light=.91+.59*pos.z+.12*sin(4.*p.x+time);
    grain=1.28;
 }
 if(mode==9.){
    p.x+=.24*loose*sin(3.*p.y+time*.76);
    p.y+=.1*loose*cos(5.*p.x+time*.52);
    color=mix(vec3(.48,.16,.27),vec3(.99,.48,.32),.5+.46*sin(p.x*3.+time*.54));
    light=.67+.28*pos.z;
 }
 if(mode==10.){
    p+=vec2(.092*sin(flow+time),.12*cos(flow))*loose;
    color=mix(vec3(.57,.42,1.),vec3(1.,.78,.96),.5+.43*cos(time*.74+p.y*4.+pos.z));
    light=.65+.31*sin(time*1.4+pos.y*4.)+.4*band;
 }
 ${effect?.shader || ""}
 vec2 delta=p-trail;
 float weight=exp(-4.*dot(delta,delta));
 float phase=seed+time*(6.+detail.y*5.);
 vec2 shake=vec2(sin(phase+p.y*11.),cos(phase*.81+seed+p.x*13.));
 p+=weight*pull*(.23+.85*detail.y);
 p+=weight*weight*stir*(.48+.85*detail.y)*shake;
 float flightFade=1.;
 if(fadeShoulders>.5 && mode==3. && pos.x>.1 && pos.y<.12 && detail.y>.84){
   float launch=smoothstep(.1,.37,pos.x)*(1.-smoothstep(-.16,.12,pos.y));
   float flight=fract(time*.14+detail.y*87.+loose*13.);
   p.x+=launch*flight*(.24+.45*detail.z+.15*detail.y);
   p.y+=launch*flight*(.08*sin(seed)+.04*sin(flight*5.+pos.y*14.));
   flightFade=1.-launch*smoothstep(.32,1.,flight);
 }
 gl_Position=vec4(p.x*ratio,-p.y,0.,1.);
 gl_PointSize=max(1.,scale*grain*(.73+1.66*pow(detail.y,7.)+loose*.95+band*.22));
 float opacity=detail.x*(.82+.23*sin(flow))*(.81+band*.44)*light;
 float outer=smoothstep(.27,.65,abs(pos.x))*smoothstep(.33,.60,pos.y);
 opacity*=1.-fadeShoulders*outer*smoothstep(.86,.96,detail.y)*(.5+.5*sin(time*1.45+seed));
 float wave=(p.y+1.-pulseAge*1.7)*9.;
 float pulse=exp(-wave*wave)*(1.-smoothstep(-.65,1.,p.y));
 color=mix(color,vec3(.77,.52,.96),pulse*.85);
 opacity*=1.+pulse*.28;
 tint=vec4(color,min(1.,opacity*flightFade));
}
`,
  );
  add(
    gl.FRAGMENT_SHADER,
    `precision mediump float;varying vec4 tint;
  void main(){float a=tint.a*(1.-smoothstep(.12,.5,length(gl_PointCoord-.5)));gl_FragColor=vec4(tint.rgb*a,a);}`,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (effect) console.error(gl.getProgramInfoLog(program));
    return fallback();
  }
  gl.useProgram(program);
  const scene = effect && gl.getUniformLocation(program, "scene");
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  for (const [i, key] of ["pos", "detail"].entries()) {
    const loc = gl.getAttribLocation(program, key);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 24, i * 12);
  }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const loc = Object.fromEntries(
    [
      "time",
      "ratio",
      "scale",
      "trail",
      "pull",
      "stir",
      "shift",
      "focus",
      "mode",
      "contrast",
      "fadeShoulders",
      "pulseAge",
      "target",
    ].map((k) => [k, gl.getUniformLocation(program, k)]),
  );
  let last = -100;
  function draw(ms) {
    if (!shown || disposed) return;
    if (!reduce.matches) frame = requestAnimationFrame(draw);
    const interactive =
      ms < activeUntil && (control.dataset.mode === "1" || control.dataset.mode === "3");
    if (!reduce.matches && ms - last < (interactive ? 15 : 31)) return;
    const step = Math.min(1, (ms - last) * 0.03);
    last = ms;
    const d = Math.min(
        devicePixelRatio,
        1.75,
        Math.sqrt(2100000 / (canvas.clientWidth * canvas.clientHeight)),
      ),
      w = Math.round(canvas.clientWidth * d),
      h = Math.round(canvas.clientHeight * d);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    const day = progress(step);
    gl.uniform1f(loc.pulseAge, reduce.matches || day !== null ? 10 : (ms - pulseAt) / 1000);
    if (scene) {
      if (day === null) gl.uniform4fv(scene, effect.values);
      else gl.uniform4f(scene, 3, day, 0, 0);
    }
    gl.uniform1f(loc.time, reduce.matches ? 0 : ms / 1000);
    smooth(step);
    gl.uniform1f(loc.ratio, h / w);
    current += (aim - current) * 0.08;
    gl.uniform1f(loc.focus, current);
    gl.uniform1f(loc.fadeShoulders, control.dataset.cut === "26" ? 1 : 0);
    gl.uniform1f(loc.mode, Number(control.dataset.mode) || 0);
    gl.uniform1f(loc.contrast, Number(control.dataset.inverse) || 0);
    gl.uniform1f(loc.scale, Math.max(h / 530, d * 0.68));

    gl.uniform2f(loc.target, ...target);
    gl.uniform2f(loc.shift, driftX, driftY);
    gl.uniform2f(loc.trail, trailX, trailY);
    gl.uniform2f(loc.pull, pullX, pullY);
    gl.uniform1f(loc.stir, stir);
    gl.drawArrays(gl.POINTS, 0, points.length / 6);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    last = -100;
    draw(performance.now());
  }
  redraw = refresh;
  const obs = new IntersectionObserver(([e]) => {
    shown = e.isIntersecting;
    refresh();
  });
  const size = new ResizeObserver(refresh);
  obs.observe(canvas);
  size.observe(canvas);
  reduce.addEventListener("change", refresh);
  return () => {
    disposed = true;
    handlers.abort();
    obs.disconnect();
    size.disconnect();
    reduce.removeEventListener("change", refresh);
    cancelAnimationFrame(frame);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
}
