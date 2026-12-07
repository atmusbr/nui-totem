<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import ChevronRight from "@icons/ChevronRight.vue";
import Search from "@icons/Search.vue";
import isBrowser from "@utils/isBrowser";

const props = defineProps({
  search: String,
  category: String,
  categories: Array,
  disabled: Boolean,
});
const emit = defineEmits(["update:search", "update:category", "focus-search"]);
const browser = isBrowser() && !window.location.hostname.startsWith("cfx-nui-");
const carousel = ref(null);
const track = ref(null);
const overflow = ref(false);
const previous = ref(false);
const next = ref(false);
let observer;

function updateNavigation() {
  if (!track.value || !carousel.value) return;
  const { scrollLeft, scrollWidth, clientWidth } = track.value;
  overflow.value = scrollWidth > carousel.value.clientWidth + 1;
  previous.value = scrollLeft > 1;
  next.value = scrollLeft + clientWidth < scrollWidth - 1;
}

function scrollCategories(direction) {
  track.value?.scrollBy({
    left: direction * track.value.clientWidth * 0.75,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
}

function wheelCategories(event) {
  if (props.disabled || !overflow.value) return;
  event.preventDefault();
  track.value.scrollLeft += event.deltaY || event.deltaX;
}

async function revealCategory() {
  await nextTick();
  updateNavigation();
  track.value?.querySelector('[aria-pressed="true"]')?.scrollIntoView({
    block: "nearest",
    inline: "nearest",
  });
}

watch(() => [props.category, props.categories], revealCategory);
onMounted(() => {
  observer = new ResizeObserver(updateNavigation);
  observer.observe(carousel.value);
  observer.observe(track.value);
  revealCategory();
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <div class="catalog-filters">
    <div class="catalog-search">
      <Search aria-hidden="true" />
      <input
        type="search"
        :value="search"
        :readonly="!browser"
        :disabled="disabled"
        maxlength="80"
        autocomplete="off"
        placeholder="Nome, índice ou chave do item"
        aria-label="Pesquisar produtos"
        @input="emit('update:search', $event.target.value)"
        @click="emit('focus-search')"
      />
      <button
        v-if="search"
        :disabled="disabled"
        @click="emit('update:search', '')"
        >Limpar</button
      >
    </div>
    <div ref="carousel" class="category-carousel">
      <div
        v-if="overflow && previous"
        class="category-edge category-edge--previous"
      >
        <button
          class="category-arrow category-arrow--previous"
          title="Categorias anteriores"
          :disabled="disabled"
          @click="scrollCategories(-1)"
          ><ChevronRight
        /></button>
      </div>
      <div
        ref="track"
        class="category-options"
        role="group"
        aria-label="Categorias de produtos"
        @scroll="updateNavigation"
        @wheel="wheelCategories"
      >
        <button
          :aria-pressed="category === 'all'"
          :disabled="disabled"
          @click="emit('update:category', 'all')"
          >Todos</button
        >
        <button
          v-for="option in categories"
          :key="option.Name"
          :aria-pressed="category === option.Name"
          :disabled="disabled"
          @click="emit('update:category', option.Name)"
          >{{ option.Name }}</button
        >
      </div>
      <div v-if="overflow && next" class="category-edge category-edge--next">
        <button
          class="category-arrow"
          title="Próximas categorias"
          :disabled="disabled"
          @click="scrollCategories(1)"
          ><ChevronRight
        /></button>
      </div>
    </div>
  </div>
</template>
