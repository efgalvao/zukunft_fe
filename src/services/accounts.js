// src/services/accounts.js
import api from "./api";
import { normalizeInvestment } from "./investments";
import {
  attributesOf,
  extractList,
  extractResource,
  normalizeResource,
  resourceId,
} from "./normalizers";
import { invalidateReferenceData } from "./referenceCache";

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

  const attributes = attributesOf(item);
  const accountType = attributes.account_type ?? attributes.type ?? null;
  const id = resourceId(item, attributes);

  const account = {
    id,
    name: attributes.name ?? "",
    user_id: attributes.user_id ?? null,
    account_type: accountType,
    // `type` mantido como alias para as telas que já exibiam esse campo
    type: accountType,
    balance: attributes.balance ?? "0.00",
  };

  // Campos aditivos do contrato (`api-backend-changes.md` § 2.1 e § 2.3) só
  // entram no objeto quando o backend os entrega: a presença da chave é o
  // sinal de "agregado disponível" usado pelas telas (e `current_report` pode
  // vir presente-e-`null`, que significa "sem relatório no mês").
  if ("investments_total" in attributes) {
    account.investments_total = attributes.investments_total ?? null;
  }

  if ("current_report" in attributes) {
    account.current_report = attributes.current_report
      ? normalizeReportResource(attributes.current_report)
      : null;
  }

  if (Array.isArray(attributes.investments)) {
    account.investments = attributes.investments
      .map(normalizeInvestment)
      .filter(Boolean)
      .map((investment) =>
        investment.account_id == null ? { ...investment, account_id: id } : investment
      );
  }

  return account;
}

function normalizeReportResource(resource, fallbackId = null) {
  if (!resource || typeof resource !== "object") return null;

  const attributes = attributesOf(resource);

  return {
    id: resourceId(resource, attributes) ?? fallbackId,
    reference: attributes.reference ?? null,
    date: attributes.date ?? null,
    updated_at: attributes.updated_at ?? resource.updated_at ?? null,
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

function normalizeReport(data) {
  if (!data || typeof data !== "object") return null;

  return normalizeReportResource(extractResource(data), data.id ?? null);
}

function extractAccount(data) {
  return normalizeResource(data, normalizeAccount, "account");
}

export async function getAccounts() {
  const response = await api.get(ACCOUNTS_PATH);
  return extractList(response.data, "accounts").map(normalizeAccount).filter(Boolean);
}

export async function getAccount(id) {
  const response = await api.get(`${ACCOUNTS_PATH}/${id}`);
  return extractAccount(response.data);
}

export async function createAccount({ name, type }) {
  const response = await api.post(ACCOUNTS_PATH, { account: { name, type } });
  invalidateReferenceData("accounts");
  return extractAccount(response.data);
}

export async function updateAccount(id, { name, type }) {
  const response = await api.patch(`${ACCOUNTS_PATH}/${id}`, {
    account: { name, type },
  });
  invalidateReferenceData("accounts");
  return extractAccount(response.data);
}

export async function deleteAccount(id) {
  await api.delete(`${ACCOUNTS_PATH}/${id}`);
  invalidateReferenceData("accounts");
}

export async function consolidateReport(id, date) {
  const response = await api.post(
    `${ACCOUNTS_PATH}/${id}/consolidate_report`,
    date ? { date } : {}
  );
  // Consolidar movimenta o saldo/relatório da conta na listagem.
  invalidateReferenceData("accounts");
  return normalizeReport(response.data);
}

function normalizeInvestmentUpdateError(item) {
  if (!item || typeof item !== "object") return null;

  return {
    investment_id: item.investment_id ?? null,
    name: item.name ?? "",
    error: item.error ?? "Não foi possível atualizar a cotação.",
  };
}

/**
 * Atualiza a cotação de todos os investimentos de renda variável ativos
 * (`released: false`) da conta, executando o mesmo fluxo de `updateQuote`.
 *
 * A API é tolerante a falhas parciais: mesmo com erros em alguns tickers a
 * resposta é `200 OK`, com os sucessos em `updated` e as falhas em `errors`.
 */
export async function updateAccountInvestments(id) {
  const response = await api.get(`${ACCOUNTS_PATH}/${id}/update_investments`);
  const data = response.data ?? {};

  // Cotações atualizadas mudam `investments_total`/saldo da conta.
  invalidateReferenceData("accounts");

  return {
    updated: (Array.isArray(data.updated) ? data.updated : [])
      .map(normalizeInvestment)
      .filter(Boolean),
    errors: (Array.isArray(data.errors) ? data.errors : [])
      .map(normalizeInvestmentUpdateError)
      .filter(Boolean),
  };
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
  return extractList(response.data, "account_reports").map(normalizeReport).filter(Boolean);
}

