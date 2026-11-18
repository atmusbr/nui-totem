<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from "vue";
import { useNuiEvent } from "@composables/useNuiEvent";
import fetchNui from "@utils/fetchNui";
import registerTheme from "@utils/registerTheme";
import { theme, getItemDef, getItemName, getItemImage } from "@stores/theme";
import Button from "@components/Button.vue";
import Toasts from "@components/Toasts.vue";
import { notify, clearToasts } from "@stores/notifications";
import Plus from "@icons/Plus.vue";
import Minus from "@icons/Minus.vue";
import Check from "@icons/Check.vue";
import Refresh from "@icons/Refresh.vue";
import ShoppingBagCheck from "@icons/ShoppingBagCheck.vue";

const parameters = new URLSearchParams(window.location.search);
const instance = parameters.get("instance") ?? "Demo";
const isDui = parameters.get("surface") === "screen";
const mode = ref("loading");
const session = ref(null);
const occupied = ref(false);
const name = ref("Autoatendimento");
const subtitle = ref("Escolha seus produtos e faça sua compra.");
const items = ref({});
const cart = ref({});
const error = ref("");
const feedback = ref("");
watch(error, (text) => {
  if (text && mode.value !== "unavailable")
    notify({ type: "vermelho", title: "Atenção", text });
});
watch(feedback, (text) => {
  if (text) notify({ type: "verde", title: "Estoque", text });
});
const pending = ref(false);
const receipt = ref(null);
const quote = ref(null);
const maxItems = ref(30);
const maxAmount = ref(10);
const managedStock = ref(false);
const available = ref({});
const stored = ref({});
const inventory = ref({});
const transferLimit = ref(100);
const transferAmounts = ref({});
let receiptTimer;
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
      Name: getItemName(item),
      Image: getItemImage(item),
      Description: (getItemDef(item)?.Description || "").replace(
        /<[^>]*>/g,
        "",
      ),
      Available: managedStock.value ? (available.value[item] ?? 0) : null,
      Limit: Math.min(
        maxAmount.value,
        getItemDef(item)?.Max ?? maxAmount.value,
        managedStock.value ? (available.value[item] ?? 0) : Infinity,
      ),
    })),
);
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
  receiptTimer = undefined;
}
function catalog(payload) {
  items.value = payload.Items ?? {};
  managedStock.value = payload.ManagedStock === true;
  available.value = payload.Available || {};
  stored.value = payload.Stored || {};
  inventory.value = payload.Inventory || {};
  transferLimit.value = payload.TransferLimit || 100;
}
useNuiEvent("Idle", (payload) => {
  clearToasts();
  clearTimer();
  session.value = null;
  occupied.value = payload?.Occupied === true;
  name.value = payload?.Name || "Autoatendimento";
  subtitle.value = payload?.Subtitle || "Escolha seus produtos aqui.";
  mode.value = "idle";
  pending.value = false;
  cart.value = {};
  receipt.value = null;
  quote.value = null;
  error.value = "";
  feedback.value = "";
});
useNuiEvent("Open", (payload) => {
  clearToasts();
  clearTimer();
  if (
    !payload?.Session ||
    !payload.Items ||
    typeof payload.Items !== "object"
  ) {
    error.value = "O catálogo está indisponível. Feche e tente novamente.";
    mode.value = "unavailable";
    return;
  }
  session.value = payload.Session;
  occupied.value = false;
  name.value = payload.Name || "Autoatendimento";
  subtitle.value = payload.Subtitle || "Escolha seus produtos aqui.";
  catalog(payload);
  maxAmount.value = payload.MaxAmount || 10;
  maxItems.value = payload.MaxItems || 30;
  cart.value = {};
  transferAmounts.value = {};
  error.value = "";
  feedback.value = "";
  receipt.value = null;
  quote.value = null;
  pending.value = false;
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
    if (result?.Success) {
      quote.value = result;
      mode.value = "review";
    } else {
      error.value = result?.Message || "Não foi possível revisar a compra.";
      if (result?.Available) available.value = result.Available;
    }
  } catch {
    if (session.value === token)
      error.value = "Não foi possível revisar a compra. Tente novamente.";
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
    if (result?.Success) {
      receipt.value = result;
      cart.value = {};
      mode.value = "success";
      receiptTimer = setTimeout(
        () => {
          if (session.value === token) close();
        },
        (result.CloseAfter || 15) * 1000,
      );
    } else {
      error.value = result?.Message || "Não foi possível confirmar a compra.";
      if (result?.Available) available.value = result.Available;
      if (result?.ReviewExpired) {
        mode.value = "catalog";
        quote.value = null;
      }
    }
  } catch {
    if (session.value === token)
      error.value = "Confira sua mochila antes de tentar confirmar novamente.";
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
  pending.value = true;
  error.value = "";
  feedback.value = "";
  try {
    const result = await fetchNui("Stock", {
      Instance: instance,
      Session: token,
      Item: item,
      Amount: transferAmounts.value[item] || 1,
      Operation: operation,
    });
    if (session.value !== token) return;
    if (result?.Catalog) catalog(result.Catalog);
    if (result?.Success) feedback.value = result.Message;
    else
      error.value = result?.Message || "Não foi possível transferir os itens.";
  } catch {
    if (session.value === token)
      error.value = "Confira a mochila e o estoque antes de tentar novamente.";
  } finally {
    if (session.value === token) pending.value = false;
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
    await fetchNui("Ready", { Instance: instance });
  } catch {
    mode.value = "unavailable";
    error.value = "Tela indisponível. Feche e tente novamente.";
  }
});
onBeforeUnmount(() => {
  clearToasts();
  clearTimer();
  window.removeEventListener("keydown", keydown);
});
</script>

