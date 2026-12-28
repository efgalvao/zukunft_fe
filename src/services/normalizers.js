// src/services/normalizers.js
/**
 * Camada única de compatibilidade com o envelope JSON:API do contrato atual
 * (`api-contract.md`, Fatias 2–9).
 *
 * Todo o conhecimento sobre `{ data: ... }`, `attributes` e envelopes por
 * chave (`{ account: {...} }`, `{ transactions: [...] }`) fica aqui. Os
 * serviços apenas declaram seus mapeamentos de campos. As rotas novas de
 * agregação documentadas em `api-backend-changes.md` respondem JSON plano
 * (`{ "data": ... }`) e por isso não dependem deste arquivo.
 */

/** Garante array mesmo com `null`/`undefined`/objeto. */
export function toArray(value) {
  return Array.isArray(value) ? value : [];
}

/**
 * Extrai uma lista de uma resposta. Aceita, nesta ordem: array puro,
 * `{ data: [] }` e `{ [collectionKey]: [] }`.
 */
export function extractList(data, collectionKey) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (collectionKey && Array.isArray(data?.[collectionKey])) return data[collectionKey];
  return [];
}

/**
 * Extrai um recurso único de uma resposta. Aceita, nesta ordem:
 * `{ data: {...} }`, `{ data: [ {...} ] }` (primeiro item) e
 * `{ [resourceKey]: {...} }`; sem envelope, devolve o próprio objeto.
 */
export function extractResource(data, resourceKey) {
  if (!data || typeof data !== "object") return null;

  if (Array.isArray(data.data)) return data.data[0] ?? null;
  if (data.data && typeof data.data === "object") return data.data;

  if (resourceKey && data[resourceKey] && typeof data[resourceKey] === "object") {
    return data[resourceKey];
  }

  return data;
}

/**
 * Atributos de um recurso JSON:API, com fallback para payload plano
 * (quando a rota responde os campos na raiz, sem `attributes`).
 */
export function attributesOf(resource) {
  if (!resource || typeof resource !== "object") return {};
  return resource.attributes ?? resource;
}

/** `id` do recurso JSON:API (string) ou, na falta dele, `attributes.id`. */
export function resourceId(resource, attributes = attributesOf(resource)) {
  return resource?.id ?? attributes?.id;
}

/**
 * Normaliza um recurso único aplicando o `normalizer` do serviço.
 * Sem `resourceKey`, usa apenas os envelopes `data`/objeto plano.
 */
export function normalizeResource(data, normalizer, resourceKey) {
  return normalizer(extractResource(data, resourceKey));
}
