import { createApp } from "vue";
import App from "./App.vue";
import "./style.css";
import isBrowser from "@utils/isBrowser";

async function bootstrap() {
  // A DUI também pode abrir fora do frame ui_page que injeta essa função.
  if (
    typeof GetParentResourceName !== "function" &&
    window.location.hostname.startsWith("cfx-nui-")
  ) {
    window.GetParentResourceName = () => window.location.hostname.slice(8);
  }
  if (import.meta.env.DEV && isBrowser()) await import("./mock/browser");
  createApp(App).mount("#app");
}

bootstrap();
