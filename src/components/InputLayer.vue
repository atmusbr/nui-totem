<script setup>
import { onMounted, onBeforeUnmount, ref } from "vue";
import { useNuiEvent } from "@composables/useNuiEvent";
import fetchNui from "@utils/fetchNui";

const active = ref(false);
let current = {};

useNuiEvent("Input", (payload) => {
  active.value = payload?.Active === true;
  current = payload ?? {};
});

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
    <div class="exit-hint"><kbd>ESC</kbd> Sair do atendimento</div>
  </div>
</template>
