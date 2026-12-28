// src/services/cards.js
import api from "./api";
import { attributesOf, extractList, normalizeResource, resourceId } from "./normalizers";
import { invalidateReferenceData } from "./referenceCache";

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

  const attributes = attributesOf(item);
  const accountType = attributes.account_type ?? CARD_ACCOUNT_TYPE;

  const card = {
    id: resourceId(item, attributes),
    name: attributes.name ?? "",
    user_id: attributes.user_id ?? null,
    updated_at: attributes.updated_at ?? null,
    account_type: accountType,
    // `type` mantido como alias, igual ao normalizeAccount de accounts.js
    type: accountType,
    balance: attributes.balance ?? "0.00",
    expenses_by_category: normalizeExpensesByCategory(attributes.expenses_by_category),
    expenses_count: attributes.expenses_count ?? null,
  };

  // Campo aditivo do contrato (`api-backend-changes.md` § 4.3/§ 4.1): só entra
  // quando a chave existe em `attributes`. `POST`/`PATCH /cards` não devolvem
  // `invoice_total`, então a chave ausente preserva o valor já conhecido no
  // merge da edição (`cardInvoiceTotal` trata ausente como zero).
  if ("invoice_total" in attributes) {
    card.invoice_total = attributes.invoice_total ?? "0.00";
  }

  return card;
}

function normalizeInvoiceTransaction(item) {
  if (!item || typeof item !== "object") return null;

  const attributes = attributesOf(item);

  return {
    id: resourceId(item, attributes),
    title: attributes.title ?? "Pagamento de fatura",
    account_id: attributes.account_id ?? null,
    category_id: attributes.category_id ?? null,
    amount: attributes.amount ?? "0.00",
    type: attributes.type ?? "Transaction::InvoicePayment",
    date: attributes.date ?? "",
    group: attributes.group ?? null,
  };
}

function extractCard(data) {
  return normalizeResource(data, normalizeCard, "card");
}

function extractTransaction(data) {
  return normalizeResource(data, normalizeInvoiceTransaction, "transaction");
}

export async function getCards() {
  const response = await api.get(CARDS_PATH);
  return extractList(response.data, "cards").map(normalizeCard).filter(Boolean);
}

export async function getCard(id) {
  const response = await api.get(`${CARDS_PATH}/${id}`);
  return extractCard(response.data);
}

export async function createCard({ name }) {
  const response = await api.post(CARDS_PATH, { card: { name } });
  invalidateReferenceData("cards");
  return extractCard(response.data);
}

export async function updateCard(id, { name }) {
  const response = await api.patch(`${CARDS_PATH}/${id}`, { card: { name } });
  invalidateReferenceData("cards");
  return extractCard(response.data);
}

export async function deleteCard(id) {
  await api.delete(`${CARDS_PATH}/${id}`);
  invalidateReferenceData("cards");
}

/**
 * Total da fatura do cartão em número: `invoice_total`
 * (`api-backend-changes.md` § 4.3), já calculado pelo backend no `show`.
 */
export function cardInvoiceTotal(card) {
  const value = Number(card?.invoice_total ?? 0);
  return Number.isFinite(value) ? value : 0;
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
  // Pagar a fatura zera o saldo do cartão e debita a conta pagadora.
  invalidateReferenceData(["cards", "accounts"]);
  return extractTransaction(response.data);
}
