// src/services/accounts.js
import api from "./api";

const ACCOUNTS_PATH = "/api/v1/accounts";

// Somente estes tipos são aceitos na criação/edição de contas.
// `Account::Card` é gerenciado pela tela de Cartões.
export const ACCOUNT_TYPE_OPTIONS = [
  { value: "Account::Savings", label: "Poupança" },
  { value: "Account::Broker", label: "Investimentos" },
];

const ACCOUNT_TYPE_LABELS = {
  "Account::Savings": "Poupança",
  "Account::Broker": "Investimentos",
  "Account::Card": "Cartão de Crédito",
};

export function accountTypeLabel(accountType) {
  if (!accountType) return "—";
  return ACCOUNT_TYPE_LABELS[accountType] ?? accountType;
}

function normalizeAccount(item) {
  if (!item || typeof item !== "object") return null;

  const attributes = item.attributes ?? item;
  const accountType = attributes.account_type ?? attributes.type ?? null;

  return {
    id: item.id ?? attributes.id,
    name: attributes.name ?? "",
    user_id: attributes.user_id ?? null,
    account_type: accountType,
    // `type` mantido como alias para as telas que já exibiam esse campo
    type: accountType,
    balance: attributes.balance ?? "0.00",
  };
}

function normalizeReport(data) {
  if (!data || typeof data !== "object") return null;

  const resource = data.data ?? data;
  const attributes = resource.attributes ?? resource;

  return {
    id: resource.id ?? data.id ?? null,
    reference: attributes.reference ?? null,
    date: attributes.date ?? null,
    initial_account_balance: attributes.initial_account_balance ?? "0.00",
    final_account_balance: attributes.final_account_balance ?? "0.00",
    month_balance: attributes.month_balance ?? "0.00",
    month_income: attributes.month_income ?? "0.00",
    month_expense: attributes.month_expense ?? "0.00",
    month_invested: attributes.month_invested ?? "0.00",
    month_earnings: attributes.month_earnings ?? "0.00",
    invoice_payment: attributes.invoice_payment ?? "0.00",
  };
}

function extractList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.accounts)) return data.accounts;
  return [];
}

function extractAccount(data) {
  if (!data) return null;
  if (data.data) return normalizeAccount(data.data);
  if (data.account) return normalizeAccount(data.account);
  return normalizeAccount(data);
}

export async function getAccounts() {
  const response = await api.get(ACCOUNTS_PATH);
  return extractList(response.data).map(normalizeAccount).filter(Boolean);
}

export async function getAccount(id) {
  const response = await api.get(`${ACCOUNTS_PATH}/${id}`);
  return extractAccount(response.data);
}

export async function createAccount({ name, type }) {
  const response = await api.post(ACCOUNTS_PATH, { account: { name, type } });
  return extractAccount(response.data);
}

export async function updateAccount(id, { name, type }) {
  const response = await api.patch(`${ACCOUNTS_PATH}/${id}`, {
    account: { name, type },
  });
  return extractAccount(response.data);
}

export async function deleteAccount(id) {
  await api.delete(`${ACCOUNTS_PATH}/${id}`);
}

export async function consolidateReport(id, date) {
  const response = await api.post(
    `${ACCOUNTS_PATH}/${id}/consolidate_report`,
    date ? { date } : {}
  );
  return normalizeReport(response.data);
}

function extractReportList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.account_reports)) return data.account_reports;
  return [];
}

/**
 * Relatório do mês corrente da conta. A API cria um relatório zerado quando a
 * conta ainda não possui um no mês, então a tela de detalhes sempre tem o que
 * exibir na primeira abertura.
 */
export async function getCurrentAccountReport(id) {
  const response = await api.get(`${ACCOUNTS_PATH}/${id}/current_account_report`);
  return normalizeReport(response.data);
}

/** Relatório de um mês específico (mês de referência de `startDate`). */
export async function getAccountReport(id, startDate) {
  const response = await api.get(`${ACCOUNTS_PATH}/${id}/account_report`, {
    params: startDate ? { start_date: startDate } : undefined,
  });
  return normalizeReport(response.data);
}

/**
 * Relatórios da conta no período (ordem cronológica). Sem período, a API
 * devolve os últimos 12 meses.
 */
export async function getAccountReports(id, { startDate, endDate } = {}) {
  const params = {};

  if (startDate) params.start_date = startDate;
  if (endDate) params.end_date = endDate;

  const response = await api.get(`${ACCOUNTS_PATH}/${id}/account_reports`, { params });
  return extractReportList(response.data).map(normalizeReport).filter(Boolean);
}

