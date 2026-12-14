import { esc } from "./deck.js";

const examples = {
  Интерес: "Что вас увлекает?",
  Цель: "Чего вы хотите достичь?",
  Опыт: "Что вы попробовали и что поняли?",
  Условия: "В какой обстановке вам удобно работать?",
  Сомнение: "Что вызывает сомнения?",
  Впечатления: "Что запомнилось вам больше всего?",
  Самочувствие: "Как вы себя чувствуете сегодня?",
  "О себе": "Что вы заметили в себе?",
};

export function roleChoice(root, roles, selected, onChange) {
  const offset = onChange ? 0 : 1;
  const items = roles.map((r) => r.role);
  if (offset) items.unshift("Без привязки");
  const id = onChange ? "planRoles" : "noteRoles";
  root.innerHTML = `<button type="button" class="roleTrigger" aria-haspopup="listbox" aria-expanded="false" aria-controls="${id}">
    <span>Профессия</span><strong></strong>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
  </button><div class="roleMenu" id="${id}" role="listbox" tabindex="-1" aria-label="Профессия" hidden>
    ${items.map((name, i) => `<div id="${id}-${i}" role="option" data-index="${i}">${esc(name)}</div>`).join("")}
  </div>`;
  const trigger = root.querySelector(".roleTrigger"),
    menu = root.querySelector(".roleMenu");
  let index = selected + offset,
    focus = index,
    controller;
  function set(value) {
    index = value + offset;
    trigger.querySelector("strong").textContent = items[index];
    trigger.setAttribute("aria-label", "Профессия · " + items[index]);
    for (const opt of menu.children)
      opt.setAttribute("aria-selected", +opt.dataset.index === index);
  }
  function highlight(i) {
    focus = Math.max(0, Math.min(items.length - 1, i));
    const item = menu.children[focus];
    menu.setAttribute("aria-activedescendant", item.id);
    for (const opt of menu.children) opt.classList.toggle("focused", opt === item);
    if (item.offsetTop < menu.scrollTop) menu.scrollTop = item.offsetTop;
    if (item.offsetTop + item.offsetHeight > menu.scrollTop + menu.clientHeight)
      menu.scrollTop = item.offsetTop + item.offsetHeight - menu.clientHeight;
  }
  function close(restore = false) {
    controller?.abort();
    menu.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (restore) trigger.focus({ preventScroll: true });
  }
  function open() {
    controller = new AbortController();
    const { signal } = controller;
    const outside = (e) => {
      if (!root.contains(e.target)) close();
    };
    document.addEventListener("pointerdown", outside, { signal });
    document.addEventListener("focusin", outside, { signal });
    root.closest("dialog")?.addEventListener("close", () => close(), { signal });
    trigger.setAttribute("aria-expanded", "true");
    menu.hidden = false;
    menu.focus({ preventScroll: true });
    highlight(index);
  }
  function choose(i) {
    set(i - offset);
    close(true);
    onChange?.(i - offset);
  }
  trigger.onclick = () => (menu.hidden ? open() : close(true));
  trigger.onkeydown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      open();
    }
  };
  menu.onkeydown = (e) => {
    switch (e.key) {
      case "Escape":
        close(true);
        break;
      case "ArrowDown":
        highlight(focus + 1);
        break;
      case "ArrowUp":
        highlight(focus - 1);
        break;
      case "Home":
        highlight(0);
        break;
      case "End":
        highlight(items.length - 1);
        break;
      case " ":
      case "Enter":
        choose(focus);
        break;
      case "Tab":
        close(true);
        return;
      default:
        return;
    }
    e.preventDefault();
    e.stopPropagation();
  };
  menu.onclick = (e) => {
    const item = e.target.closest("[role=option]");
    if (item) choose(+item.dataset.index);
  };
  set(selected);
  return {
    close,
    get value() {
      return index - offset;
    },
  };
}

