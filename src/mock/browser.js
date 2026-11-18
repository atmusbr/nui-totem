import { theme } from "@stores/theme";

const parameters = new URLSearchParams(window.location.search);
const instance = parameters.get("instance") ?? "Demo";
const scenario = parameters.get("case");
window.GetParentResourceName = () => "totem";
document.body.style.background = "#23291f";
const food = { hamburger: 850, hotdog: 800, fries: 650, water: 350 };
const mechanic = { toolbox: 1500, tyres: 1000 };
const definitions = {
  hamburger: { Name: "Hambúrguer", Index: "hamburger", Max: 2 },
  hotdog: { Name: "Cachorro-Quente", Index: "hotdog", Max: 2 },
  fries: { Name: "Fritas", Index: "fries", Max: 10 },
  water: { Name: "Garrafa de Água", Index: "water", Max: 2 },
  toolbox: { Name: "Caixa de ferramentas", Index: "toolbox", Max: 10 },
  tyres: { Name: "Pneu", Index: "tyres", Max: 10 },
};
if (scenario === "broken") definitions.hamburger.Index = "missing";
let sequence = 0;
let currentProducts = scenario === "mechanic" ? mechanic : food;
let managed = ["stock", "manage", "sold-out"].includes(scenario);
let available =
  scenario === "sold-out"
    ? {}
    : { hamburger: 2, hotdog: 1, fries: 15, water: 2 };
let stored = { ...available };
let inventory = { hamburger: 2, hotdog: 2, fries: 5, water: 2 };
let currentQuote;
let failPurchase = scenario === "failure";
const color = scenario === "grayscale" ? "#999999" : "#5865f2";
const post = (Action, Payload) => window.postMessage({ Action, Payload }, "*");
const idle = (occupied = false) =>
  post("Idle", {
    Name: "Autoatendimento",
    Subtitle: "Escolha seus produtos aqui.",
    Occupied: occupied,
  });
const data = (overrides = {}) => ({
  Name: scenario === "mechanic" ? "Peças e ferramentas" : "Autoatendimento",
  Subtitle: "Escolha os produtos e faça sua compra.",
  Items: currentProducts,
  MaxItems: 30,
  MaxAmount: 10,
  Instance: instance,
  Session: `Demo:${sequence}`,
  Mode: scenario === "manage" ? "Stock" : "Customer",
  ManagedStock: managed,
  Available: managed ? available : false,
  Stored: stored,
  Inventory: inventory,
  TransferLimit: 100,
  ...overrides,
});
const open = (overrides = {}) => {
  sequence += 1;
  currentProducts = overrides.Items ?? currentProducts;
  currentQuote = null;
  post("Open", data(overrides));
};
const originalFetch = window.fetch.bind(window);
window.fetch = async (url, options) => {
  const address = typeof url === "string" ? url : url.url;
  if (!/^https:\/\/(totem|vrp)\//.test(address))
    return originalFetch(url, options);
  const method = new URL(address).pathname.slice(1);
  const request = JSON.parse(options?.body || "{}");
  let result = true;
  if (method === "Theme")
    result = { main: color, mainText: "#ffffff", items: definitions };
  if (method === "Ready")
    setTimeout(() => {
      if (scenario === "idle") idle();
      else if (scenario === "occupied") idle(true);
      else if (scenario === "empty") open({ Items: {} });
      else if (scenario === "invalid") post("Open", null);
      else if (scenario === "long") window.nui.long();
      else open();
    }, 80);
  if (method === "Close") {
    idle();
    post("Input", { Active: false });
  }
  if (method === "Review") {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const lines = Object.entries(request.Items).map(([Item, Amount]) => ({
      Item,
      Amount,
      Price: currentProducts[Item],
      Total: currentProducts[Item] * Amount,
    }));
    currentQuote = {
      Success: true,
      Quote: `Quote:${sequence}`,
      Items: lines,
      Count: lines.reduce((sum, line) => sum + line.Amount, 0),
      Total: lines.reduce((sum, line) => sum + line.Total, 0),
    };
    result = currentQuote;
  }
  if (method === "Purchase") {
    await new Promise((resolve) => setTimeout(resolve, 650));
    if (!currentQuote || request.Quote !== currentQuote.Quote)
      result = {
        Success: false,
        Message: "Revise sua compra antes de confirmar.",
        ReviewExpired: true,
      };
    else if (failPurchase)
      result = {
        Success: false,
        Message: "Saldo insuficiente para concluir a compra.",
      };
    else {
      result = {
        Success: true,
        Title: "Compra finalizada.",
        Message: "Seus produtos foram entregues na mochila.",
        Count: currentQuote.Count,
        Total: currentQuote.Total,
        CloseAfter: 15,
      };
      currentQuote = null;
    }
  }
  if (method === "Stock") {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const { Item, Amount, Operation } = request;
    const from = Operation === "Deposit" ? inventory : stored;
    if ((from[Item] || 0) < Amount)
      result = { Success: false, Message: "Quantidade insuficiente." };
    else {
      const direction = Operation === "Deposit" ? 1 : -1;
      stored = { ...stored, [Item]: (stored[Item] || 0) + direction * Amount };
      available = {
        ...available,
        [Item]: (available[Item] || 0) + direction * Amount,
      };
      inventory = {
        ...inventory,
        [Item]: (inventory[Item] || 0) - direction * Amount,
      };
      result = {
        Success: true,
        Message:
          Operation === "Deposit"
            ? "Estoque abastecido."
            : "Itens retirados do estoque.",
        Catalog: data(),
      };
    }
  }
  return new Response(JSON.stringify(result), {
    headers: { "Content-Type": "application/json" },
  });
};
window.nui = {
  open,
  idle,
  empty: () => open({ Items: {} }),
  invalid: () => post("Open", null),
  stock: () => {
    managed = true;
    open({ Mode: "Stock" });
  },
  occupied: () => idle(true),
  failure: (value = true) => {
    failPurchase = value;
  },
  long: () => {
    const items = {};
    for (let index = 0; index < 30; index += 1) {
      const item = `test_${index}`;
      definitions[item] = {
        Name: "Nome de produto muito longo para testar a quebra de linha",
        Index: Object.keys(food)[index % 4],
        Description: "Descrição do catálogo central de itens.",
        Max: 10,
      };
      items[item] = 9999999;
    }
    theme.value.items = { ...definitions };
    open({ Items: items });
  },
  message: post,
};
if (parameters.get("surface") === "input")
  setTimeout(
    () =>
      post("Input", {
        Active: true,
        Instance: instance,
        Session: "Demo:input",
      }),
    80,
  );
