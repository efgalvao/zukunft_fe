// src/services/investments.js
import api from "./api";
import { toMoneyString } from "./financings";
import { TRANSACTION_GROUP_OPTIONS } from "./transactions";
import {
  attributesOf,
  extractList,
  extractResource,
  normalizeResource,
  resourceId,
  toArray,
} from "./normalizers";
import { invalidateReferenceData } from "./referenceCache";

const INVESTMENTS_PATH = "/api/v1/investments";
// Endpoint agregado novo (§ 7.1b): responde JSON plano `{ data: {...} }`.
const INVESTMENTS_SUMMARY_PATH = "/api/v1/investments/summary";

function subResourcePath(investmentId, resource) {
  return `${INVESTMENTS_PATH}/${investmentId}/${resource}`;
}

// Enums do contrato (seção 7): `kind` é a classe do ativo, `bucket` o "pote" do orçamento.
export const INVESTMENT_KIND_OPTIONS = [
  { value: "stock", label: "Ações" },
  { value: "fii", label: "Fundos imobiliários" },
  { value: "reit", label: "REITs" },
  { value: "fixed", label: "Renda fixa nacional" },
  { value: "fixed_international", label: "Renda fixa internacional" },
  { value: "stock_international", label: "Ações internacionais" },
  { value: "crypto", label: "Criptoativos" },
  { value: "other", label: "Outros" },
];

export const INVESTMENT_BUCKET_OPTIONS = [
  { value: "emergency", label: "Reserva de emergência" },
  { value: "freedom", label: "Liberdade financeira" },
  { value: "cash", label: "Caixa" },
];

// `type` só é aceito na criação; `asset_class` é derivado do STI pela API.
export const INVESTMENT_TYPE_OPTIONS = [
  { value: "FixedInvestment", label: "Renda fixa" },
  { value: "VariableInvestment", label: "Renda variável" },
];

export const ASSET_CLASS_OPTIONS = [
  { value: "fixed", label: "Renda fixa" },
  { value: "variable", label: "Renda variável" },
];

export const NEGOTIATION_KIND_OPTIONS = [
  { value: "buy", label: "Aporte" },
  { value: "sell", label: "Resgate parcial" },
  { value: "liquidate", label: "Resgate total" },
];

// `group` é opcional e aceita os mesmos grupos das transações (metas/objetivos são aliases).
export const NEGOTIATION_GROUP_OPTIONS = [
  ...TRANSACTION_GROUP_OPTIONS,
  { value: "objetivos", label: "Objetivos" },
];

function labelFor(options, value) {
  if (!value) return "—";
  return options.find((option) => option.value === value)?.label ?? value;
}

export function investmentKindLabel(value) {
  return labelFor(INVESTMENT_KIND_OPTIONS, value);
}

export function investmentBucketLabel(value) {
  return labelFor(INVESTMENT_BUCKET_OPTIONS, value);
}

export function investmentTypeLabel(value) {
  // A API envia o STI completo (`Investments::VariableInvestment`).
  const normalized = String(value ?? "").replace("Investments::", "");
  return labelFor(INVESTMENT_TYPE_OPTIONS, normalized);
}

export function assetClassLabel(value) {
  return labelFor(ASSET_CLASS_OPTIONS, value);
}

export function negotiationKindLabel(value) {
  return labelFor(NEGOTIATION_KIND_OPTIONS, value);
}

function normalizeNegotiation(item) {
  if (!item || typeof item !== "object") return null;

  const attributes = attributesOf(item);

  return {
    id: resourceId(item, attributes),
    kind: attributes.kind ?? null,
    date: attributes.date ?? "",
    shares: Number(attributes.shares ?? 0),
    negotiable_type: attributes.negotiable_type ?? null,
    negotiable_id: attributes.negotiable_id ?? null,
    amount: attributes.amount ?? "0.00",
  };
}

function normalizePosition(item) {
  if (!item || typeof item !== "object") return null;

  const attributes = attributesOf(item);

  return {
    id: resourceId(item, attributes),
    date: attributes.date ?? "",
    shares: Number(attributes.shares ?? 0),
    amount: attributes.amount ?? "0.00",
  };
}

function normalizeDividend(item) {
  if (!item || typeof item !== "object") return null;

  const attributes = attributesOf(item);

  return {
    id: resourceId(item, attributes),
    date: attributes.date ?? "",
    shares: Number(attributes.shares ?? 0),
    amount: attributes.amount ?? "0.00",
  };
}

