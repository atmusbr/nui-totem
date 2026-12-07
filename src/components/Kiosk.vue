<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from "vue";
import { useNuiEvent } from "@composables/useNuiEvent";
import useDelayedFlag from "@composables/useDelayedFlag";
import fetchNui from "@utils/fetchNui";
import registerTheme from "@utils/registerTheme";
import { theme, getItemDef, getItemName, getItemImage } from "@stores/theme";
import Button from "@components/Button.vue";
import CatalogFilters from "@components/CatalogFilters.vue";
import { filterProducts } from "@utils/catalog";
import isBrowser from "@utils/isBrowser";
import Toasts from "@components/Toasts.vue";
import { notify, clearToasts } from "@stores/notifications";
import Plus from "@icons/Plus.vue";
import Minus from "@icons/Minus.vue";
import Check from "@icons/Check.vue";
import Refresh from "@icons/Refresh.vue";
import ShoppingBagCheck from "@icons/ShoppingBagCheck.vue";
import Search from "@icons/Search.vue";

const parameters = new URLSearchParams(window.location.search);
const instance = parameters.get("instance") ?? "Demo";
const generation = parameters.get("generation");
const isDui = parameters.get("surface") === "screen";
const mode = ref("loading");
const session = ref(null);
const occupied = ref(false);
const unavailable = ref(false);
const name = ref("Autoatendimento");
const subtitle = ref("Escolha seus produtos e faça sua compra.");
const items = ref({});
const cart = ref({});
const error = ref("");
watch(error, (text) => {
  if (text && mode.value !== "unavailable")
    notify({ type: "vermelho", title: "Atenção", text });
});
const pending = ref(false);
const { visible: pendingVisible, settle: settlePending } =
  useDelayedFlag(pending);
const booting = computed(() => mode.value === "loading");
const { visible: bootVisible, settle: settleBoot } = useDelayedFlag(booting);
const activeTransfer = ref(null);
const viewKey = computed(() =>
  mode.value === "idle"
    ? `idle:${unavailable.value ? "unavailable" : occupied.value ? "occupied" : session.value ? "session" : "available"}`
    : mode.value,
);
const receipt = ref(null);
const receiptRemaining = ref(0);
const receiptDuration = ref(15);
const quote = ref(null);
const maxItems = ref(30);
const maxAmount = ref(10);
const managedStock = ref(false);
const available = ref({});
const stored = ref({});
const inventory = ref({});
const transferLimit = ref(100);
const transferAmounts = ref({});
const defaultPrices = ref({});
const priceDrafts = ref({});
const managementTab = ref("stock");
const pricePresets = [-15, -5, 0, 5, 15];
const search = ref("");
const category = ref("all");
const productList = ref(null);
let receiptTimer;
let receiptTicker;
let viewRevision = 0;
const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});
const products = computed(() =>
  Object.entries(items.value)
    .filter(([, price]) => Number.isFinite(price) && price >= 0)
    .map(([item, price]) => ({
      Item: item,
      Price: price,
      DefaultPrice: defaultPrices.value[item] ?? price,
      MinPrice: Math.max(
        1,
        Math.ceil(((defaultPrices.value[item] ?? price) * 85) / 100),
      ),
      MaxPrice: Math.floor(((defaultPrices.value[item] ?? price) * 115) / 100),
      Name: getItemName(item),
      Image: getItemImage(item),
      Index: String(getItemDef(item)?.Index ?? item),
      Category: getItemDef(item)?.Category || "Outros",
      Available: managedStock.value ? (available.value[item] ?? 0) : null,
      Limit: Math.min(
        maxAmount.value,
        getItemDef(item)?.Max ?? maxAmount.value,
        managedStock.value ? (available.value[item] ?? 0) : Infinity,
      ),
    })),
);
const categories = computed(() => {
  const groups = new Map();
  for (const product of products.value) {
    if (product.Category)
      groups.set(product.Category, (groups.get(product.Category) || 0) + 1);
  }
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b, "pt-BR"))
    .map(([Name, Count]) => ({ Name, Count }));
});
const filteredProducts = computed(() =>
  filterProducts(products.value, search.value, category.value),
);
const changedPrices = computed(
  () =>
    products.value.filter(
      (product) =>
        (priceDrafts.value[product.Item] ?? product.Price) !== product.Price,
    ).length,
);
watch(managementTab, () => productList.value?.scrollTo({ top: 0 }), {
  flush: "post",
});
watch([search, category], () => productList.value?.scrollTo({ top: 0 }), {
  flush: "post",
});
watch(categories, (options) => {
  if (
    category.value !== "all" &&
    !options.some((option) => option.Name === category.value)
  )
    category.value = "all";
});
const count = computed(() =>
  Object.values(cart.value).reduce((sum, amount) => sum + amount, 0),
);
const total = computed(() =>
  products.value.reduce(
    (sum, product) => sum + product.Price * (cart.value[product.Item] ?? 0),
    0,
  ),
);
const validSelection = computed(
  () =>
    count.value > 0 &&
    products.value.every(
      (product) => (cart.value[product.Item] ?? 0) <= product.Limit,
    ),
);

