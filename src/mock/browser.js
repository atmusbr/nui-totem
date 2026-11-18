/**
 * Mock de ambiente NUI (FiveM) para desenvolvimento no navegador.
 * Simula resource name, callbacks, eventos, tema e cena de fundo.
 * O guard também impede sua ativação no CEF; o build remove este módulo.
 */
import isBrowser from "@utils/isBrowser";

if (import.meta.env.DEV && isBrowser()) {
  const THEME_URL = "https://cdn.atmus.dev.br/theme.json";
  const BACKGROUND_URL = "https://cdn.atmus.dev.br/background-blur.jpg";
  const FAVICON_URL = "https://cdn.atmus.dev.br/favicon.png";
  const parameters = new URLSearchParams(window.location.search);
  const instance = parameters.get("instance") ?? "Demo";
  const scenario = parameters.get("case");

  // 1) Resource name usado por fetchNui e registerTheme.
  if (typeof window.GetParentResourceName !== "function") {
    window.GetParentResourceName = () => "totem";
  }

  const FOOD = { hamburger: 850, hotdog: 800, fries: 650, water: 350 };
  const MECHANIC = { toolbox: 1500, tyres: 1000 };
  const FALLBACK_ITEMS = {
    hamburger: {
      Name: "Hambúrguer",
      Index: "hamburger",
      Category: "Consumível",
      Max: 2,
    },
    hotdog: {
      Name: "Cachorro-Quente",
      Index: "hotdog",
      Category: "Consumível",
      Max: 2,
    },
    fries: { Name: "Fritas", Index: "fries", Category: "Consumível", Max: 10 },
    water: {
      Name: "Garrafa de Água",
      Index: "water",
      Category: "Consumível",
      Max: 2,
    },
    toolbox: {
      Name: "Caixa de ferramentas",
      Index: "toolbox",
      Category: "Ferramentas",
      Max: 10,
    },
    tyres: { Name: "Pneu", Index: "tyres", Category: "Peças", Max: 10 },
  };
  const LONG_ITEMS = {};
  for (let index = 0; index < 30; index += 1) {
    const item = `test_${index}`;
    FALLBACK_ITEMS[item] = {
      Name: "Nome de produto muito longo para testar a quebra de linha",
      Index: Object.keys(FOOD)[index % 4],
      Description: "Descrição do catálogo central de itens.",
      Max: 10,
      Category:
        index % 3 === 0
          ? "Ferramentas"
          : index % 3 === 1
            ? "Consumível"
            : "Peças",
    };
    LONG_ITEMS[item] = 9999999;
  }

  const businessName =
    parameters.get("business") ||
    (scenario === "burgershot"
      ? "Burgershot"
      : scenario === "mechanic"
        ? "Peças e ferramentas"
        : "Autoatendimento");
  let sequence = 0;
  let session = null;
  let mode = "Customer";
  const defaultProducts = scenario === "mechanic" ? MECHANIC : FOOD;
  let products = defaultProducts;
  const prices = {};
  const currentPrices = () =>
    Object.fromEntries(
      Object.entries(products).map(([item, base]) => [
        item,
        managed ? (prices[item] ?? base) : base,
      ]),
    );
  let managed = ["stock", "manage", "sold-out", "burgershot"].includes(
    scenario,
  );
  let available =
    scenario === "sold-out"
      ? {}
      : { hamburger: 2, hotdog: 1, fries: 15, water: 2 };
  let stored = { ...available };
  let inventory = { hamburger: 2, hotdog: 2, fries: 5, water: 2 };
  let quote = null;
  let completed = false;
  let purchaseFailure = scenario === "failure";
  let latency = parameters.has("latency")
    ? Math.max(0, Number(parameters.get("latency")) || 0)
    : null;
  const wait = (fallback) =>
    new Promise((resolve) => setTimeout(resolve, latency ?? fallback));
  const send = (Action, Payload) =>
    window.postMessage({ Action, Payload }, "*");
  const notice = (Message, Type = "amarelo") =>
    send("Notify", { Session: session, Title: "Totem", Message, Type });
  const catalog = (overrides = {}) => ({
    Instance: instance,
    Session: session,
    Name: businessName,
    Subtitle: "Escolha os produtos e faça sua compra.",
    Items: currentPrices(),
    MaxItems: 30,
    MaxAmount: 10,
    Mode: mode,
    ManagedStock: managed,
    Available: managed ? available : false,
    Stored: stored,
    Inventory: inventory,
    TransferLimit: 100,
    DefaultPrices: mode === "Stock" ? products : undefined,
    ...overrides,
  });
  const idle = (occupied = false) => {
    session = null;
    quote = null;
    completed = false;
    send("Idle", {
      Name: businessName,
      Subtitle: "Escolha seus produtos aqui.",
      Occupied: occupied,
    });
  };
  const open = (overrides = {}) => {
    session = `Demo:${++sequence}`;
    quote = null;
    completed = false;
    products = overrides.Items ?? defaultProducts;
    mode = overrides.Mode || "Customer";
    if (parameters.get("surface") === "input")
      send("Input", { Instance: instance, Session: session });
    else send("Open", catalog(overrides));
  };

  // 2) Tema central em cache e mapa de callbacks por resource.
  const realFetch = window.fetch.bind(window);
  let themeCache = null;
  const getTheme = async () => {
    if (themeCache) return themeCache;
    try {
      const response = await realFetch(THEME_URL);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      themeCache = await response.json();
    } catch (error) {
      console.warn("[mock] falha ao buscar theme.json, usando defaults", error);
      themeCache = {};
    }
    themeCache.main ||= "#5865f2";
    themeCache.mainText ||= "#ffffff";
    themeCache.items = { ...FALLBACK_ITEMS, ...themeCache.items };
    if (scenario === "grayscale") {
      themeCache.main = "#999999";
      themeCache.scripts = {
        ...themeCache.scripts,
        totem: { ...themeCache.scripts?.totem, main: "#999999" },
      };
    }
    if (scenario === "broken")
      themeCache.items.hamburger = {
        ...themeCache.items.hamburger,
        Index: "missing",
      };
    return themeCache;
  };

  const callbacks = {
    vrp: {
      Theme: async () => {
        await wait(scenario === "loading" ? 1200 : 0);
        return getTheme();
      },
    },
    totem: {
      Ready: () => {
        // A DUI aguarda Ready antes de receber Idle/Open, como no client.
        setTimeout(seed, 50);
        return true;
      },
      Close: (body) => {
        console.log("[mock] Close", body);
        if (!body.Session || body.Session === session) {
          idle();
          send("Input", false);
        }
        return true;
      },
      Pointer: () => true,
      Keyboard: (body) => {
        if (body.Session !== session) return false;
        send(
          "Keyboard",
          body.Value === false
            ? false
            : { Instance: instance, Session: session, Value: body.Value },
        );
        return true;
      },
      Text: (body) => {
        if (body.Session !== session) return false;
        send("Search", { Session: session, Value: body.Value });
        return true;
      },
      Review: async (body) => {
        const token = session;
        await wait(250);
        if (
          !token ||
          body.Session !== token ||
          session !== token ||
          mode !== "Customer" ||
          completed
        )
          return false;
        const entries = Object.entries(body.Items || {});
        if (
          !entries.length ||
          entries.some(
            ([item, amount]) =>
              !products[item] ||
              !Number.isInteger(amount) ||
              amount < 1 ||
              amount > 10,
          )
        ) {
          notice("Seleção inválida.");
          return false;
        }
        if (
          managed &&
          entries.some(([item, amount]) => amount > (available[item] || 0))
        ) {
          send("Catalog", catalog());
          notice("Estoque insuficiente. Atualize a seleção.");
          return false;
        }
        const lines = entries.map(([Item, Amount]) => ({
          Item,
          Amount,
          Price: currentPrices()[Item],
          Total: currentPrices()[Item] * Amount,
        }));
        quote = {
          Quote: `Quote:${++sequence}`,
          Items: lines,
          Count: lines.reduce((sum, line) => sum + line.Amount, 0),
          Total: lines.reduce((sum, line) => sum + line.Total, 0),
        };
        return quote;
      },
      Purchase: async (body) => {
        const token = session;
        await wait(650);
        if (!token || token !== session || body.Session !== token || completed)
          return false;
        if (!quote || quote.Quote !== body.Quote) {
          send("Catalog", { ...catalog(), ReviewExpired: true });
          notice("Revise sua compra antes de confirmar.");
          return false;
        }
        if (
          quote.Items.some((line) => line.Price !== currentPrices()[line.Item])
        ) {
          send("Catalog", { ...catalog(), ReviewExpired: true });
          notice("Os preços mudaram. Revise a compra novamente.");
          return false;
        }
        if (purchaseFailure) {
          notice("Saldo insuficiente para concluir a compra.");
          return false;
        }
        if (
          managed &&
          quote.Items.some((line) => line.Amount > (available[line.Item] || 0))
        ) {
          send("Catalog", { ...catalog(), ReviewExpired: true });
          notice("O estoque mudou. Revise sua compra.");
          return false;
        }
        if (managed)
          for (const line of quote.Items) {
            available[line.Item] -= line.Amount;
            stored[line.Item] -= line.Amount;
            inventory[line.Item] = (inventory[line.Item] || 0) + line.Amount;
          }
        const result = {
          Title: "Compra finalizada.",
          Message: "Seus produtos foram entregues na mochila.",
          Count: quote.Count,
          Total: quote.Total,
          CloseAfter: 15,
        };
        quote = null;
        completed = true;
        return result;
      },
      Price: async (body) => {
        const token = session;
        await wait(300);
        if (
          !token ||
          body.Session !== token ||
          session !== token ||
          mode !== "Stock" ||
          !managed
        )
          return false;
        const base = products[body.Item];
        if (!base || !Number.isInteger(body.Price)) {
          notice("Preço inválido.");
          return false;
        }
        const minimum = Math.max(1, Math.ceil((base * 85) / 100));
        const maximum = Math.floor((base * 115) / 100);
        if (body.Price < minimum || body.Price > maximum) {
          notice(
            `O preço deve ficar entre R$ ${minimum} e R$ ${maximum} (até 15% do padrão).`,
          );
          return false;
        }
        prices[body.Item] = body.Price;
        notice("Preço atualizado.", "verde");
        return catalog();
      },
      Stock: async (body) => {
        const token = session;
        await wait(300);
        if (
          !token ||
          token !== session ||
          body.Session !== token ||
          mode !== "Stock"
        )
          return false;
        const { Item, Amount, Operation } = body;
        if (
          !products[Item] ||
          !Number.isInteger(Amount) ||
          Amount < 1 ||
          Amount > 100 ||
          !["Deposit", "Withdraw"].includes(Operation)
        ) {
          notice("Transferência inválida.");
          return false;
        }
        const from = Operation === "Deposit" ? inventory : stored;
        if ((from[Item] || 0) < Amount) {
          notice("Quantidade insuficiente.");
          return false;
        }
        const direction = Operation === "Deposit" ? 1 : -1;
        stored[Item] = (stored[Item] || 0) + direction * Amount;
        available[Item] = (available[Item] || 0) + direction * Amount;
        inventory[Item] = (inventory[Item] || 0) - direction * Amount;
        notice(
          Operation === "Deposit"
            ? "Estoque abastecido."
            : "Itens retirados do estoque.",
          "verde",
        );
        return catalog();
      },
    },
  };

  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : (input?.url ?? "");
    const match = /^https?:\/\/(totem|vrp|nui-fallback)\/(.+)$/.exec(url);
    if (!match) return realFetch(input, init);
    const [, resource, method] = match;
    let body = {};
    try {
      if (init?.body) body = JSON.parse(init.body);
    } catch {
      /* corpo não-JSON, ignora */
    }
    const handler =
      callbacks[resource === "nui-fallback" ? "totem" : resource]?.[method];
    if (!handler)
      console.warn(`[mock] callback não mockado: ${resource}/${method}`);
    const data = handler ? await handler(body) : {};
    return new Response(JSON.stringify(data ?? null), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  // 3) Mesmos assets de cena usados nas demais NUIs.
  const applyAssets = () => {
    let icon = document.querySelector("link[rel~='icon']");
    if (!icon) {
      icon = document.createElement("link");
      icon.rel = "icon";
      document.head.appendChild(icon);
    }
    icon.href = FAVICON_URL;
    const style = document.body.style;
    style.backgroundImage = `url("${BACKGROUND_URL}")`;
    style.backgroundSize = "cover";
    style.backgroundPosition = "center";
    style.backgroundRepeat = "no-repeat";
  };
  if (document.body) applyAssets();
  else document.addEventListener("DOMContentLoaded", applyAssets);

  // 4) Helpers de eventos e fixtures, documentados no seed.
  window.nui = {
    send,
    open,
    idle,
    close: () => {
      idle();
      send("Input", false);
    },
    stock: (overrides = {}) => {
      managed = true;
      open({ ...overrides, Mode: "Stock" });
    },
    occupied: () => idle(true),
    empty: () => open({ Items: {} }),
    invalid: () => send("Open", null),
    long: () => open({ Items: LONG_ITEMS }),
    failure: (enabled = true) => {
      purchaseFailure = enabled;
    },
    latency: (milliseconds = 1500) => {
      latency = Math.max(0, Number(milliseconds) || 0);
    },
    message: send,
  };
  const seed = () => {
    if (parameters.get("surface") === "input") open();
    else if (scenario === "idle") idle();
    else if (scenario === "occupied") idle(true);
    else if (scenario === "empty") window.nui.empty();
    else if (scenario === "invalid") window.nui.invalid();
    else if (scenario === "long") window.nui.long();
    else if (scenario === "manage") window.nui.stock();
    else open();
    console.log(
      [
        "%c[mock] totem — helpers disponíveis em window.nui:",
        "  nui.open({ Name: 'Burgershot' }) // abre um atendimento; aceita overrides do payload",
        "  nui.close()                    // encerra e volta ao Idle",
        "  nui.idle() / nui.occupied()     // disponível ou ocupado",
        "  nui.stock()                    // gestão de estoque",
        "  nui.empty() / nui.long()        // catálogo vazio ou extenso",
        "  nui.invalid()                  // payload inválido",
        "  nui.failure(true)              // falha de pagamento; false restaura",
        "  nui.latency(1500)              // demora dos próximos callbacks; 0 testa respostas rápidas",
        "  nui.send('Idle', { Name: 'Burgershot' }) // evento customizado",
        "  nui.message(Action, Payload)   // alias de nui.send",
        "  ?case=loading&latency=1500      // carregamento inicial e operações lentas",
      ].join("\n"),
      "font-weight:bold",
    );
  };
  if (parameters.get("surface") === "input") setTimeout(seed, 50);
}
