/**
 * Realiza uma chamada NUI para o resource do FiveM via fetch nativo.
 * @param {string} method - Nome do callback NUI registrado no client.
 * @param {object} [data] - Dados enviados no corpo da requisição.
 * @param {string} [resource] - Nome do resource (sobrescreve o detectado).
 * @returns {Promise<any>} Resposta (JSON) do callback.
 * @throws {Error} Quando a resposta HTTP não for ok.
 */
export default async function fetchNui(method, data, resource) {
  const resourceName =
    resource ??
    (typeof GetParentResourceName === "function"
      ? GetParentResourceName()
      : "nui-fallback");

  const response = await fetch(`https://${resourceName}/${String(method)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data ?? {}),
  });

  if (!response.ok) {
    throw new Error(`HTTP error on ${String(method)}: ${response.status}`);
  }

  return await response.json();
}
