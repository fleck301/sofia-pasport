import { esc } from "./deck.js";
const initials = (name) =>
  name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2);
export function switcher(person, team = false) {
  return (
    '<button type="button" class="account" aria-label="Сменить профиль, ' +
    esc(person.name) +
    '" aria-expanded="false" aria-controls="accounts">' +
    '<span class="monogram">' +
    esc(initials(person.name)) +
    "</span><span>" +
    esc(team ? person.name : "Профиль") +
    "</span>" +
    '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16"><path d="m3 6 5 5 5-5" stroke="currentColor" stroke-width="1.6" fill="none"/></svg></button>'
  );
}
export function setupAccounts(getData, onPick) {
  const menu = document.createElement("div");
  menu.id = "accounts";
  menu.hidden = true;
  menu.innerHTML =
    '<input type="search" placeholder="Поиск по имени" aria-label="Найти профиль" autocomplete="off"><div class="accountList"></div>';
  document.body.append(menu);
  const input = menu.firstElementChild,
    list = menu.lastElementChild;
  let trigger;
  function close(focus = false) {
    if (menu.hidden) return;
    menu.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (focus) trigger.focus();
  }
  function draw() {
    const { people, id } = getData();
    const rows = people.filter((x) =>
      x.name.toLocaleLowerCase("ru").includes(input.value.trim().toLocaleLowerCase("ru")),
    );
    list.innerHTML =
      rows
        .map(
          (x) =>
            '<button type="button" data-profile="' +
            x.id +
            '" aria-current="' +
            (x.id === id) +
            '"><span class="monogram">' +
            esc(initials(x.name)) +
            "</span><span>" +
            esc(x.name) +
            "</span><small>" +
            (x.id === id ? "✓" : String(x.id).padStart(2, "0")) +
            "</small></button>",
        )
        .join("") || "<p>Профиль не найден</p>";
    list.scrollTop = 0;
  }
  function place() {
    const rect = trigger.getBoundingClientRect();
    menu.style.top = rect.bottom + 8 + "px";
    menu.style.right = Math.max(12, innerWidth - rect.right) + "px";
  }
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".account");
    const choice = e.target.closest("#accounts [data-profile]");
    if (choice) {
      const id = Number(choice.dataset.profile);
      close(true);
      if (id !== getData().id) onPick(id);
    } else if (btn && menu.hidden) {
      trigger = btn;
      input.value = "";
      draw();
      place();
      menu.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      input.focus({ preventScroll: true });
      const selected = list.querySelector("[aria-current=true]");
      if (selected) list.scrollTop = selected.offsetTop - list.offsetTop - list.clientHeight / 2;
    } else if (!menu.contains(e.target)) close();
  });
  input.oninput = draw;
  menu.onkeydown = (e) => {
    const matches = [input, ...list.querySelectorAll("button")];
    const i = matches.indexOf(e.target);
    if (e.key === "Escape") {
      e.preventDefault();
      close(true);
    }
    if (e.key === "Enter" && i === 0) {
      e.preventDefault();
      matches[1]?.click();
    }
    if (["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      matches[(i + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length].focus();
    }
  };
  menu.onfocusout = (e) => {
    if (e.relatedTarget && !menu.contains(e.relatedTarget) && !trigger.contains(e.relatedTarget))
      close();
  };
  window.addEventListener("resize", () => close());
  window.addEventListener("hashchange", () => close());
  window.addEventListener("scroll", () => close());
}
