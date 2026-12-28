// src/services/referenceData.js
import { getAccounts } from "./accounts";
import { getCards } from "./cards";
import { getCategories } from "./categories";
import {
  clearReferenceData,
  defaultTtlMs,
  finishInFlightReference,
  getInFlightReference,
  invalidateReferenceData,
  peekReferenceCache,
  readReferenceCache,
  startInFlightReference,
  writeReferenceCache,
} from "./referenceCache";

/**
 * Cache em memória dos recursos de referência usados por várias telas
 * (contas, categorias e cartões).
 *
 * Antes, cada tela chamava `GET /api/v1/accounts` (7 telas) e
 * `GET /api/v1/categories` (3 telas) no `onMount`. Aqui:
 * - cache com TTL curto (60s) evita refazer a mesma consulta ao navegar;
 * - `inFlight` deduplica chamadas concorrentes (duas telas montando juntas);
 * - `invalidateReferenceData` (em `referenceCache.js`, sem ciclo de imports) é
 *   chamado pelos serviços depois de criar/editar/excluir para que a próxima
 *   leitura traga dados frescos.
 */

const LOADERS = {
  accounts: getAccounts,
  categories: getCategories,
  cards: getCards,
};

/**
 * Lê o recurso de referência com cache.
 * - `force: true` refaz a consulta (ex.: botão "atualizar" / após mutação).
 * - `ttlMs` sobrescreve o TTL padrão de 60s.
 * A Promise resolvida é a mesma dos serviços (`getAccounts`, etc.).
 */
export function getReferenceData(key, { force = false, ttlMs = defaultTtlMs() } = {}) {
  const loader = LOADERS[key];
  if (!loader) {
    return Promise.reject(new Error(`Recurso de referência desconhecido: ${key}`));
  }

  if (!force) {
    const cached = readReferenceCache(key);
    if (cached !== undefined) return Promise.resolve(cached);

    const pending = getInFlightReference(key);
    if (pending) return pending;
  }

  const promise = loader()
    .then((value) => writeReferenceCache(key, value, ttlMs))
    .finally(() => finishInFlightReference(key, promise));

  return startInFlightReference(key, promise);
}

/** Último valor em cache (ou `null`), sem disparar requisição. */
export function peekReferenceData(key) {
  return peekReferenceCache(key);
}

export { clearReferenceData, invalidateReferenceData };

export function getAccountsReference(options) {
  return getReferenceData("accounts", options);
}

export function getCategoriesReference(options) {
  return getReferenceData("categories", options);
}

export function getCardsReference(options) {
  return getReferenceData("cards", options);
}
