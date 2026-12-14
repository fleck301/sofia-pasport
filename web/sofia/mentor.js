import { apiFetch } from "./api-fetch.js";
import { esc as h } from "./deck.js";
import { roleChoice } from "./memory.js?v=7";
import { composer, bindComposer } from "./composer.js";
const label = (text) => '<div class="kicker">' + h(text) + "</div>";
const date = (iso) =>
  new Date(iso).toLocaleString("ru", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
export function notice(p) {
  for (const [view, n] of [
    ["tips", p.mentor_note_unread],
    ["chat", p.mentor_chat_unread],
  ]) {
    const link = document.querySelector('nav [href="#' + view + '"]');
    link.querySelector(".unread")?.remove();
    if (n)
      link.insertAdjacentHTML(
        "beforeend",
        '<span class="unread" aria-label="Новых: ' + n + '">' + n + "</span>",
      );
  }
}

function readWhenVisible(p, last, root, indicator) {
  if (!last) return () => {};
  const field = last.observation ? "mentor_note_unread" : "mentor_chat_unread";
  async function read() {
    if (!p[field] || document.hidden || !root.isConnected) return;
    try {
      const res = await apiFetch("/api/sofia/person/" + p.id + "/mentor-read/" + last.id, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!res.ok) return;
      p[field] = 0;
      if (root.isConnected) {
        notice(p);
        document.querySelector(indicator)?.remove();
      }
      dispose();
    } catch {
      /* Retry when the tab becomes visible. */
    }
  }
  const dispose = () => document.removeEventListener("visibilitychange", read);
  if (p[field]) {
    document.addEventListener("visibilitychange", read);
    read();
  }
  return dispose;
}

export function mentorNotes(api, left, right) {
  const { p, roles } = api;
  const notes = p.letters.filter((m) => m.observation);
  right.replaceChildren();
  const cards = notes
    .map((m) => {
      const saved = p.facts.some((f) => f.mentor_ref === m.id);
      return (
        "<article><small>" +
        h(date(m.at)) +
        "</small>" +
        (m.role ? "<strong>" + h(m.role) + "</strong>" : "") +
        "<p>" +
        h(m.text) +
        "</p>" +
        (saved
          ? '<a class="link" href="#about">В моей истории ↗</a>'
          : '<button class="link" data-mentor-note="' + m.id + '">Добавить в паспорт ↗</button>') +
        "</article>"
      );
    })
    .join("");
  left.insertAdjacentHTML(
    "beforeend",
    '<div id="mentorNotes">' +
      label("Заметки к паспорту") +
      (cards || '<p class="muted">Ментор пока не оставил заметок.</p>') +
      "</div>",
  );
  const root = left.querySelector("#mentorNotes");
  root.onclick = (e) => {
    const id = e.target.closest("[data-mentor-note]")?.dataset.mentorNote;
    const note = notes.find((m) => m.id === +id);
    if (!note || api.busy()) return;
    api.record("new", note.id, {
      title: "Заметка ментора",
      draft: note.text,
      category: "О себе",
      role: roles.findIndex((r) => r.key === note.role_key),
    });
  };
  return readWhenVisible(p, notes[0], root, '[data-advice="mentor"] .unread');
}

function mentorEntry(p, m) {
  const mine = m.kind === "mentor_reply";
  const result = p.facts.find((f) => f.id === m.ref && f.assignment);
  const tag = mine ? "Вы" : "Ментор";
  const response = ["Попробую", "Выполнено", "Не подходит"]
    .map(
      (x) =>
        '<button data-response="' +
        m.id +
        '" aria-pressed="' +
        (m.reaction === x) +
        '">' +
        x +
        "</button>",
    )
    .join("");
  return (
    "<article><small>" +
    tag +
    " · " +
    h(date(m.at)) +
    "</small>" +
    (m.role ? "<strong>" + h(m.role) + "</strong>" : "") +
    (result ? "<blockquote>" + h(result.text) + "</blockquote>" : "") +
    "<p>" +
    h(m.text) +
    "</p>" +
    (mine ? "" : '<div class="replyOptions">' + response + "</div>") +
    "</article>"
  );
}

export function mentorPanel(api, right) {
  const { p, roles } = api;
  const storage = api.key("tips");
  const prefs = JSON.parse(sessionStorage.getItem(storage) || "{}");
  const remember = () => sessionStorage.setItem(storage, JSON.stringify(prefs));
  const expired = p.subscription.status === "expired";
  const letters = p.letters.filter((m) => !m.observation);
  const messages = [...letters, ...p.mentor_replies].sort((a, b) => a.id - b.id);
  const last = letters[0];
  const attached = p.facts.find((f) => f.id === prefs.ref && f.assignment);
  const draftKey = api.key("mentor-draft" + (attached ? "-" + attached.id : ""));
  const related = attached ? api.source(attached) : (prefs.mentorKey ?? last?.role_key ?? "");
  const selected = roles.findIndex((r) => r.key === related);
  right.innerHTML =
    label("Личная переписка") +
    "<h2>Ментор</h2>" +
    '<div class="roleChoice planChoice mentorChoice"></div>' +
    '<div id="mentorLog" role="log" aria-label="Переписка с ментором">' +
    messages.map((m) => mentorEntry(p, m)).join("") +
    "</div>" +
    (expired
      ? '<p class="muted">Срок доступа к сообщениям истёк.</p>'
      : '<form id="mentorForm">' +
        (attached
          ? '<div class="attachment"><details><summary>' +
            h(attached.assignment) +
            "</summary><blockquote>" +
            h(attached.text) +
            '</blockquote></details><button type="button" id="detach">Открепить</button></div>'
          : "") +
        composer(true) +
        "</form>");
  const selector = roleChoice(
    right.querySelector(".planChoice"),
    [{ role: "Общий вопрос" }, ...roles],
    selected + 1,
    (i) => {
      if (api.busy()) return;
      prefs.mentorKey = roles[i - 1]?.key || "";
      prefs.ref = null;
      remember();
      api.render();
    },
  );
  if (attached) right.querySelector(".mentorChoice .roleTrigger").disabled = true;
  const log = right.querySelector("#mentorLog"),
    form = right.querySelector("#mentorForm");
  log.scrollTop = log.scrollHeight;
  if (form) {
    const input = form.querySelector("textarea");
    input.value =
      sessionStorage.getItem(draftKey) ??
      (attached ? "Посмотрите, пожалуйста, мой результат. Что можно улучшить?" : "");
    bindComposer(
      form,
      (value) => sessionStorage.setItem(draftKey, value),
      async (text) => {
        if (api.busy()) return;
        await api.save(
          { kind: "mentor_reply", text, role_key: related, ref: attached?.id || last?.id || 0 },
          api.page,
          undefined,
          false,
          () => {
            sessionStorage.removeItem(draftKey);
            prefs.ref = null;
            remember();
          },
        );
      },
    );
  }
  const click = (e) => {
    const b = e.target.closest("button");
    if (!b || api.busy()) return;
    const d = b.dataset;
    if (b.id === "detach") {
      sessionStorage.removeItem(draftKey);
      prefs.ref = null;
      remember();
      return api.render();
    }
    if (d.response)
      return api.save({ kind: "reaction", ref: +d.response, text: b.textContent }, api.page);
  };
  right.addEventListener("click", click);
  const stopReading = readWhenVisible(p, last, log, "#mentorThread .unread");
  return () => {
    stopReading();
    right.removeEventListener("click", click);
    selector.close();
  };
}
