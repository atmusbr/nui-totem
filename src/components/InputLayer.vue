<script setup>
import { onMounted, onBeforeUnmount, ref, nextTick } from "vue";
import { useNuiEvent } from "@composables/useNuiEvent";
import fetchNui from "@utils/fetchNui";

const active = ref(false);
const editing = ref(false);
const text = ref("");
const keyboard = ref(null);
let current = {};

useNuiEvent("Input", (payload) => {
  active.value = Boolean(payload);
  current = payload || {};
  editing.value = false;
});
useNuiEvent("Keyboard", async (payload) => {
  if (!payload) {
    editing.value = false;
    return;
  }
  if (
    !active.value ||
    payload.Instance !== current.Instance ||
    payload.Session !== current.Session
  )
    return;
  text.value = payload.Value;
  editing.value = true;
  await nextTick();
  if (editing.value && current.Session === payload.Session)
    keyboard.value?.focus({ preventScroll: true });
});
function updateText() {
  fetchNui("Text", {
    Instance: current.Instance,
    Session: current.Session,
    Value: text.value,
  }).catch(() => {});
}
function finishText() {
  if (!editing.value) return;
  editing.value = false;
  fetchNui("Keyboard", {
    Instance: current.Instance,
    Session: current.Session,
    Value: false,
  }).catch(() => {});
}

function close(event) {
  if (!active.value || event.key !== "Escape") return;
  event.preventDefault();
  fetchNui("Close", {
    Instance: current.Instance,
    Session: current.Session,
  }).catch(() => {});
}

function pointer(event, type) {
  if (!active.value || (type !== "wheel" && event.button !== 0)) return;
  if (type === "down") finishText();
  event.preventDefault();
  fetchNui("Pointer", {
    Instance: current.Instance,
    Session: current.Session,
    Type: type,
    X: event.clientX / window.innerWidth,
    Y: event.clientY / window.innerHeight,
    Delta: type === "wheel" ? event.deltaY : 0,
  }).catch(() => {});
}

onMounted(() => window.addEventListener("keydown", close));
onBeforeUnmount(() => window.removeEventListener("keydown", close));
</script>

<template>
  <div
    v-if="active"
    class="input-layer"
    @mousedown="pointer($event, 'down')"
    @mouseup="pointer($event, 'up')"
    @wheel.prevent="pointer($event, 'wheel')"
    @contextmenu.prevent
  >
    <input
      v-if="editing"
      ref="keyboard"
      v-model="text"
      class="keyboard-input"
      type="text"
      maxlength="80"
      autocomplete="off"
      aria-label="Digitar pesquisa do totem"
      @input="updateText"
      @keydown.enter.prevent="finishText"
      @blur="finishText"
    />
    <div class="exit-hint"><kbd>ESC</kbd> Sair do atendimento</div>
  </div>
</template>
