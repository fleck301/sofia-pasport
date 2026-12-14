export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
export function radar(p) {
  const xy = (i, v) =>
    [130 + Math.sin((i * Math.PI) / 3) * v, 130 - Math.cos((i * Math.PI) / 3) * v].join(",");
  const ring = (s) => s.map((v, i) => xy(i, v)).join(" ");
  return `<svg viewBox="0 0 260 260" role="img" aria-label="Карта предпочтений">${[25, 50, 75, 100].map((v) => `<polygon points="${ring(p.scores.map(() => v))}" fill="none" stroke="currentColor" opacity=".18"/>`).join("")}<polygon points="${ring(p.scores)}" fill="#9b83ff55" stroke="#9478ff" stroke-width="2.5"/>${p.scores.map((v, i) => `<circle cx="${xy(i, v).split(",")[0]}" cy="${xy(i, v).split(",")[1]}" r="4" fill="#b590ff"/><text transform="translate(${xy(i, 118)})" y="5" text-anchor="middle" fill="currentColor" font-size="14">${v}</text>`).join("")}</svg>`;
}
export function bloom(p, n = 0) {
  let lines = "";
  for (let i = 0; i < 86; i++) {
    let a = i / 85,
      r = p.scores[i % 6] || 65;
    lines += `<ellipse rx="${101 + 35 * Math.sin(a * 7 + n / 5) + r / 5}" ry="${170 - 53 * Math.cos(a * 5 + n / 6)}" cx="250" cy="250" fill="none" stroke="hsl(${188 + a * 142} 86% 69%)" stroke-width=".95" transform="rotate(${a * 206 + n * 4} 250 250) translate(${a * 52 - 26} 0)"/>`;
  }
  return `<svg class="bloom" viewBox="0 0 500 500" aria-hidden="true">${lines}</svg>`;
}
export function slide(p, s) {
  let dark = s.n === 1 || s.n % 6 === 0;
  return `<section class="slide ${dark ? "night" : ""}"><header>✦ &nbsp; SOFIA AI　 /　 ${esc(s.chapter)} <span>${esc(p.name)}</span></header><div class="copy"><h1>${esc(s.title)}</h1><p>${esc(s.body)}</p><aside>${esc(s.tip)}</aside></div><div class="art">${graphic(p, s)}</div><footer>Sofia Pasport　 ·　 Демо-профиль <span>${s.n}　 /　 ${p.pages.length}</span></footer></section>`;
}
export const deckCSS = `.paper{container-type:inline-size;width:100%;font-family:Arial,sans-serif}.slide,.slide *{box-sizing:border-box}.slide{height:56.25cqw;width:100%;position:relative;background:linear-gradient(120deg,#fafaff 40%,#e4e2ff);color:#231e45;overflow:hidden;break-after:page}.slide:last-child{break-after:auto}.slide.night{background:radial-gradient(circle at 78% 40%,#47357d,#191934 49%,#11152e);color:white}.slide header,.slide footer{display:flex;justify-content:space-between;position:absolute;inset:4cqw 5cqw auto;font-size:1.34cqw;letter-spacing:.04em}.slide footer{inset:auto 5cqw 3cqw;opacity:.72}.slide .copy{position:absolute;left:5cqw;width:53cqw;top:50%;transform:translateY(-50%)}.slide h1{font-size:3.8cqw;letter-spacing:-.04em;line-height:1.08;margin:0}.slide p{font-size:2cqw;line-height:1.35;margin:2.5cqw 0}.slide aside{padding-left:1.5cqw;border-left:.3cqw solid #a880ff;font-size:1.55cqw;line-height:1.4}.slide .art{position:absolute;inset:8cqw 4cqw 8cqw auto;width:35cqw;text-align:center;display:grid;align-content:center;justify-items:center;font-size:1.22cqw;line-height:1.8}.slide .art svg{width:100%;display:block}.slide .art svg:not(.bloom){width:82%}.slide:not(.night) .bloom{opacity:1}.slide strong{position:absolute;inset:0;display:grid;place-items:center;font-size:8cqw}.slide .bloom{transform:scale(1.15)}`;
export function graphic(p, s) {
  const n = s.n;
  if (s.chart) {
    const c = s.chart;
    return (
      '<svg viewBox="0 0 400 420">' +
      c.values
        .map((v, i) => {
          const name = (c.left ? c.left[i] + " → " : "") + c.labels[i];
          return `<g transform="translate(6 ${26 + i * 50})"><text font-size="16" fill="currentColor">${esc(name)}</text><text x="385" text-anchor="end" fill="currentColor" font-size="16">${v}</text><rect y="9" width="385" height="5" fill="currentColor" opacity=".15"/><rect y="9" width="${v * 3.85}" height="5" fill="#a482ed"/></g>`;
        })
        .join("") +
      "</svg>"
    );
  }
  if (n === 6)
    return radar(p) + `<div>${p.axes.map((x, i) => esc(x) + " " + p.scores[i]).join("　")}</div>`;
  if (n >= 7 && n <= 18) {
    let active = Math.floor((n - 7) / 2);
    return `<svg viewBox="0 0 380 340">${p.axes.map((v, i) => `<g transform="translate(12 ${30 + i * 54})" opacity="${i === active ? 1 : 0.55}"><text font-size="17" fill="currentColor">${esc(v)}</text><text x="352" text-anchor="end" fill="currentColor" font-weight="bold" font-size="17">${p.scores[i]}</text><rect y="11" width="352" height="9" rx="5" fill="currentColor" opacity=".12"/><rect y="11" width="${p.scores[i] * 3.52}" height="9" rx="5" fill="${i === active ? "#9968ff" : "#899bdd"}"/></g>`).join("")}</svg>`;
  }
  if (n >= 19 && n <= 24) {
    const k = Math.floor((n - 19) / 2);
    return `<svg viewBox="0 0 380 380">${p.tags.map((v, i) => `<circle cx="${[190, 112, 268][i]}" cy="${[119, 246, 246][i]}" r="110" fill="${["#7866ff", "#36b0d8", "#da76ba"][i]}" fill-opacity="${k === i ? 0.55 : 0.19}"/>`).join("")}${p.tags.map((v, i) => `<text text-anchor="middle" x="${[190, 98, 282][i]}" y="${[93, 267, 267][i]}" font-size="${Math.min(17, (158 / v.length) * 1.6)}" fill="currentColor">${esc(v)}</text>`).join("")}</svg>`;
  }
  if (n >= 25 && n <= 42) {
    let k = (n - 25) % 6;
    return `<svg viewBox="0 0 380 380"><circle cx="190" cy="190" r="153" fill="none" stroke="currentColor" stroke-opacity=".12" stroke-width="20"/><circle cx="190" cy="190" r="153" fill="none" stroke="#9679ff" stroke-width="20" stroke-linecap="round" stroke-dasharray="${(k + 1) * 160} 980" transform="rotate(-90 190 190)"/><text fill="currentColor" x="190" y="189" text-anchor="middle" font-size="74" font-weight="bold">0${k + 1}</text><text fill="currentColor" x="190" y="227" text-anchor="middle" font-size="18">${["Знакомство", "Задачи", "Проба", "Разговор", "Портфолио", "Выбор"][k]}</text></svg>`;
  }
  if (n >= 49 && n <= 54) {
    return `<svg viewBox="0 0 380 340">${[1, 3, 7, 14, 21, 30].map((v, i) => `<g transform="translate(${(i % 3) * 123 + 8},${Math.floor(i / 3) * 140 + 32})"><rect width="112" height="126" rx="19" fill="#9373ff" fill-opacity="${n === 49 + i ? 1 : 0.14}"/><text x="56" y="39" text-anchor="middle" fill="${n === 49 + i ? "white" : "currentColor"}" font-size="16">День</text><text x="56" y="92" fill="${n === 49 + i ? "white" : "currentColor"}" text-anchor="middle" font-weight="bold" font-size="44">${v}</text></g>`).join("")}</svg>`;
  }
  return bloom(p, n);
}
