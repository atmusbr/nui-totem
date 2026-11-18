<script setup>
import Kiosk from "@components/Kiosk.vue";
import InputLayer from "@components/InputLayer.vue";
import isBrowser from "@utils/isBrowser";

const surface = new URLSearchParams(window.location.search).get("surface");
const isScreen =
  surface === "screen" ||
  (import.meta.env.DEV && isBrowser() && surface !== "input");
</script>

<template>
  <Kiosk v-if="isScreen" />
  <InputLayer v-else />
</template>