<template>
  <main class="screen-shell" :class="{ 'dui-surface': isDui }">
    <section
      class="kiosk"
      :class="{ 'is-grayscale': theme.grayscale }"
      :data-state="mode"
    >
      <Toasts />
      <header class="kiosk-header"
        ><div class="brand-symbol"><ShoppingBagCheck /></div
        ><div class="brand-copy"
          ><strong>{{ name }}</strong
          ><span>AUTOATENDIMENTO</span></div
        ></header
      >

      <div v-if="mode === 'idle'" class="standby">
        <span class="eyebrow">{{
          occupied ? "ATENDIMENTO EM ANDAMENTO" : "BEM-VINDO"
        }}</span>
        <h1
          >{{ occupied ? "Totem" : "Sua compra," }}<br />{{
            occupied ? "em uso." : "por aqui."
          }}</h1
        >
        <p>{{
          occupied ? "Aguarde a pessoa concluir o atendimento." : subtitle
        }}</p>
        <div class="standby-art"
          ><span class="food-orbit"></span
          ><ShoppingBagCheck class="standby-symbol"
        /></div>
        <Button
          v-if="session && !occupied"
          class="confirm-button"
          @click="mode = 'catalog'"
          >Iniciar atendimento</Button
        >
        <div v-else class="standby-instruction">{{
          occupied
            ? "O totem será liberado ao final do atendimento."
            : "Use a interação do totem para começar."
        }}</div>
        <button v-if="session" class="standby-cancel" @click="close"
          >Cancelar atendimento</button
        >
        <span class="standby-footer">ESCOLHA. REVISE. CONFIRME.</span>
      </div>

      <template v-else-if="mode === 'catalog'">
        <div class="flow-steps"
          ><strong>01 · Catálogo</strong><span>02 · Revisão</span
          ><span>03 · Finalização</span></div
        >
        <div class="menu-intro"
          ><span class="eyebrow">CATÁLOGO</span><h1>Escolha seus produtos</h1
          ><p>Ajuste as quantidades e avance para revisar.</p></div
        >
        <div class="product-list">
          <article
            v-for="product in products"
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
              ><p v-if="product.Description">{{ product.Description }}</p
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
        </div>
        <footer class="order-footer"
          ><div class="order-caption"
            ><span>SUA SELEÇÃO</span
            ><button :disabled="pending || !count" @click="reset"
              ><Refresh /> Recomeçar</button
            ></div
          ><div class="order-count"
            ><span>Itens selecionados</span><strong>{{ count }}</strong></div
          ><div class="order-total"
            ><span>Total</span
            ><strong>{{ currency.format(total) }}</strong></div
          ><Button
            class="confirm-button"
            :disabled="pending || !validSelection"
            @click="review"
            >{{ pending ? "Revisando…" : "Revisar compra" }}</Button
          ><button class="cancel-button" :disabled="pending" @click="close"
            >Cancelar atendimento</button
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
              ><p>{{ line.Amount }} × {{ currency.format(line.Price) }}</p></div
            ><strong>{{ currency.format(line.Total) }}</strong></article
          ></div
        >
        <footer class="order-footer"
          ><div class="order-count"
            ><span>Quantidade total</span
            ><strong>{{ quote.Count }}</strong></div
          ><div class="order-total"
            ><span>Total a pagar</span
            ><strong>{{ currency.format(quote.Total) }}</strong></div
          ><p class="review-payment"
            >Pagamento com dinheiro ou saldo bancário.</p
          ><Button class="confirm-button" :disabled="pending" @click="purchase"
            ><Check v-if="!pending" />{{
              pending ? "Processando pagamento…" : "Confirmar e pagar"
            }}</Button
          ><button class="cancel-button" :disabled="pending" @click="back"
            >Voltar ao catálogo</button
          ></footer
        >
      </template>

      <template v-else-if="mode === 'stock'">
        <div class="menu-intro"
          ><span class="eyebrow">GESTÃO DO ESTABELECIMENTO</span><h1>Estoque</h1
          ><p>Abasteça com itens da mochila ou retire produtos.</p></div
        >
        <div class="product-list"
          ><article
            v-for="product in products"
            :key="product.Item"
            class="stock-row"
            ><div class="stock-row-heading"
              ><div class="product-image"
                ><img
                  :src="product.Image"
                  :alt="product.Name"
                  @error="imageError" /></div
              ><div class="product-copy"
                ><h2>{{ product.Name }}</h2
                ><p
                  >Disponível:
                  <strong>{{ available[product.Item] || 0 }}</strong> · Mochila:
                  <strong>{{ inventory[product.Item] || 0 }}</strong></p
                ><p
                  v-if="
                    (stored[product.Item] || 0) > (available[product.Item] || 0)
                  "
                  class="expired-stock"
                  >Vencidos ou danificados:
                  {{ stored[product.Item] - (available[product.Item] || 0) }}</p
                ></div
              ></div
            ><div class="stock-controls"
              ><div class="quantity"
                ><button
                  :disabled="
                    pending || (transferAmounts[product.Item] || 1) <= 1
                  "
                  :title="`Diminuir transferência de ${product.Name}`"
                  @click="transferQuantity(product.Item, -1)"
                  ><Minus /></button
                ><output>{{ transferAmounts[product.Item] || 1 }}</output
                ><button
                  :disabled="
                    pending ||
                    (transferAmounts[product.Item] || 1) >= transferLimit
                  "
                  :title="`Aumentar transferência de ${product.Name}`"
                  @click="transferQuantity(product.Item, 1)"
                  ><Plus /></button></div
              ><button
                class="stock-withdraw"
                :disabled="
                  pending ||
                  (stored[product.Item] || 0) <
                    (transferAmounts[product.Item] || 1)
                "
                @click="transfer(product.Item, 'Withdraw')"
                >Retirar</button
              ><Button
                class="stock-deposit"
                :disabled="
                  pending ||
                  (inventory[product.Item] || 0) <
                    (transferAmounts[product.Item] || 1)
                "
                @click="transfer(product.Item, 'Deposit')"
                >Abastecer</Button
              ></div
            ></article
          ><div v-if="!products.length" class="empty-menu"
            ><p>Não há produtos neste catálogo.</p></div
          ></div
        >
        <footer class="order-footer"
          ><p class="review-payment"
            >Os itens mantêm a validade e os dados originais.</p
          ><button class="cancel-button" :disabled="pending" @click="close"
            >Encerrar gestão de estoque</button
          ></footer
        >
      </template>

      <div v-else-if="mode === 'success'" class="result-screen"
        ><div class="result-icon"><ShoppingBagCheck /></div
        ><span class="eyebrow">ATENDIMENTO FINALIZADO</span
        ><h1>{{ receipt.Title || "Compra finalizada." }}</h1
        ><p>{{ receipt.Message }}</p
        ><div class="receipt"
          ><div
            ><span>Itens</span><strong>{{ receipt.Count }}</strong></div
          ><div
            ><span>Total pago</span
            ><strong>{{ currency.format(receipt.Total) }}</strong></div
          ></div
        ><Button class="confirm-button" @click="close"
          >Concluir atendimento <Check /></Button
        ><span class="result-footnote">Obrigado pela preferência.</span></div
      >
      <div v-else class="result-screen"
        ><ShoppingBagCheck class="loading-icon" /><h1>{{
          mode === "loading" ? "Só um instante." : "Tela indisponível."
        }}</h1
        ><p>{{ mode === "loading" ? "Preparando o atendimento…" : error }}</p
        ><button v-if="session" class="cancel-button" @click="close"
          >Encerrar atendimento</button
        ></div
      >
    </section>
  </main>
</template>
