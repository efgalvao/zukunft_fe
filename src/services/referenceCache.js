// src/services/referenceCache.js
/**
 * Camada pura do cache de recursos de referência (contas, categorias, cartões).
 *
 * Fica sem imports de serviços de propósito: os serviços de mutação
 * (`accounts.js`, `cards.js`, `categories.js`) importam `invalidateReferenceData`
 * daqui para limpar o cache — se o cache morasse em `referenceData.js`, que por
 * sua vez importa esses mesmos serviços, teríamos um ciclo de imports.
 */

const DEFAULT_TTL_MS = 60_000;

/** `key -> { value, expiresAt }` */
const cache = new Map();
/** `key -> Promise` (requisição em andamento) */
const inFlight = new Map();

export function defaultTtlMs() {
  return DEFAULT_TTL_MS;
}

/** Valor em cache ainda dentro do TTL, ou `undefined`. */
export function readReferenceCache(key) {
  const cached = cache.get(key);
  if (!cached) return undefined;
  if (cached.expiresAt <= Date.now()) return undefined;
  return cached.value;
}

/** Último valor em cache (ou `null`), sem validar TTL e sem disparar requisição. */
export function peekReferenceCache(key) {
  const cached = cache.get(key);
  return cached ? cached.value : null;
}

export function writeReferenceCache(key, value, ttlMs = DEFAULT_TTL_MS) {
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

/** Promise em andamento para a chave, ou `undefined`. */
export function getInFlightReference(key) {
  return inFlight.get(key);
}

export function startInFlightReference(key, promise) {
  inFlight.set(key, promise);
  return promise;
}

export function finishInFlightReference(key, promise) {
  if (inFlight.get(key) === promise) inFlight.delete(key);
}

/**
 * Invalida o cache. Sem argumento invalida tudo; com uma chave (string) ou
 * lista de chaves, apenas os recursos indicados.
 */
export function invalidateReferenceData(keys) {
  if (keys === undefined || keys === null) {
    cache.clear();
    return;
  }

  const list = Array.isArray(keys) ? keys : [keys];
  list.forEach((key) => cache.delete(key));
}

/** Limpa cache e requisições em andamento (logout / troca de usuário). */
export function clearReferenceData() {
  cache.clear();
  inFlight.clear();
}
