import { composer, bindComposer } from "./composer.js";
import { mentorPanel } from "./mentor.js?v=2";
import { esc as h } from "./deck.js";
import { fit } from "./role-fit.js?v=2";

// Sent messages live in the passport event log. Unsent text stays in this tab.
function workspace(api) {
  const key = api.key("dialogues");
  const data = JSON.parse(sessionStorage.getItem(key) || "null") || {
    active: String(api.p.chat.at(-1)?.thread ?? "new"),
    drafts: {},
  };
  function persist() {
    sessionStorage.setItem(key, JSON.stringify(data));
  }
  function select(id) {
    data.active = id;
    persist();
  }
  function create(text = "", roles = [], focus = "") {
    const match = Object.entries(data.drafts).find(
      ([id, d]) =>
        id.startsWith("new") &&
        d.text === text &&
        d.focus === focus &&
        d.roles.join() === roles.join(),
    );
    if (match) return select(match[0]);
    const id = "new-" + crypto.randomUUID();
    if (text) data.drafts[id] = { text, roles, focus };
    select(id);
  }
  const legacy = sessionStorage.getItem(api.key("draft"));
  if (legacy) {
    create(legacy);
    sessionStorage.removeItem(api.key("draft"));
  }
  return { data, persist, select, create };
}

export function openMentor(api) {
  workspace(api).select("mentor");
  api.go("chat");
}

export function compose(api, text, roles = [], focus = "") {
  workspace(api).create(text.slice(0, 2000), roles, focus);
  api.go("chat");
}

function questions(api) {
  const top = api.roles
    .map((role) => ({ ...role, ...fit(api.p, role, api.evidence(role)) }))
    .sort((a, b) => b.score - a.score);
  const [a, b] = top;
  const { axes, scores } = api.p;
  const interests = axes
    .map((name, i) => ({ name, score: scores[i] }))
    .sort((a, b) => b.score - a.score);
  return [
    "Что я смогу попробовать за неделю в профессии «" + a.role + "»?",
    "Как совместить два моих интереса — «" + interests[0].name + "» и «" + interests[1].name + "»?",
    "В чём для меня главное различие между профессиями «" + a.role + "» и «" + b.role + "»?",
  ];
}

function dateGroup(iso) {
  const date = new Date(iso),
    today = new Date();
  if (date.toDateString() === today.toDateString()) return "Сегодня";
  today.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Вчера";
  return date.toLocaleDateString("ru", { day: "numeric", month: "long", year: "numeric" });
}

function entry(api, m) {
  const saved = api.p.facts.find((f) => f.chat_ref === m.id);
  let action = "";
  if (saved) action = api.button("about", "В моей истории ↗");
  else if (m.memory && !m.dismissed) {
    action =
      '<div class="takeaway"><div class="kicker">Вывод для паспорта</div><p>' +
      h(m.takeaway || m.memory) +
      "</p>" +
      '<div class="actions">' +
      api.button("memory", "Дополнить паспорт", m.id) +
      '<button data-skip="' +
      m.id +
      '">Пропустить</button></div></div>';
  }
  if (m.practice_plan)
    action =
      '<button class="openPlan link" data-plan="' +
      h(m.practice_plan.key) +
      '">Открыть текущий план ↗</button>' +
      action;
  return (
    "<article><small>Вы</small><p>" +
    h(m.text) +
    '</p><small class="speaker">✦ Sofia</small><p>' +
    h(m.reply) +
    "</p>" +
    action +
    "</article>"
  );
}

