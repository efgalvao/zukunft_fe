// src/services/cards.js
import api from "./api";

const CARDS_PATH = "/api/v1/cards";

// Cartões são contas do tipo `Account::Card` (tabela `accounts`).
export const CARD_ACCOUNT_TYPE = "Account::Card";

/**
 * `expenses_by_category` só existe no `show` e vem como
 * `{ "<nome da categoria>": "<total>" }`, vazio (`{}`) quando não há despesas no mês.
 */
function normalizeExpensesByCategory(rawExpenses) {
  if (!rawExpenses || typeof rawExpenses !== "object" || Array.isArray(rawExpenses)) {
    return null;
  }

  return Object.entries(rawExpenses).reduce((acc, [category, total]) => {
    acc[category] = total ?? "0.00";
    return acc;
  }, {});
}

function normalizeCard(item) {
  if (!item || typeof item !== "object") return null;

  const attributes = item.attributes ?? item;
  const accountType = attributes.account_type ?? CARD_ACCOUNT_TYPE;

  return {
    id: item.id ?? attributes.id,
    name: attributes.name ?? "",
    user_id: attributes.user_id ?? null,
    updated_at: attributes.updated_at ?? null,
    account_type: accountType,
    // `type` mantido como alias, igual ao normalizeAccount de accounts.js
    type: accountType,
    balance: attributes.balance ?? "0.00",
    expenses_by_category: normalizeExpensesByCategory(attributes.expenses_by_category),
  };
}

function normalizeInvoiceTransaction(item) {
  if (!item || typeof item !== "object") return null;

  const attributes = item.attributes ?? item;

  return {
    id: item.id ?? attributes.id,
    title: attributes.title ?? "Pagamento de fatura",
    account_id: attributes.account_id ?? null,
    category_id: attributes.category_id ?? null,
    amount: attributes.amount ?? "0.00",
    type: attributes.type ?? "Transaction::InvoicePayment",
    date: attributes.date ?? "",
    group: attributes.group ?? null,
  };
}

function extractList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.cards)) return data.cards;
  return [];
}

function extractCard(data) {
  if (!data) return null;
  if (data.data && !Array.isArray(data.data)) return normalizeCard(data.data);
  if (data.card) return normalizeCard(data.card);
  return normalizeCard(data);
}

function extractTransaction(data) {
  if (!data) return null;
  if (data.data && !Array.isArray(data.data)) return normalizeInvoiceTransaction(data.data);
  if (data.transaction) return normalizeInvoiceTransaction(data.transaction);
  return normalizeInvoiceTransaction(data);
}

export async function getCards() {
  const response = await api.get(CARDS_PATH);
  return extractList(response.data).map(normalizeCard).filter(Boolean);
}

export async function getCard(id) {
  const response = await api.get(`${CARDS_PATH}/${id}`);
  return extractCard(response.data);
}

export async function createCard({ name }) {
  const response = await api.post(CARDS_PATH, { card: { name } });
  return extractCard(response.data);
}

export async function updateCard(id, { name }) {
  const response = await api.patch(`${CARDS_PATH}/${id}`, { card: { name } });
  return extractCard(response.data);
}

export async function deleteCard(id) {
  await api.delete(`${CARDS_PATH}/${id}`);
}

/**
 * Soma os totais de `expenses_by_category` (strings com 2 casas decimais).
 */
export function invoiceTotal(expensesByCategory) {
  if (!expensesByCategory || typeof expensesByCategory !== "object") return 0;

  return Object.values(expensesByCategory).reduce((total, value) => {
    const amount = Number(value);
    return Number.isFinite(amount) ? total + amount : total;
  }, 0);
}

/**
 * `POST /api/v1/cards/:card_id/invoice`
 * `receiver_id` é derivado de `:card_id`; `date` é opcional (default: data atual).
 */
export async function payInvoice(cardId, { senderId, amount, date }) {
  const sender = Number(senderId);

  const invoice = {
    sender_id: Number.isFinite(sender) && sender > 0 ? sender : null,
    amount,
  };

  if (date) {
    invoice.date = date;
  }

  const response = await api.post(`${CARDS_PATH}/${cardId}/invoice`, { invoice });
  return extractTransaction(response.data);
}
