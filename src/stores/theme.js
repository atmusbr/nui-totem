import { ref } from "vue";
import itemImage from "@utils/itemImage";

/**
 * Estado reativo de tema. Preenchido por `registerTheme`:
 * - `grayscale` quando a cor principal é dessaturada;
 * - `currency`, `groups` (variáveis textuais vindas do server).
 */
export const theme = ref({ grayscale: false, items: {} });

export const getItemDef = (key) =>
  theme.value.items?.[String(key).split("-")[0]] ?? null;

export const getItemName = (key) => getItemDef(key)?.Name || key;

export const getItemImage = (key) => {
  const index = getItemDef(key)?.Index;
  return index != null ? itemImage(index) : "./images/unknown.webp";
};
