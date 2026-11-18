export function normalizeSearch(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
}

export function filterProducts(products, search, category) {
  const words = normalizeSearch(search).split(/\s+/).filter(Boolean);
  return products.filter((product) => {
    if (category !== "all" && product.Category !== category) return false;
    const text = normalizeSearch(
      `${product.Name} ${product.Item} ${product.Index}`,
    );
    return words.every((word) => text.includes(word));
  });
}
