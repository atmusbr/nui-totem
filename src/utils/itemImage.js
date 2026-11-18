import isBrowser from "./isBrowser";

export default function itemImage(index) {
  if (import.meta.env.DEV && isBrowser()) return `./images/${index}.webp`;
  return `nui://vrp/config/inventory/${index}.webp`;
}
