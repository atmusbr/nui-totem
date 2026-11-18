<script setup>
import Search from "@icons/Search.vue";
import isBrowser from "@utils/isBrowser";

defineProps({
  search: String,
  category: String,
  categories: Array,
  count: Number,
  total: Number,
  disabled: Boolean,
});
const emit = defineEmits(["update:search", "update:category", "focus-search"]);
const browser = isBrowser() && !window.location.hostname.startsWith("cfx-nui-");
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
    <div
      class="category-options"
      role="group"
      aria-label="Categorias de produtos"
    >
      <button
        :aria-pressed="category === 'all'"
        :disabled="disabled"
        @click="emit('update:category', 'all')"
        >Todos <span>{{ total }}</span></button
      >
      <button
        v-for="option in categories"
        :key="option.Name"
        :aria-pressed="category === option.Name"
        :disabled="disabled"
        @click="emit('update:category', option.Name)"
        >{{ option.Name }} <span>{{ option.Count }}</span></button
      >
    </div>
    <span class="filter-count" role="status"
      >{{ count }} {{ count === 1 ? "produto" : "produtos"
      }}{{ count !== total ? ` de ${total}` : "" }}</span
    >
  </div>
</template>
