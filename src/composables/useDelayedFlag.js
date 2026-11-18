import { onBeforeUnmount, ref, watch } from "vue";
import { WAIT } from "@utils/motion";

export default function useDelayedFlag(active) {
  const visible = ref(false);
  let showTimer;
  let holdTimer;
  let release;
  let holdPromise;
  let shownAt = 0;

  function clear() {
    clearTimeout(showTimer);
    clearTimeout(holdTimer);
    release?.();
    release = undefined;
    holdPromise = undefined;
    visible.value = false;
  }

  watch(
    active,
    (value) => {
      clear();
      if (value) {
        showTimer = setTimeout(() => {
          visible.value = true;
          shownAt = performance.now();
        }, WAIT.delay);
      }
    },
    { immediate: true, flush: "sync" },
  );

  function settle() {
    if (holdPromise) return holdPromise;
    const remaining = visible.value
      ? WAIT.minVisible - (performance.now() - shownAt)
      : 0;
    if (remaining <= 0) return Promise.resolve();
    holdPromise = new Promise((resolve) => {
      release = resolve;
      holdTimer = setTimeout(() => {
        release = undefined;
        holdPromise = undefined;
        resolve();
      }, remaining);
    });
    return holdPromise;
  }

  onBeforeUnmount(clear);
  return { visible, settle };
}