export function noteEditor({ action, id, person: p, roles, source, modal, save, page, defaults }) {
  const editing = action === "edit",
    fromChat = action === "memory";
  const f = editing
    ? p.facts.find((x) => x.id === id)
    : fromChat
      ? p.chat.find((x) => x.id === id)
      : {};
  const related = fromChat && f.chat_roles?.length === 1 ? f.chat_roles[0] : source(f);
  const linked = defaults.role ?? roles.findIndex((r) => r.key === related);
  const category = defaults.category || f.category || "О себе";
  const assignment = defaults.assignment || f.assignment;
  const title = assignment
    ? editing
      ? "Изменить результат"
      : "Записать результат"
    : defaults.title || (fromChat ? "Вывод из чата" : editing ? "Изменить запись" : "Новая запись");
  const draft = defaults.draft || (fromChat ? f.takeaway || f.memory || "" : f.text || "");
  const personal = category === "Самочувствие";
  modal(`<section class="noteEditor">
    <div class="kicker">${assignment ? "Задание · " + esc(assignment) : "Моя история · " + esc(category)}</div>
    <h2 id="noteTitle">${title}</h2>
    <textarea id="note" aria-label="Запись" rows="5" maxlength="1800" placeholder="${assignment ? "Что вы сделали, что получилось и как вам эта работа?" : esc(examples[category])}">${esc(draft)}</textarea>
    ${personal ? "" : '<div class="roleChoice noteRole"></div>'}
    <div class="noteFoot">
      <small></small>
      <button type="button" class="primary" id="saveNote"><span>Сохранить</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>
      </button>
    </div>
  </section>`);
  const box = document.querySelector(".noteEditor");
  const $ = (s) => box.querySelector(s);
  const note = $("#note"),
    submit = $("#saveNote");
  const relation = personal ? null : roleChoice($(".noteRole"), roles, linked);
  if (relation && (assignment || f.route != null))
    box.querySelector(".roleTrigger").disabled = true;
  $(".noteFoot small").textContent = personal ? "Только для вас" : "Видно вам и команде Sofia";
  const dialog = box.closest("dialog");
  dialog.setAttribute("aria-labelledby", "noteTitle");
  dialog.addEventListener("close", () => dialog.removeAttribute("aria-labelledby"), { once: true });
  function update() {
    submit.disabled = !note.value.trim();
    document.querySelector("#error").textContent = "";
  }
  note.oninput = update;
  submit.onclick = async () => {
    const i = relation?.value ?? -1;
    const original = i >= 0 && i < p.career.routes.length;
    const payload = {
      kind: editing ? "edit" : "fact",
      ref: id,
      text: note.value.trim(),
      category,
      auto_profile: true,
      memory_route: original ? i : -1,
      explore_key: original ? "" : roles[i]?.key || "",
      url: editing ? f.url || "" : "",
    };
    if (defaults.step != null) payload.practice_step = defaults.step;
    const caption = submit.querySelector("span");
    caption.textContent = personal ? "Сохраняю…" : "Sofia читает…";
    box.setAttribute("aria-busy", "true");
    document.querySelector("#error").textContent = "";
    box.inert = true;
    try {
      await save(
        payload,
        page === "tips" ? "tips" : fromChat ? "chat" : page === "map" && i >= 0 ? "map" : "about",
        roles[i],
      );
    } finally {
      box.inert = false;
      box.removeAttribute("aria-busy");
      caption.textContent = "Сохранить";
    }
  };
  update();
  if (!matchMedia("(max-width:790px)").matches) note.focus({ preventScroll: true });
}

export function writeAction(text, kind) {
  const action = kind === "result" ? 'id="recordOutcome"' : 'data-do="newNote"';
  return (
    '<button class="writeAction" ' +
    action +
    '><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"><path d="M12 4H4v16h16v-8M9 15l1-4 9-9 3 3-9 9zM17 4l3 3"/></svg>' +
    esc(text) +
    "</button>"
  );
}
