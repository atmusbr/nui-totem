<script setup>
import { theme } from "@stores/theme";
</script>

<template>
  <button
    :class="[
      'w-full rounded-md font-medium transition-colors p-2.5 flex items-center justify-center gap-2 not-disabled:cursor-pointer',
      theme.grayscale
        ? 'bg-white text-from hover:bg-neutral-300 disabled:bg-white/50 disabled:hover:bg-white/50'
        : 'bg-main hover:bg-mainHover text-mainText disabled:bg-main/50 disabled:hover:bg-main/50',
    ]"
  >
    <slot />
  </button>
</template>
