<script setup>
import { theme } from "@stores/theme";
import Refresh from "@icons/Refresh.vue";

defineProps({ loading: Boolean });
</script>

<template>
  <button
    :aria-busy="loading || undefined"
    :class="[
      'ui-button w-full rounded-md font-medium p-2.5 flex items-center justify-center gap-2 not-disabled:cursor-pointer',
      theme.grayscale
        ? 'bg-white text-from hover:bg-neutral-300 disabled:bg-white/50 disabled:hover:bg-white/50'
        : 'bg-main hover:bg-mainHover text-mainText disabled:bg-main/50 disabled:hover:bg-main/50',
    ]"
  >
    <Transition name="button-loading">
      <span v-if="loading" class="button-loading"><Refresh /></span>
    </Transition>
    <span class="button-label"><slot /></span>
  </button>
</template>
