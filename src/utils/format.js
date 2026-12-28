// src/utils/format.js
/**
 * Formatação compartilhada (pt-BR) usada por todas as telas.
 *
 * Único lugar do app que instancia `Intl.NumberFormat`/`Intl.DateTimeFormat`
 * para moeda, data, data/hora, cotas e percentuais. As funções aceitam tanto
 * as strings monetárias do contrato (`"0.00"`) quanto `number`/`null`/
 * `undefined` sem lançar erro, mantendo exatamente o formato já exibido.
 */

const CURRENCY_FORMATTER = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const DATE_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const PERCENTAGE_FORMATTER = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Converte para número finito; `null`/`undefined`/`""`/inválidos viram `0`. */
export function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** `"1234.5"` -> `"R$ 1.234,50"`; valores inválidos viram `"R$ 0,00"`. */
export function formatCurrency(value) {
  return CURRENCY_FORMATTER.format(toNumber(value));
}

/** `"12.5"` -> `"12,50%"`. */
export function formatPercentage(value) {
  return `${PERCENTAGE_FORMATTER.format(toNumber(value))}%`;
}

/** Percentual com sinal explícito apenas quando positivo: `5` -> `"+5,00%"`. */
export function formatSignedPercentage(value) {
  const parsed = toNumber(value);
  return `${parsed > 0 ? "+" : ""}${formatPercentage(parsed)}`;
}

/**
 * `"2026-01-31"` -> `"31/01/2026"`. Sem valor retorna `fallback`; valor
 * inválido é devolvido como veio (evita esconder dado inesperado da API).
 */
export function formatDate(dateString, fallback = "") {
  if (!dateString) return fallback;

  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateString;

  return DATE_FORMATTER.format(date);
}

/** `"2026-01-31T13:45:00Z"` -> `"31/01/2026, 10:45"` (fuso local). */
export function formatDateTime(dateString, fallback = "") {
  if (!dateString) return fallback;

  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;

  return DATE_TIME_FORMATTER.format(date);
}

/** `1` -> `"1 cota"`, `12` -> `"12 cotas"`, inválido -> `"—"`. */
export function formatShares(value) {
  const shares = Number(value);
  if (!Number.isFinite(shares)) return "—";
  return `${shares.toLocaleString("pt-BR")} ${shares === 1 ? "cota" : "cotas"}`;
}

/**
 * A API expõe `reference` como inteiro (ex.: `223` = 02/23) ou já formatado
 * (`"02/23"`); completamos com zero à esquerda antes de exibir `MM/AA`.
 */
export function formatReference(reference) {
  if (reference === null || reference === undefined || reference === "") return "";

  const value = String(reference);
  if (value.includes("/")) return value;

  const padded = value.padStart(4, "0");
  return padded.length === 4 ? `${padded.slice(0, 2)}/${padded.slice(2)}` : value;
}

/** Data de hoje no formato aceito pela API (`YYYY-MM-DD`). */
export function today() {
  return new Date().toISOString().split("T")[0];
}
