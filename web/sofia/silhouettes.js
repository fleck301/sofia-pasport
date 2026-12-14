export const silhouettes = [
  "Прямые волосы",
  "За ушами",
  "Низкий хвост",
  "Короткое каре",
  "Косой пробор",
  "Гладкий контур",
  "Прямая чёлка",
  "Короткая стрижка",
  "Тонкая коса",
  "Две пряди",
];
export function selection() {
  const n = Number(new URL(location.href).searchParams.get("silhouette"));
  return Number.isInteger(n) && n >= 1 && n <= silhouettes.length ? n : 0;
}
