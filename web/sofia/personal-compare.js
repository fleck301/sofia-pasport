import { comparisonFor, axes, toTen } from "./comparison-guide.js?v=6";
import { esc as h } from "./deck.js";
const link = document.createElement("link");
link.rel = "stylesheet";
link.href = new URL("./personal-compare.css?v=17", import.meta.url);
document.head.append(link);

const criteria = [
  "Ваше преимущество",
  "Что может быть сложно",
  "Связь с вашей целью",
  "Что предстоит освоить",
  "За что вы отвечаете",
  "Как оценивают результат",
];
const tabs = ["Для меня", "Условия работы"];
export function question(a, b, t) {
  const topic = t
    ? "Чем различаются ритм работы, срочность задач и общение? В каком режиме мне будет комфортнее и почему?"
    : "Какой выбор лучше согласуется с моими целями? Что я приобрету и чем придётся пожертвовать в каждом случае?";
  return "Сравни профессии «" + a.role + "» и «" + b.role + "». " + topic;
}
export function panel(rows, first, second, tab, p) {
  const pair = [first, second].map((id) => rows.find((r) => r.index === id));

  const numbers = pair.map((r) => String(rows.indexOf(r) + 1).padStart(2, "0"));
  const name = (i) => "<b>" + numbers[i] + "</b>" + h(pair[i].role);
  const data = pair.map((r, i) => comparisonFor(r, pair[1 - i], p));
  const axis = (label, j) => {
    const values = [data[0][6][j], data[1][6][j], p.survey[6].answers[j]];
    const lines = values
      .map((rating, i) => {
        const level = toTen(rating);
        const title = i === 2 ? "Вы" : numbers[i];
        const source = i === 2 ? p.survey[6].questions[j] : pair[i].role;
        return (
          '<div class="pcMeasure" title="' +
          h(source) +
          '"><span>' +
          title +
          '</span><i style="--level:' +
          level +
          '"></i><b>' +
          level +
          "/10</b></div>"
        );
      })
      .join("");
    return '<div class="pcAxis">' + label + lines + "</div>";
  };
  const sections = criteria
    .map(
      (title, j) =>
        '<details name="pcCriteria" data-point="' +
        j +
        '"' +
        (j === 0 ? " open" : "") +
        "><summary>" +
        title +
        "</summary>" +
        pair
          .map(
            (r, i) =>
              '<div class="pcAnswer"><div class="pcName">' +
              name(i) +
              "</div>" +
              h(data[i][j]) +
              "</div>",
          )
          .join("") +
        "</details>",
    )
    .join("");
  const conditions =
    '<div class="pcNames">' +
    pair.map((r, i) => '<div class="pcName">' + name(i) + "</div>").join("") +
    '<div class="pcName"><b>Вы</b>Ваше предпочтение</div></div>' +
    axes.map(axis).join("");
  return (
    '<div class="pc"><div class="pairHead"><h2>Сравнение</h2></div>' +
    '<div class="pcTabs">' +
    tabs
      .map(
        (t, i) =>
          '<button data-do="reviewTab:' +
          i +
          '" aria-pressed="' +
          (i === tab) +
          '">' +
          t +
          "</button>",
      )
      .join("") +
    "</div>" +
    '<div class="pcPages">' +
    [sections, conditions]
      .map(
        (content, i) =>
          '<div class="pcPage"' + (tab === i ? "" : " hidden") + ">" + content + "</div>",
      )
      .join("") +
    "</div></div>"
  );
}
