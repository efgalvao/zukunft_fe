// src/services/transactions.js
import api from "./api";

function transactionsPath(accountId) {
  return `/api/v1/accounts/${accountId}/transactions`;
}

export const TRANSACTION_TYPE_OPTIONS = [
  { value: "Transaction::Expense", label: "Despesa" },
  { value: "Transaction::Income", label: "Receita" },
];

export const TRANSACTION_GROUP_OPTIONS = [
  { value: "custos_fixos", label: "Custos fixos" },
  { value: "conforto", label: "Conforto" },
  { value: "metas", label: "Metas" },
  { value: "prazeres", label: "Prazeres" },
  { value: "liberdade_financeira", label: "Liberdade financeira" },
  { value: "conhecimento", label: "Conhecimento" },
];

export const TRANSACTION_RECURRENCE_OPTIONS = [
  { value: "one_time", label: "Sem recorrência" },
  { value: "recurring", label: "Recorrente" },
  { value: "installment", label: "Parcelada" },
];

export const TRANSACTION_KIND_OPTIONS = [
  { value: "outflow", label: "Saída" },
  { value: "inflow", label: "Entrada" },
];

function labelFor(options, value) {
  if (!value) return "—";
  return options.find((option) => option.value === value)?.label ?? value;
}

export function transactionTypeLabel(value) {
  return labelFor(TRANSACTION_TYPE_OPTIONS, value);
}

export function transactionGroupLabel(value) {
  return labelFor(TRANSACTION_GROUP_OPTIONS, value);
}

export function transactionRecurrenceLabel(value) {
  return labelFor(TRANSACTION_RECURRENCE_OPTIONS, value);
}

export function transactionKindLabel(value) {
  return labelFor(TRANSACTION_KIND_OPTIONS, value);
}

export function normalizeTransaction(item) {
  if (!item || typeof item !== "object") return null;

  const attributes = item.attributes ?? item;

  return {
    id: item.id ?? attributes.id,
    title: attributes.title ?? "",
    account_id: attributes.account_id ?? null,
    category_id: attributes.category_id ?? null,
    amount: attributes.amount ?? "0.00",
    type: attributes.type ?? null,
    date: attributes.date ?? "",
    group: attributes.group ?? null,
    recurrence: attributes.recurrence ?? null,
    kind: attributes.kind ?? null,
  };
}

function extractList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.transactions)) return data.transactions;
  return [];
}

function extractTransaction(data) {
  if (!data) return null;
  if (data.data && !Array.isArray(data.data)) return normalizeTransaction(data.data);
  if (Array.isArray(data.data)) return normalizeTransaction(data.data[0]);
  if (data.transaction) return normalizeTransaction(data.transaction);
  return normalizeTransaction(data);
}

/**
 * `future: true` retorna as transações futuras (incluindo parcelas futuras).
 * Sem o parâmetro a API responde com as transações do mês atual.
 */
export async function getTransactions(accountId, { future = false } = {}) {
  const response = await api.get(transactionsPath(accountId), {
    params: future ? { future: true } : {},
  });
  return extractList(response.data).map(normalizeTransaction).filter(Boolean);
}

function buildPayload(payload) {
  return {
    title: payload.title,
    category_id: payload.categoryId ? Number(payload.categoryId) : null,
    amount: payload.amount,
    type: payload.type,
    date: payload.date,
    group: payload.group,
    recurrence: payload.recurrence,
    kind: payload.kind,
  };
}

export async function createTransaction(accountId, payload) {
  const body = buildPayload(payload);
  const parcels = Number(payload.parcels);

  // A API só espera `parcels` quando a compra é realmente parcelada.
  if (Number.isFinite(parcels) && parcels > 1) {
    body.parcels = Math.trunc(parcels);
  }

  const response = await api.post(transactionsPath(accountId), { transaction: body });
  return extractTransaction(response.data);
}

export async function updateTransaction(accountId, id, payload) {
  const { type: _type, ...body } = buildPayload(payload);

  // O PATCH não aceita `type` nem `parcels`, somente os campos editáveis.
  const response = await api.patch(`${transactionsPath(accountId)}/${id}`, {
    transaction: body,
  });
  return extractTransaction(response.data);
}

export async function anticipateTransaction(accountId, id, anticipateDate) {
  const response = await api.post(`${transactionsPath(accountId)}/${id}/anticipate`, {
    anticipate_transaction: { anticipate_date: anticipateDate },
  });
  return extractTransaction(response.data);
}