export function dialogue(api, left, right, effect) {
  const { data, persist, select, create } = workspace(api);
  const groups = new Map();
  for (const message of api.p.chat) {
    const id = String(message.thread);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(message);
  }
  const active = data.active,
    messages = groups.get(active) || [],
    first = messages[0];
  const draft = data.drafts[active];
  const roles = first?.chat_roles || draft?.roles || [],
    focus = first?.chat_focus || draft?.focus || "";
  const names = roles.map((key) => api.roles.find((r) => r.key === key)?.role).filter(Boolean);
  const expired = api.p.subscription.status === "expired";
  const rows = [];
  for (const [id, item] of Object.entries(data.drafts)) {
    if (!groups.has(id)) {
      const names = item.roles
        .map((key) => api.roles.find((r) => r.key === key)?.role)
        .filter(Boolean);
      rows.push({ id, group: "Черновики", title: names.length ? names.join(" и ") : item.text });
    }
  }
  for (const [id, list] of [...groups].sort((a, b) => b[1].at(-1).id - a[1].at(-1).id)) {
    const start = list[0];
    rows.push({ id, group: dateGroup(list.at(-1).at), title: start.topic || start.text });
  }
  const history = rows
    .map(
      ({ id, group, title }, i) =>
        (group === rows[i - 1]?.group ? "" : '<div class="threadDate">' + h(group) + "</div>") +
        '<button class="item" data-thread="' +
        i +
        '" aria-pressed="' +
        (id === active) +
        '"><b>' +
        String(i + 1).padStart(2, "0") +
        "</b><span>" +
        h(title) +
        "</span></button>",
    )
    .join("");
  const mentor = active === "mentor";
  const last = [api.p.letters.find((m) => !m.observation), api.p.mentor_replies.at(-1)]
    .filter(Boolean)
    .sort((a, b) => b.id - a.id)[0];
  const preview = last
    ? (last.kind === "mentor_reply" ? "Вы · " : "") + last.text
    : "Задать вопрос";
  const mentorRow =
    '<button id="mentorThread" aria-pressed="' +
    mentor +
    '">' +
    '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" fill="none" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H8l-5 4V6a2 2 0 0 1 1-2Z"/><path d="M21 9v12l-4-3h-6"/></svg>' +
    "<strong>Ментор</strong>" +
    (api.p.mentor_chat_unread
      ? '<span class="unread">' + api.p.mentor_chat_unread + "</span>"
      : "") +
    "<small>" +
    h(preview) +
    "</small></button>";
  left.innerHTML =
    '<div class="kicker">Личный помощник</div><h1>Диалоги</h1>' +
    (expired
      ? ""
      : '<button id="newChat"><svg viewBox="0 0 20 20" width="18" height="18" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M10 3v14M3 10h14"/></svg>Новый диалог</button>') +
    mentorRow +
    '<div class="threadList">' +
    (history || '<p class="muted">Здесь появятся ваши разговоры с Sofia.</p>') +
    "</div>";
  const current = left.querySelector("[data-thread][aria-pressed=true]");
  if (current) current.parentElement.scrollTop = Math.max(0, current.offsetTop - 75);
  const ctl = new AbortController(),
    opts = { signal: ctl.signal };
  left.addEventListener(
    "click",
    (e) => {
      if (api.busy()) return;
      const btn = e.target.closest("[data-thread]");
      if (e.target.closest("#mentorThread")) select("mentor");
      else if (btn) select(rows[+btn.dataset.thread].id);
      else if (e.target.closest("#newChat")) create();
      else return;
      api.render();
      if (matchMedia("(max-width:790px)").matches) right.scrollIntoView({ block: "start" });
      else right.querySelector(".messageBox textarea")?.focus({ preventScroll: true });
    },
    opts,
  );
  if (mentor) {
    const dispose = mentorPanel(api, right);
    return () => {
      ctl.abort();
      dispose();
    };
  }
  const prompts = !first && !draft && !expired ? questions(api) : [];
  const subtitle =
    focus === "practice"
      ? "План Sofia"
      : names.length === 2
        ? focus === "conditions"
          ? "Сравнение · Условия работы"
          : "Сравнение · Для меня"
        : names.length
          ? "Профессия"
          : "Личный диалог";
  right.innerHTML =
    '<div class="kicker">' +
    subtitle +
    "</div>" +
    (names.length
      ? '<h2 class="chatTopic">' + names.map(h).join(" <span>и</span> ") + "</h2>"
      : "") +
    '<div id="messages" role="log" aria-label="Переписка">' +
    messages.map((m) => entry(api, m)).join("") +
    (prompts.length
      ? "<h2>О чём поговорим?</h2>" +
        prompts
          .map((q, i) => '<button class="starter" data-question="' + i + '">' + h(q) + "</button>")
          .join("")
      : "") +
    "</div>" +
    (expired
      ? '<p class="muted">Срок доступа к чату истёк.</p>'
      : '<form id="composer">' +
        composer() +
        '<small id="sendState" role="status"></small>' +
        '<label class="autoSave"><input type="checkbox" id="rememberChat">Сохранять факты из диалога в паспорт.</label></form>');
  const log = right.querySelector("#messages"),
    input = right.querySelector("#draft");
  // Show the latest answer from the first line, even when it fills the whole pane.
  const speaker = log.querySelector("article:last-child .speaker");
  if (speaker)
    log.scrollTop = speaker.getBoundingClientRect().top - log.getBoundingClientRect().top;
  function update() {
    if (input.value.trim()) data.drafts[active] = { text: input.value, roles, focus };
    else delete data.drafts[active];
    persist();
    effect.values[1] = input.value.trim() ? 1 : 0;
  }
  log.onclick = (e) => {
    if (api.busy()) return;
    const btn = e.target.closest("button");
    if (btn?.dataset.plan) {
      sessionStorage.setItem(
        api.key("tips"),
        JSON.stringify({ key: btn.dataset.plan, page: "plan" }),
      );
      return api.go("tips");
    }
    if (btn?.dataset.skip) api.save({ kind: "skip_memory", ref: +btn.dataset.skip }, "chat");
    if (btn?.dataset.question != null && input) {
      const question = prompts[+btn.dataset.question];
      if (input.value.trim()) return compose(api, question);
      input.value = question;
      input.oninput();
      input.focus({ preventScroll: true });
    }
  };
  if (input) {
    const form = input.form;
    const auto = form.querySelector("#rememberChat");
    auto.checked = !!data.automatic?.[active];
    auto.onchange = () => {
      data.automatic ??= {};
      data.automatic[active] = auto.checked;
      persist();
    };
    input.value = draft?.text || "";
    bindComposer(form, update, async (text) => {
      if (api.busy()) return;
      const payload = {
        kind: "chat",
        text,
        thread: first ? first.thread : -1,
        chat_roles: roles,
        chat_focus: focus,
        auto_memory: auto.checked,
      };
      auto.disabled = true;
      effect.values[1] = 2;
      try {
        await api.save(payload, "chat", undefined, false, (result) => {
          delete data.drafts[active];
          if (auto.checked) {
            delete data.automatic[active];
            data.automatic[String(result.thread)] = true;
          }
          select(String(result.thread));
        });
      } finally {
        if (input.isConnected) {
          effect.values[1] = 1;
          auto.disabled = false;
        }
      }
    });
  }
  return () => ctl.abort();
}