function normalizeInterestOnEquity(item) {
  if (!item || typeof item !== "object") return null;

  const attributes = attributesOf(item);

  return {
    id: resourceId(item, attributes),
    date: attributes.date ?? "",
    amount: attributes.amount ?? "0.00",
  };
}

/**
 * As coleções aninhadas só existem no `show`. `null` indica "não carregado"
 * (diferente de lista vazia), mesmo critério usado em `payments` de financiamentos.
 */
function normalizeCollection(value, normalizer) {
  return Array.isArray(value) ? value.map(normalizer).filter(Boolean) : null;
}

export function normalizeInvestment(item) {
  if (!item || typeof item !== "object") return null;

  const attributes = attributesOf(item);

  return {
    id: resourceId(item, attributes),
    name: attributes.name ?? "",
    account_id: attributes.account_id ?? null,
    kind: attributes.kind ?? null,
    bucket: attributes.bucket ?? null,
    released: Boolean(attributes.released),
    shares_total: Number(attributes.shares_total ?? 0),
    investment_type: attributes.investment_type ?? null,
    display_name: attributes.display_name ?? attributes.name ?? "",
    asset_class: attributes.asset_class ?? null,
    invested_amount: attributes.invested_amount ?? "0.00",
    current_amount: attributes.current_amount ?? "0.00",
    current_price_per_share: attributes.current_price_per_share ?? "0.00",
    balance: attributes.balance ?? "0.00",
    average_price: attributes.average_price ?? "0.00",
    negotiations: normalizeCollection(attributes.negotiations, normalizeNegotiation),
    positions: normalizeCollection(attributes.positions, normalizePosition),
    dividends: normalizeCollection(attributes.dividends, normalizeDividend),
    interests_on_equities: normalizeCollection(
      attributes.interests_on_equities,
      normalizeInterestOnEquity
    ),
  };
}

function extractInvestment(data) {
  return normalizeResource(data, normalizeInvestment, "investment");
}

/** Sub-recurso (`negotiation`, `position`, ...) devolvido em envelope próprio. */
function extractRecord(data, key, normalizer) {
  return normalizeResource(data, normalizer, key);
}

function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === "";
}

