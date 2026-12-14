// Incoming messages can rebuild the screen while a draft is being typed.
// Wait for an IME composition to finish, then restore the same editor only.
let composing;
document.addEventListener("compositionstart", (e) => {
  composing = e.target;
});
document.addEventListener("compositionend", () => {
  composing = null;
});

export function canRefreshEditor(selector) {
  const field = document.activeElement;
  return (
    !field.matches("input,textarea,select,[contenteditable]") ||
    (field.matches(selector) && field !== composing && !field.readOnly)
  );
}

export function captureEditor(selector) {
  const field = document.activeElement;
  if (!field.matches(selector)) return;
  const { value, selectionStart, selectionEnd, selectionDirection, scrollTop } = field;
  const target = field.id ? "#" + field.id : "#" + field.form.id + " textarea";
  return () => {
    const next = document.querySelector(target);
    if (!next || next.disabled || next.readOnly) return;
    if (next.value !== value) {
      next.value = value;
      next.dispatchEvent(new Event("input", { bubbles: true }));
    }
    next.focus({ preventScroll: true });
    next.setSelectionRange(selectionStart, selectionEnd, selectionDirection);
    next.scrollTop = scrollTop;
  };
}

// The recipient is determined by the form, never by a model or draft text.
export function composer(mentor = false) {
  return `<div class="messageBox">
    <textarea ${mentor ? "" : 'id="draft"'} aria-label="${mentor ? "Сообщение ментору" : "Сообщение"}"
      rows="3" maxlength="2000" placeholder="Напишите ${mentor ? "ментору" : "Sofia"}…"></textarea>
    <button class="sendMessage" type="submit" disabled aria-label="Отправить сообщение" title="Отправить">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>
    </button>
  </div>`;
}

export function bindComposer(form, onInput, onSend) {
  const input = form.querySelector("textarea"),
    send = form.querySelector(".sendMessage");
  const sync = () => {
    send.disabled = input.readOnly || !input.value.trim();
  };
  input.oninput = () => {
    sync();
    onInput(input.value);
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing) {
      e.preventDefault();
      if (!send.disabled) form.requestSubmit();
    }
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (input.readOnly || !input.value.trim()) return;
    input.readOnly = true;
    sync();
    try {
      await onSend(input.value.trim());
    } finally {
      input.readOnly = false;
      sync();
    }
  };
  sync();
}