function clearTimer() {
  clearTimeout(receiptTimer);
  clearInterval(receiptTicker);
  receiptTimer = undefined;
  receiptTicker = undefined;
  receiptRemaining.value = 0;
}
function catalog(payload) {
  items.value = payload.Items ?? {};
  managedStock.value = payload.ManagedStock === true;
  available.value = payload.Available || {};
  stored.value = payload.Stored || {};
  inventory.value = payload.Inventory || {};
  transferLimit.value = payload.TransferLimit || 100;
  defaultPrices.value = payload.DefaultPrices || {};
}
useNuiEvent("Notify", (payload) => {
  if (payload.Session !== session.value) return;
  notify({ type: payload.Type, title: payload.Title, text: payload.Message });
});
useNuiEvent("Catalog", (payload) => {
  if (payload.Session !== session.value) return;
  catalog(payload);
  if (payload.ReviewExpired) {
    quote.value = null;
    mode.value = "catalog";
  }
});
useNuiEvent("Search", (payload) => {
  if (payload.Session === session.value) search.value = payload.Value;
});
function focusSearch() {
  if (isBrowser() && !window.location.hostname.startsWith("cfx-nui-")) return;
  fetchNui("Keyboard", {
    Instance: instance,
    Session: session.value,
    Value: search.value,
  });
}
function clearFilters() {
  search.value = "";
  category.value = "all";
}
useNuiEvent("Idle", async (payload) => {
  const revision = ++viewRevision;
  if (booting.value) await settleBoot();
  if (revision !== viewRevision) return;
  clearToasts();
  clearTimer();
  session.value = null;
  occupied.value = payload?.Occupied === true;
  unavailable.value = payload?.Unavailable === true;
  name.value = payload?.Name || "Autoatendimento";
  subtitle.value = payload?.Subtitle || "Escolha seus produtos aqui.";
  mode.value = "idle";
  pending.value = false;
  activeTransfer.value = null;
  cart.value = {};
  clearFilters();
  receipt.value = null;
  quote.value = null;
  error.value = "";
});
useNuiEvent("Open", async (payload) => {
  const revision = ++viewRevision;
  if (booting.value) await settleBoot();
  if (revision !== viewRevision) return;
  clearToasts();
  clearTimer();
  if (
    !payload?.Session ||
    !payload.Items ||
    typeof payload.Items !== "object"
  ) {
    session.value = null;
    pending.value = false;
    activeTransfer.value = null;
    quote.value = null;
    error.value = "O catálogo está indisponível. Feche e tente novamente.";
    mode.value = "unavailable";
    return;
  }
  session.value = payload.Session;
  occupied.value = false;
  unavailable.value = false;
  name.value = payload.Name || "Autoatendimento";
  subtitle.value = payload.Subtitle || "Escolha seus produtos aqui.";
  catalog(payload);
  maxAmount.value = payload.MaxAmount || 10;
  maxItems.value = payload.MaxItems || 30;
  cart.value = {};
  transferAmounts.value = {};
  priceDrafts.value = {};
  managementTab.value = "stock";
  clearFilters();
  error.value = "";
  receipt.value = null;
  quote.value = null;
  pending.value = false;
  activeTransfer.value = null;
  mode.value = payload.Mode === "Stock" ? "stock" : "idle";
});
function change(product, delta) {
  if (pending.value) return;
  const amount = cart.value[product.Item] ?? 0;
  if (delta > 0 && (amount >= product.Limit || count.value >= maxItems.value))
    return;
  cart.value = { ...cart.value, [product.Item]: Math.max(0, amount + delta) };
  error.value = "";
}
function reset() {
  if (!pending.value) {
    cart.value = {};
    error.value = "";
  }
}
function back() {
  if (!pending.value) {
    mode.value = "catalog";
    quote.value = null;
    error.value = "";
  }
}
async function close() {
  try {
    await fetchNui("Close", { Instance: instance, Session: session.value });
  } catch {
    error.value = "Não foi possível sair. Pressione ESC para fechar.";
  }
}
async function review() {
  if (!validSelection.value || pending.value) return;
  const token = session.value;
  pending.value = true;
  error.value = "";
  try {
    const result = await fetchNui("Review", {
      Instance: instance,
      Session: token,
      Items: Object.fromEntries(
        Object.entries(cart.value).filter(([, amount]) => amount > 0),
      ),
    });
    if (session.value !== token) return;
    await settlePending();
    if (session.value !== token) return;
    if (result) {
      quote.value = result;
      mode.value = "review";
    }
  } catch {
    if (session.value === token) {
      await settlePending();
      if (session.value === token)
        error.value = "Não foi possível revisar a compra. Tente novamente.";
    }
  } finally {
    if (session.value === token) pending.value = false;
  }
}
async function purchase() {
  if (mode.value !== "review" || !quote.value || pending.value) return;
  const token = session.value;
  pending.value = true;
  error.value = "";
  try {
    const result = await fetchNui("Purchase", {
      Instance: instance,
      Session: token,
      Quote: quote.value.Quote,
    });
    if (session.value !== token) return;
    await settlePending();
    if (session.value !== token) return;
    if (result) {
      clearTimer();
      receipt.value = result;
      cart.value = {};
      receiptDuration.value = Math.max(1, Number(result.CloseAfter) || 15);
      receiptRemaining.value = receiptDuration.value;
      const deadline = Date.now() + receiptDuration.value * 1000;
      mode.value = "success";
      receiptTicker = setInterval(() => {
        if (session.value === token)
          receiptRemaining.value = Math.max(
            0,
            Math.ceil((deadline - Date.now()) / 1000),
          );
      }, 1000);
      receiptTimer = setTimeout(() => {
        if (session.value === token) {
          clearTimer();
          close();
        }
      }, receiptDuration.value * 1000);
    }
  } catch {
    if (session.value === token) {
      await settlePending();
      if (session.value === token)
        error.value =
          "Confira sua mochila antes de tentar confirmar novamente.";
    }
  } finally {
    if (session.value === token) pending.value = false;
  }
}
function transferQuantity(item, delta) {
  transferAmounts.value[item] = Math.max(
    1,
    Math.min(transferLimit.value, (transferAmounts.value[item] || 1) + delta),
  );
}
async function transfer(item, operation) {
  if (pending.value) return;
  const token = session.value;
  activeTransfer.value = `${item}:${operation}`;
  pending.value = true;
  error.value = "";
  try {
    const result = await fetchNui("Stock", {
      Instance: instance,
      Session: token,
      Item: item,
      Amount: transferAmounts.value[item] || 1,
      Operation: operation,
    });
    if (session.value !== token) return;
    await settlePending();
    if (session.value !== token) return;
    if (result) catalog(result);
  } catch {
    if (session.value === token) {
      await settlePending();
      if (session.value === token)
        error.value =
          "Confira a mochila e o estoque antes de tentar novamente.";
    }
  } finally {
    if (session.value === token) {
      pending.value = false;
      activeTransfer.value = null;
    }
  }
}
function changePrice(product, value) {
  priceDrafts.value[product.Item] = Math.max(
    product.MinPrice,
    Math.min(product.MaxPrice, Math.round(Number(value))),
  );
}
function pricePreset(product, percent) {
  return Math.max(
    product.MinPrice,
    Math.min(
      product.MaxPrice,
      Math.round(product.DefaultPrice * (1 + percent / 100)),
    ),
  );
}
async function savePrice(product) {
  if (pending.value) return;
  const token = session.value;
  activeTransfer.value = `${product.Item}:Price`;
  pending.value = true;
  error.value = "";
  try {
    const result = await fetchNui("Price", {
      Instance: instance,
      Session: token,
      Item: product.Item,
      Price: priceDrafts.value[product.Item] ?? product.Price,
    });
    if (session.value !== token) return;
    await settlePending();
    if (session.value !== token) return;
    if (result) {
      catalog(result);
      delete priceDrafts.value[product.Item];
    }
  } catch {
    if (session.value === token) {
      await settlePending();
      if (session.value === token)
        error.value = "Confira o preço antes de tentar novamente.";
    }
  } finally {
    if (session.value === token) {
      pending.value = false;
      activeTransfer.value = null;
    }
  }
}
function imageError(event) {
  event.target.onerror = null;
  event.target.src = "./images/unknown.webp";
}
function keydown(event) {
  if (event.key === "Escape" && session.value) close();
}
onMounted(async () => {
  await registerTheme({
    main: { rgb: true, hover: true, grayscaleCheck: true, default: "#5865f2" },
    mainText: { rgb: true, default: "#ffffff" },
    items: { variable: "items", default: {} },
  });
  window.addEventListener("keydown", keydown);
  try {
    await fetchNui("Ready", { Instance: instance, Generation: generation });
  } catch {
    mode.value = "unavailable";
    error.value = "Tela indisponível. Feche e tente novamente.";
  }
});
onBeforeUnmount(() => {
  viewRevision++;
  session.value = null;
  pending.value = false;
  clearToasts();
  clearTimer();
  window.removeEventListener("keydown", keydown);
});
</script>