function toInteger(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

/**
 * `type` só é aceito na criação e nunca no PATCH (o STI não é alterável).
 * Campos em branco são omitidos: o update do contrato é parcial (`compact_blank`).
 */
function buildInvestmentPayload(payload, { includeType = false } = {}) {
  const body = {};

  if (!isBlank(payload.name)) body.name = String(payload.name).trim();

  if (!isBlank(payload.account_id)) {
    const accountId = toInteger(payload.account_id);
    if (accountId !== null) body.account_id = accountId;
  }

  if (includeType && !isBlank(payload.type)) body.type = payload.type;

  if (!isBlank(payload.invested_amount)) {
    body.invested_amount = toMoneyString(payload.invested_amount);
  }

  if (!isBlank(payload.current_amount)) {
    body.current_amount = toMoneyString(payload.current_amount);
  }

  if (!isBlank(payload.shares_total)) {
    const sharesTotal = toInteger(payload.shares_total);
    if (sharesTotal !== null) body.shares_total = sharesTotal;
  }

  if (!isBlank(payload.kind)) body.kind = payload.kind;
  if (!isBlank(payload.bucket)) body.bucket = payload.bucket;

  return body;
}

function buildNegotiationPayload(payload) {
  const body = {};

  if (!isBlank(payload.kind)) body.kind = payload.kind;
  if (!isBlank(payload.date)) body.date = payload.date;

  // `amount` é o valor unitário: em renda variável o total é `amount * shares`.
  if (!isBlank(payload.amount)) body.amount = toMoneyString(payload.amount);

  if (!isBlank(payload.shares)) {
    const shares = toInteger(payload.shares);
    if (shares !== null) body.shares = shares;
  }

  if (!isBlank(payload.group)) body.group = payload.group;

  return body;
}

function buildPositionPayload(payload) {
  const body = {};

  if (!isBlank(payload.date)) body.date = payload.date;
  if (!isBlank(payload.amount)) body.amount = toMoneyString(payload.amount);

  if (!isBlank(payload.shares)) {
    const shares = toInteger(payload.shares);
    if (shares !== null) body.shares = shares;
  }

  return body;
}

function buildDividendPayload(payload) {
  const body = {};

  if (!isBlank(payload.date)) body.date = payload.date;

  // `amount` é o valor por cota; o crédito é `amount * shares`.
  if (!isBlank(payload.amount)) body.amount = toMoneyString(payload.amount);

  if (!isBlank(payload.shares)) {
    const shares = toInteger(payload.shares);
    if (shares !== null) body.shares = shares;
  }

  return body;
}

function buildInterestOnEquityPayload(payload) {
  const body = {};

  if (!isBlank(payload.date)) body.date = payload.date;
  if (!isBlank(payload.amount)) body.amount = toMoneyString(payload.amount);

  return body;
}

export async function getInvestments() {
  const response = await api.get(INVESTMENTS_PATH);
  return extractList(response.data, "investments").map(normalizeInvestment).filter(Boolean);
}

function normalizeAllocationEntry(item) {
  if (!item || typeof item !== "object") return null;

  return {
    kind: item.kind ?? null,
    kind_human: item.kind_human ?? item.kind ?? "—",
    balance: item.balance ?? "0.00",
    percentage: item.percentage ?? "0.00",
  };
}

/**
 * `GET /api/v1/investments/summary` (§ 7.1b) — JSON plano `{ data: {...} }`,
 * com a mesma base da listagem (investimentos liquidados ficam fora).
 */
function normalizeInvestmentsSummary(data) {
  const source = data ?? {};
  const totals = source.totals ?? {};
  const count = Number(source.count ?? 0);

  return {
    count: Number.isFinite(count) ? count : 0,
    totals: {
      invested_amount: totals.invested_amount ?? "0.00",
      current_amount: totals.current_amount ?? "0.00",
      balance: totals.balance ?? "0.00",
      earnings_percentage: totals.earnings_percentage ?? "0.00",
    },
    allocation: toArray(source.allocation).map(normalizeAllocationEntry).filter(Boolean),
  };
}

/**
 * Totais e alocação da carteira em 1 request (sem depender da listagem).
 * Enquanto o endpoint não existir, a tela soma `getInvestments()` como fallback.
 */
export async function getInvestmentsSummary() {
  const response = await api.get(INVESTMENTS_SUMMARY_PATH);
  return normalizeInvestmentsSummary(extractResource(response.data));
}

export async function getInvestment(id) {
  const response = await api.get(`${INVESTMENTS_PATH}/${id}`);
  return extractInvestment(response.data);
}

export async function createInvestment(payload) {
  const response = await api.post(INVESTMENTS_PATH, {
    investment: buildInvestmentPayload(payload, { includeType: true }),
  });
  // Aporte/resgate mexem no saldo da conta vinculada ao investimento.
  invalidateReferenceData("accounts");
  return extractInvestment(response.data);
}

export async function updateInvestment(id, payload) {
  const response = await api.patch(`${INVESTMENTS_PATH}/${id}`, {
    investment: buildInvestmentPayload(payload),
  });
  invalidateReferenceData("accounts");
  return extractInvestment(response.data);
}

/**
 * Busca a cotação do ticker na BrAPI e grava uma nova posição.
 * Responde o detalhe completo do investimento.
 */
export async function updateQuote(id) {
  const response = await api.post(`${INVESTMENTS_PATH}/${id}/update_quote`);
  invalidateReferenceData("accounts");
  return extractInvestment(response.data);
}

/**
 * Marca o investimento como `released: true`: sai da listagem, continua no detalhe.
 */
export async function liquidateInvestment(id) {
  const response = await api.post(`${INVESTMENTS_PATH}/${id}/liquidate`);
  invalidateReferenceData("accounts");
  return extractInvestment(response.data);
}

export async function createNegotiation(investmentId, payload) {
  const response = await api.post(subResourcePath(investmentId, "negotiations"), {
    negotiation: buildNegotiationPayload(payload),
  });
  invalidateReferenceData("accounts");
  return extractRecord(response.data, "negotiation", normalizeNegotiation);
}

export async function createPosition(investmentId, payload) {
  const response = await api.post(subResourcePath(investmentId, "positions"), {
    position: buildPositionPayload(payload),
  });
  invalidateReferenceData("accounts");
  return extractRecord(response.data, "position", normalizePosition);
}

export async function createDividend(investmentId, payload) {
  const response = await api.post(subResourcePath(investmentId, "dividends"), {
    dividend: buildDividendPayload(payload),
  });
  invalidateReferenceData("accounts");
  return extractRecord(response.data, "dividend", normalizeDividend);
}

export async function createInterestOnEquity(investmentId, payload) {
  const response = await api.post(subResourcePath(investmentId, "interest_on_equities"), {
    interest_on_equity: buildInterestOnEquityPayload(payload),
  });
  invalidateReferenceData("accounts");
  return extractRecord(response.data, "interest_on_equity", normalizeInterestOnEquity);
}
