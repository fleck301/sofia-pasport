import { mentorNotes } from "./mentor.js?v=2";
import { openMentor } from "./dialogues.js?v=4";
import { esc as h } from "./deck.js";
import { roleChoice, writeAction } from "./memory.js?v=7";

const num = (i) => String(i + 1).padStart(2, "0");
const label = (text) => '<div class="kicker">' + h(text) + "</div>";
const icon =
  '<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M16 5V1m0 4h-4m4 0a7 7 0 1 0 .4 9"/></svg>';
export function adviceScreen(api, left, right, state, compose) {
  const { p, roles } = api;
  const storage = api.key("tips");
  const prefs = JSON.parse(sessionStorage.getItem(storage) || "{}");
  const remember = () => sessionStorage.setItem(storage, JSON.stringify(prefs));
  const mentor = prefs.page === "mentor";
  const chosen = roles.findIndex((r) => r.key === prefs.key);
  const index = chosen >= 0 ? chosen : api.selected;
  const role = roles[index],
    plan = p.practice[role.key];
  const done = plan.steps.filter((s) => s.result).length;
  const next = plan.steps.findIndex((s) => !s.result);
  const step = prefs.step ?? (next < 0 ? 2 : next);
  const task = plan.steps[step];
  const result = p.facts.find((f) => f.id === task.result);
  const expired = p.subscription.status === "expired";
  const ctrl = new AbortController(),
    opts = { signal: ctrl.signal };
  let selector;
  function navigate(page, key = role.key, which = null) {
    Object.assign(prefs, { page, key, step: which });
    remember();
    api.render();
  }
  function changeRole(i) {
    if (api.busy()) return;
    api.choose(i);
    navigate("plan", roles[i].key);
  }
  left.innerHTML =
    label("Сопровождение") +
    "<h1>Советы</h1>" +
    '<div class="adviceTabs"><button data-advice="plan" aria-pressed="' +
    !mentor +
    '">План Sofia</button>' +
    '<button data-advice="mentor" aria-pressed="' +
    mentor +
    '">Ментор' +
    (!mentor && p.mentor_note_unread
      ? '<span class="unread">' + p.mentor_note_unread + "</span>"
      : "") +
    "</button></div>";
  if (!mentor) {
    state(7, done / 3);
    left.insertAdjacentHTML(
      "beforeend",
      '<div class="roleChoice planChoice"></div>' +
        '<div class="planSteps">' +
        plan.steps
          .map(
            (s, i) =>
              '<button class="item" data-step="' +
              i +
              '" aria-pressed="' +
              (step === i) +
              '"><b>' +
              num(i) +
              "</b><span>" +
              h(s.title) +
              "</span>" +
              (s.result
                ? '<svg width="16" height="16" viewBox="0 0 18 18" aria-label="Готово" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m2 9 4 4L16 3"/></svg>'
                : "") +
              "</button>",
          )
          .join("") +
        "</div>" +
        (expired
          ? ""
          : '<div class="actions"><button id="refreshPlan">' +
            icon +
            (done === 3 ? "Следующий план" : "Обновить план") +
            "</button></div>"),
    );
    selector = roleChoice(left.querySelector(".planChoice"), roles, index, changeRole);
    const source =
      plan.provider === "Паспорт"
        ? "По вашему паспорту"
        : plan.provider === "Опыт"
          ? "С учётом вашей практики"
          : plan.provider;
    const fact = api.evidence(role).find((f) => f.id > 0 && !f.assignment);
    const context =
      fact && plan.provider === "Паспорт"
        ? '<p class="muted">Учесть последнюю запись можно при обновлении плана.</p>'
        : "";
    right.innerHTML =
      '<div class="planDetail">' +
      label(source + " · Шаг " + num(step) + " / 03") +
      "<h2>" +
      h(task.title) +
      "</h2><p>" +
      h(task.task) +
      "</p>" +
      (result
        ? label("Ваш результат") + '<p class="outcome">' + h(result.text) + "</p>"
        : label("Как проверить") + "<p>" + h(task.check) + "</p>") +
      '<div class="planProgress" aria-label="Выполнено шагов: ' +
      done +
      ' из 3">' +
      plan.steps.map((s) => '<i class="' + (s.result ? "filled" : "") + '"></i>').join("") +
      "</div>" +
      '<div class="actions planActions">' +
      writeAction(result ? "Изменить результат" : "Записать результат", "result") +
      (expired ? "" : '<button class="link" id="discussTask">Обсудить с Sofia ↗</button>') +
      (result && !expired
        ? '<button class="link" id="reviewRequest">Попросить ментора о разборе ↗</button>'
        : "") +
      "</div>" +
      (result ? "" : context) +
      "</div>";
  } else {
    state(8, p.mentor_note_unread ? 1 : 0);
    const dispose = mentorNotes(api, left, right);
    ctrl.signal.addEventListener("abort", dispose, { once: true });
  }
  const click = async (e) => {
    const b = e.target.closest("button");
    if (!b || api.busy()) return;
    const d = b.dataset;
    if (d.advice) return navigate(d.advice);
    if (d.step != null) return navigate("plan", role.key, +d.step);
    switch (b.id) {
      case "recordOutcome":
        prefs.key = role.key;
        prefs.step = step;
        remember();
        return api.record(result ? "edit" : "new", result?.id || 0, {
          role: index,
          category: "Опыт",
          assignment: task.title,
          step: result ? undefined : step,
        });
      case "discussTask":
        return compose(
          "Мой шаг по профессии «" +
            role.role +
            "» — «" +
            task.title +
            "». " +
            (result
              ? "Как развить мой результат по этому заданию?"
              : "Помоги подобрать следующий шаг с учётом моего опыта.") +
            " Обнови план.",
          [role.key],
          "practice",
        );
      case "reviewRequest":
        prefs.mentorKey = role.key;
        prefs.ref = result.id;
        remember();
        return openMentor(api);
      case "refreshPlan": {
        if (
          p.cloud_plans &&
          !confirm(
            "Передать в OpenAI название профессии, учебную задачу, оценки интересов и этап практики для нового плана?",
          )
        )
          return;
        b.disabled = true;
        b.textContent = "Sofia готовит план…";
        await api.save(
          { kind: "plan_update", role_key: role.key, allow_cloud: p.cloud_plans },
          "tips",
          role,
          false,
          () => {
            prefs.step = null;
            prefs.key = role.key;
            remember();
          },
        );
        if (b.isConnected) {
          b.disabled = false;
          b.textContent = "Попробовать ещё раз";
        }
      }
    }
  };
  left.addEventListener("click", click, opts);
  right.addEventListener("click", click, opts);
  return () => {
    ctrl.abort();
    selector?.close();
  };
}
