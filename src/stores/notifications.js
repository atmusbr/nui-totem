import { reactive } from "vue";

const store = reactive({ id: 0, toasts: [] });
const timers = new Map();
export const toasts = store.toasts;

function remove(toast) {
  clearTimeout(timers.get(toast.id));
  timers.delete(toast.id);
  const index = store.toasts.indexOf(toast);
  if (index >= 0) store.toasts.splice(index, 1);
}

export function clearToasts() {
  timers.forEach(clearTimeout);
  timers.clear();
  store.toasts.splice(0);
}

export function notify({ type = "amarelo", title, text, timeout = 5000 }) {
  const toast = { id: store.id++, type, title, text, timeout };
  if (store.toasts.length >= 3) remove(store.toasts[0]);
  store.toasts.push(toast);
  timers.set(
    toast.id,
    setTimeout(() => remove(toast), timeout),
  );
}