<template>
  <main class="screen-shell" :class="{ 'dui-surface': isDui }">
    <section
      class="kiosk"
      :class="{
        'is-grayscale': theme.grayscale,
        'is-dark': mode === 'idle' || booting,
      }"
      :data-state="mode"
    >
      <Toasts :compact="mode === 'stock'" />
      <header class="kiosk-header"
        ><div class="brand-symbol"><ShoppingBagCheck /></div
        ><div class="brand-copy"
          ><strong>{{ name }}</strong
          ><span>{{
            mode === "idle" || booting || name === "Autoatendimento"
              ? "ESCOLHA. REVISE. CONFIRME."
              : "AUTOATENDIMENTO"
          }}</span></div
        ></header
      >

      <Transition name="kiosk-view" mode="out-in" appear>
        <div :key="viewKey" class="kiosk-view" :aria-busy="pending || booting">
          <div
            v-if="mode === 'idle'"
            class="standby"
            :class="{ 'is-occupied': occupied || unavailable }"
          >
            <div class="standby-copy">
              <span class="standby-status"
                ><span></span
                >{{
                  unavailable
                    ? "ATENDIMENTO PRESENCIAL"
                    : occupied
                      ? "ATENDIMENTO EM ANDAMENTO"
                      : "BEM-VINDO AO AUTOATENDIMENTO"
                }}</span
              >
              <h1
                >{{
                  unavailable
                    ? "Nossa equipe"
                    : occupied
                      ? "Em uso."
                      : "Faça sua"
                }}<br /><span>{{
                  unavailable
                    ? "te atende."
                    : occupied
                      ? "Já voltamos."
                      : "compra."
                }}</span></h1
              >
              <p>{{
                unavailable
                  ? "Há funcionários em serviço para ajudar você."
                  : occupied
                    ? "Aguarde a pessoa concluir o atendimento."
                    : subtitle
              }}</p>
            </div>
            <div class="standby-art" aria-hidden="true">
              <div class="standby-emblem"
                ><Refresh v-if="occupied && !unavailable" /><ShoppingBagCheck
                  v-else
              /></div>
            </div>
            <div class="standby-actions">
              <Button
                v-if="session && !occupied && !unavailable"
                class="confirm-button"
                @click="mode = 'catalog'"
                >Iniciar atendimento</Button
              >
              <div v-else class="standby-instruction">
                <strong>{{
                  unavailable
                    ? "Procure um funcionário"
                    : occupied
                      ? "Aguarde a liberação"
                      : "Interaja para começar"
                }}</strong>
                <p>{{
                  unavailable
                    ? "O autoatendimento volta quando a equipe sair de serviço."
                    : occupied
                      ? "Este totem atende uma pessoa por vez."
                      : "Escolha “Usar totem” na interação."
                }}</p>
              </div>
              <button v-if="session" class="standby-cancel" @click="close"
                >Cancelar atendimento</button
              >
            </div>
            <ol
              v-if="!unavailable"
              class="standby-steps"
              aria-label="Etapas da compra"
            >
              <li><span>01</span><strong>Escolha</strong></li>
              <li><span>02</span><strong>Revise</strong></li>
              <li><span>03</span><strong>Confirme</strong></li>
            </ol>
          </div>

          <template v-else-if="mode === 'catalog'">
            <div class="flow-steps"
              ><strong>01 · Catálogo</strong><span>02 · Revisão</span
              ><span>03 · Finalização</span></div
            >
            <div class="menu-intro menu-intro--compact"
              ><h1>Escolha seus produtos</h1></div
            >
            <CatalogFilters
              v-model:search="search"
              v-model:category="category"
              :categories="categories"
              :disabled="pending"
              @focus-search="focusSearch"
            />
            <div ref="productList" class="product-list">
              <article
                v-for="product in filteredProducts"
                :key="product.Item"
                class="product-row"
              >
                <div class="product-image"
                  ><img
                    :src="product.Image"
                    :alt="product.Name"
                    loading="lazy"
                    @error="imageError"
                /></div>
                <div class="product-copy"
                  ><h2>{{ product.Name }}</h2
                  ><strong>{{ currency.format(product.Price) }}</strong
                  ><span
                    v-if="managedStock"
                    class="stock-availability"
                    :class="{ unavailable: !product.Available }"
                    >{{
                      product.Available
                        ? `${product.Available} em estoque`
                        : "Esgotado"
                    }}</span
                  ></div
                >
                <div class="quantity"
                  ><button
                    :disabled="pending || !cart[product.Item]"
                    :title="`Remover ${product.Name}`"
                    @click="change(product, -1)"
                    ><Minus /></button
                  ><output>{{ cart[product.Item] || 0 }}</output
                  ><button
                    :disabled="
                      pending ||
                      (cart[product.Item] || 0) >= product.Limit ||
                      count >= maxItems
                    "
                    :title="`Adicionar ${product.Name}`"
                    @click="change(product, 1)"
                    ><Plus /></button
                ></div>
              </article>
              <div v-if="!products.length" class="empty-menu"
                ><ShoppingBagCheck /><h2>Catálogo em atualização</h2
                ><p>Nenhum produto disponível neste momento.</p></div
              >
              <div v-else-if="!filteredProducts.length" class="empty-menu"
                ><Search /><h2>Nenhum produto encontrado</h2
                ><p>Tente outro nome, índice ou chave.</p
                ><button class="filter-reset" @click="clearFilters"
                  >Limpar filtros</button
                ></div
              >
            </div>
            <footer class="order-footer selection-footer"
              ><div class="selection-primary"
                ><div class="selection-total"
                  ><span
                    >Total · {{ count }}
                    {{ count === 1 ? "item" : "itens" }}</span
                  ><strong>{{ currency.format(total) }}</strong></div
                ><Button
                  class="confirm-button"
                  :loading="pendingVisible"
                  :disabled="pending || !validSelection"
                  @click="review"
                  >{{ pending ? "Revisando…" : "Revisar compra" }}</Button
                ></div
              ><div class="selection-actions"
                ><button
                  class="cancel-button"
                  :disabled="pending"
                  @click="close"
                  >Cancelar atendimento</button
                ><button
                  class="selection-reset"
                  :disabled="pending || !count"
                  @click="reset"
                  ><Refresh /> Limpar seleção</button
                ></div
              ></footer
            >
          </template>

          <template v-else-if="mode === 'review'">
            <div class="flow-steps"
              ><span>01 · Catálogo</span><strong>02 · Revisão</strong
              ><span>03 · Finalização</span></div
            >
            <div class="menu-intro"
              ><span class="eyebrow">REVISÃO</span><h1>Confira sua compra</h1
              ><p>Revise os itens antes de confirmar o pagamento.</p></div
            >
            <div class="product-list review-list"
              ><article
                v-for="line in quote.Items"
                :key="line.Item"
                class="review-row"
                ><img
                  :src="getItemImage(line.Item)"
                  :alt="getItemName(line.Item)"
                  @error="imageError"
                /><div
                  ><h2>{{ getItemName(line.Item) }}</h2
                  ><p
                    >{{ line.Amount }} × {{ currency.format(line.Price) }}</p
                  ></div
                ><strong>{{ currency.format(line.Total) }}</strong></article
              ></div
            >
            <footer class="order-footer selection-footer"
              ><div class="selection-primary"
                ><div class="selection-total"
                  ><span
                    >Total a pagar · {{ quote.Count }}
                    {{ quote.Count === 1 ? "item" : "itens" }}</span
                  ><strong>{{ currency.format(quote.Total) }}</strong></div
                ><Button
                  class="confirm-button"
                  :disabled="pending"
                  :loading="pendingVisible"
                  @click="purchase"
                  ><Check v-if="!pending" />{{
                    pending ? "Processando pagamento…" : "Confirmar e pagar"
                  }}</Button
                ></div
              ><div class="selection-actions"
                ><button class="cancel-button" :disabled="pending" @click="back"
                  >Voltar ao catálogo</button
                ><p class="review-payment"
                  >Pagamento pelo saldo bancário.</p
                ></div
              ></footer
            >
          </template>

          <template v-else-if="mode === 'stock'">
            <div class="menu-intro menu-intro--compact">
              <h1>Estoque e preços</h1>
            </div>
            <div class="management-switcher">
              <div
                class="management-tabs"
                role="group"
                aria-label="Área de gerenciamento"
              >
                <button
                  :aria-pressed="managementTab === 'stock'"
                  :disabled="pending"
                  @click="managementTab = 'stock'"
                  >Estoque</button
                >
                <button
                  :aria-pressed="managementTab === 'prices'"
                  :disabled="pending"
                  @click="managementTab = 'prices'"
                >
                  Preços <span v-if="changedPrices">{{ changedPrices }}</span>
                </button>
              </div>
              <p>{{
                managementTab === "stock"
                  ? "Movimente os itens entre a mochila e o estoque."
                  : "Ajuste os valores e salve cada produto. Limite de ±15% do padrão."
              }}</p>
            </div>
            <CatalogFilters
              v-model:search="search"
              v-model:category="category"
              :categories="categories"
              :disabled="pending"
              @focus-search="focusSearch"
            />
            <div ref="productList" class="product-list management-list">
              <article
                v-for="product in filteredProducts"
                :key="product.Item"
                class="management-card"
              >
                <div class="stock-row-heading">
                  <div class="product-image"
                    ><img
                      :src="product.Image"
                      :alt="product.Name"
                      loading="lazy"
                      @error="imageError"
                  /></div>
                  <div class="product-copy">
                    <h2>{{ product.Name }}</h2>
                    <p v-if="managementTab === 'prices'"
                      >Preço atual
                      <strong>{{ currency.format(product.Price) }}</strong></p
                    >
                    <p v-else>{{ product.Item }}</p>
                  </div>
                </div>
                <template v-if="managementTab === 'stock'">
                  <div class="stock-balances">
                    <div
                      ><span>No estoque</span
                      ><strong>{{ stored[product.Item] || 0 }}</strong></div
                    >
                    <div
                      ><span>Na mochila</span
                      ><strong>{{ inventory[product.Item] || 0 }}</strong></div
                    >
                  </div>
                  <p
                    v-if="
                      (stored[product.Item] || 0) >
                      (available[product.Item] || 0)
                    "
                    class="stock-damaged"
                  >
                    Vencidos ou danificados:
                    {{ stored[product.Item] - (available[product.Item] || 0) }}.
                    Não disponíveis para venda.
                  </p>
                  <div class="stock-quantity-row">
                    <span>Quantidade</span>
                    <div class="stock-quantity">
                      <button
                        :disabled="
                          pending || (transferAmounts[product.Item] || 1) <= 1
                        "
                        :title="`Diminuir 10 unidades de ${product.Name}`"
                        @click="transferQuantity(product.Item, -10)"
                        >−10</button
                      >
                      <button
                        :disabled="
                          pending || (transferAmounts[product.Item] || 1) <= 1
                        "
                        :title="`Diminuir transferência de ${product.Name}`"
                        @click="transferQuantity(product.Item, -1)"
                        ><Minus
                      /></button>
                      <output>{{ transferAmounts[product.Item] || 1 }}</output>
                      <button
                        :disabled="
                          pending ||
                          (transferAmounts[product.Item] || 1) >= transferLimit
                        "
                        :title="`Aumentar transferência de ${product.Name}`"
                        @click="transferQuantity(product.Item, 1)"
                        ><Plus
                      /></button>
                      <button
                        :disabled="
                          pending ||
                          (transferAmounts[product.Item] || 1) >= transferLimit
                        "
                        :title="`Aumentar 10 unidades de ${product.Name}`"
                        @click="transferQuantity(product.Item, 10)"
                        >+10</button
                      >
                    </div>
                  </div>
                  <div class="stock-transfer-actions">
                    <Button
                      class="stock-withdraw"
                      :loading="
                        pendingVisible &&
                        activeTransfer === `${product.Item}:Withdraw`
                      "
                      :disabled="
                        pending ||
                        (stored[product.Item] || 0) <
                          (transferAmounts[product.Item] || 1)
                      "
                      @click="transfer(product.Item, 'Withdraw')"
                    >
                      {{
                        pending && activeTransfer === `${product.Item}:Withdraw`
                          ? "Retirando…"
                          : "Retirar para mochila"
                      }}
                    </Button>
                    <Button
                      class="stock-deposit"
                      :loading="
                        pendingVisible &&
                        activeTransfer === `${product.Item}:Deposit`
                      "
                      :disabled="
                        pending ||
                        (inventory[product.Item] || 0) <
                          (transferAmounts[product.Item] || 1)
                      "
                      @click="transfer(product.Item, 'Deposit')"
                    >
                      {{
                        pending && activeTransfer === `${product.Item}:Deposit`
                          ? "Abastecendo…"
                          : "Abastecer estoque"
                      }}
                    </Button>
                  </div>
                </template>
                <div v-else class="stock-pricing">
                  <div class="stock-price-heading">
                    <span>Novo preço de venda</span>
                    <span
                      v-if="
                        (priceDrafts[product.Item] ?? product.Price) !==
                        product.Price
                      "
                      class="stock-price-draft"
                      >Não salvo</span
                    >
                  </div>
                  <div class="stock-price-stepper">
                    <button
                      :disabled="
                        pending ||
                        (priceDrafts[product.Item] ?? product.Price) <=
                          product.MinPrice
                      "
                      :title="`Diminuir preço de ${product.Name}`"
                      @click="
                        changePrice(
                          product,
                          (priceDrafts[product.Item] ?? product.Price) - 1,
                        )
                      "
                      ><Minus
                    /></button>
                    <output>{{
                      currency.format(
                        priceDrafts[product.Item] ?? product.Price,
                      )
                    }}</output>
                    <button
                      :disabled="
                        pending ||
                        (priceDrafts[product.Item] ?? product.Price) >=
                          product.MaxPrice
                      "
                      :title="`Aumentar preço de ${product.Name}`"
                      @click="
                        changePrice(
                          product,
                          (priceDrafts[product.Item] ?? product.Price) + 1,
                        )
                      "
                      ><Plus
                    /></button>
                  </div>
                  <div
                    class="stock-price-presets"
                    role="group"
                    :aria-label="`Atalhos de preço de ${product.Name}`"
                  >
                    <button
                      v-for="percent in pricePresets"
                      :key="percent"
                      :disabled="pending"
                      :aria-pressed="
                        (priceDrafts[product.Item] ?? product.Price) ===
                        pricePreset(product, percent)
                      "
                      :title="`${percent === 0 ? 'Preço padrão' : percent + '% do padrão'}: ${currency.format(pricePreset(product, percent))}`"
                      @click="
                        changePrice(product, pricePreset(product, percent))
                      "
                    >
                      {{
                        percent === 0
                          ? "Padrão"
                          : `${percent > 0 ? "+" : ""}${percent}%`
                      }}
                    </button>
                  </div>
                  <div class="stock-price-bottom">
                    <p class="stock-price-bounds"
                      >Permitido<br /><strong
                        >{{ currency.format(product.MinPrice) }} a
                        {{ currency.format(product.MaxPrice) }}</strong
                      ></p
                    >
                    <Button
                      class="stock-deposit stock-price-save"
                      :loading="
                        pendingVisible &&
                        activeTransfer === `${product.Item}:Price`
                      "
                      :disabled="
                        pending ||
                        (priceDrafts[product.Item] ?? product.Price) ===
                          product.Price
                      "
                      @click="savePrice(product)"
                    >
                      {{
                        pending && activeTransfer === `${product.Item}:Price`
                          ? "Salvando…"
                          : "Salvar preço"
                      }}
                    </Button>
                  </div>
                </div>
              </article>
              <div v-if="!products.length" class="empty-menu"
                ><p>Não há produtos neste catálogo.</p></div
              >
              <div v-else-if="!filteredProducts.length" class="empty-menu">
                <Search /><h2>Nenhum produto encontrado</h2
                ><p>Tente outro nome, índice ou chave.</p>
                <button class="filter-reset" @click="clearFilters"
                  >Limpar filtros</button
                >
              </div>
            </div>
            <footer class="management-footer">
              <span>{{
                managementTab === "stock"
                  ? "Os itens mantêm validade e dados originais."
                  : changedPrices
                    ? changedPrices === 1
                      ? "1 produto com preço não salvo."
                      : `${changedPrices} produtos com preços não salvos.`
                    : "Preços salvos são aplicados às novas compras."
              }}</span>
              <button class="cancel-button" :disabled="pending" @click="close"
                >Encerrar gestão</button
              >
            </footer>
          </template>

          <div v-else-if="mode === 'success'" class="completion-screen">
            <div class="completion-content">
              <div class="completion-heading">
                <div class="completion-icon"><Check /></div>
                <span class="eyebrow">ATENDIMENTO FINALIZADO</span>
                <h1>{{ receipt.Title || "Compra finalizada." }}</h1>
                <p>{{ receipt.Message }}</p>
              </div>
              <div class="completion-receipt">
                <span class="eyebrow">RESUMO DA COMPRA</span>
                <div class="completion-amount">
                  <span>Total pago</span>
                  <strong>{{ currency.format(receipt.Total) }}</strong>
                </div>
                <div class="completion-details">
                  <div
                    ><span>Itens recebidos</span
                    ><strong>{{ receipt.Count }}</strong></div
                  >
                  <div
                    ><span>Pagamento</span><strong>Saldo bancário</strong></div
                  >
                </div>
              </div>
            </div>
            <div class="completion-actions">
              <Button class="confirm-button" @click="close"
                >Concluir atendimento</Button
              >
              <p>Obrigado pela preferência.</p>
              <div class="completion-closing">
                <span
                  >Encerrando automaticamente em {{ receiptRemaining }}s</span
                >
                <div class="completion-countdown">
                  <span
                    :style="{ animationDuration: `${receiptDuration}s` }"
                  ></span>
                </div>
              </div>
            </div>
          </div>
          <div
            v-else-if="booting"
            class="boot-screen"
            role="status"
            aria-label="Preparando o atendimento"
          >
            <div v-if="bootVisible" class="boot-content" aria-hidden="true">
              <div class="boot-copy">
                <span class="skeleton boot-eyebrow"></span>
                <span class="skeleton boot-title"></span>
                <span class="skeleton boot-title boot-title-short"></span>
                <span class="skeleton boot-subtitle"></span>
              </div>
              <div class="boot-art"
                ><span class="skeleton boot-emblem"></span
              ></div>
              <div class="boot-actions"
                ><span class="skeleton boot-instruction"></span
                ><span class="skeleton boot-subtitle"></span
              ></div>
              <p class="boot-caption">Preparando o atendimento…</p>
            </div>
          </div>
          <div v-else class="result-screen"
            ><ShoppingBagCheck class="loading-icon" /><h1>Tela indisponível.</h1
            ><p>{{ error }}</p
            ><button v-if="session" class="cancel-button" @click="close"
              >Encerrar atendimento</button
            ></div
          >
        </div>
      </Transition>
    </section>
  </main>
</template>
