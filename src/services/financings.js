// src/services/financings.js
import api from "./api";
import { attributesOf, extractList, normalizeResource, resourceId } from "./normalizers";
import { invalidateReferenceData } from "./referenceCache";
import { toNumber } from "../utils/format";

const FINANCINGS_PATH = "/api/v1/financings";

function paymentsPath(financingId) {
  return `${FINANCINGS_PATH}/${financingId}/payments`;
}

/**
 * Campos monetários de um pagamento (contrato: strings com 2 casas decimais, default `"0.00"`).
 */
export const PAYMENT_MONEY_FIELDS = [
  "amortization",
  "interest",
  "insurance",
  "fees",
  "adjustment",
  "monetary_correction",
];

export const PAYMENT_MONEY_FIELD_LABELS = {
  amortization: "Amortização",
  interest: "Juros",
  insurance: "Seguro",
  fees: "Taxas",
  adjustment: "Ajuste",
  monetary_correction: "Correção monetária",
};

/**
 * Componentes que entram no total de um pagamento. Segue a regra do backend
 * (`Financings::Metrics::PAID_FIELDS`, § 6.1 do `api-backend-changes.md`):
 * inclui `monetary_correction`, para que a soma das linhas feche com o
 * `paid_total` entregue pela API.
 */
export const PAYMENT_TOTAL_FIELDS = [...PAYMENT_MONEY_FIELDS];

/**
 * Soma dos componentes de um pagamento (inclui `monetary_correction`).
 */
export function paymentTotal(payment) {
  return PAYMENT_TOTAL_FIELDS.reduce((total, field) => {
    const amount = Number(payment?.[field]);
    return Number.isFinite(amount) ? total + amount : total;
  }, 0);
}

/**
 * Converte um valor digitado no formulário para o formato do contrato (`"1500.00"`).
 * Valores vazios/inválidos caem no default `"0.00"`.
 */
export function toMoneyString(value) {
  if (value === null || value === undefined || String(value).trim() === "") return "0.00";

  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toFixed(2) : "0.00";
}

function normalizePayment(item) {
  if (!item || typeof item !== "object") return null;

  const attributes = attributesOf(item);

  return {
    id: resourceId(item, attributes),
    financing_id: attributes.financing_id ?? null,
    ordinary: attributes.ordinary ?? true,
    // `parcel` é calculado pela API e nunca é enviado no payload.
    parcel: Number(attributes.parcel ?? 0),
    paid_parcels: Number(attributes.paid_parcels ?? 0),
    payment_date: attributes.payment_date ?? "",
    amortization: attributes.amortization ?? "0.00",
    interest: attributes.interest ?? "0.00",
    insurance: attributes.insurance ?? "0.00",
    fees: attributes.fees ?? "0.00",
    adjustment: attributes.adjustment ?? "0.00",
    monetary_correction: attributes.monetary_correction ?? "0.00",
  };
}

/**
 * `next_installment` (§ 6.2 do `api-backend-changes.md`) vem como
 * `{ parcel, predicted_total }` ou `null` quando todas as parcelas foram pagas.
 */
function normalizeNextInstallment(value) {
  if (!value || typeof value !== "object") return null;

  return {
    parcel: Number(value.parcel ?? 0),
    predicted_total: value.predicted_total ?? null,
  };
}

/**
 * `payments` só existe no `show`; no index o contrato não envia pagamentos.
 * `null` indica "pagamentos não carregados" (diferente de lista vazia).
 */
function normalizeFinancing(item) {
  if (!item || typeof item !== "object") return null;

  const attributes = attributesOf(item);
  const payments = Array.isArray(attributes.payments)
    ? attributes.payments.map(normalizePayment).filter(Boolean)
    : null;

  const financing = {
    id: resourceId(item, attributes),
    name: attributes.name ?? "",
    user_id: attributes.user_id ?? null,
    installments: Number(attributes.installments ?? 0),
    borrowed_value: attributes.borrowed_value ?? "0.00",
    payments,
    // Agregados do § 6.1 (index/show/create/update) já calculados pelo backend.
    paid_total: attributes.paid_total ?? "0.00",
    remaining_total: attributes.remaining_total ?? "0.00",
    // `null` quando `borrowed_value` é zero.
    progress_percentage: attributes.progress_percentage ?? null,
    // Campos exclusivos do `show` (§ 6.2).
    installments_paid: Number(attributes.installments_paid ?? 0),
    next_installment: normalizeNextInstallment(attributes.next_installment),
  };

  return financing;
}

function extractFinancing(data) {
  return normalizeResource(data, normalizeFinancing, "financing");
}

function extractPayment(data) {
  return normalizeResource(data, normalizePayment, "payment");
}

/**
 * Envia apenas os campos presentes (o PATCH do contrato é parcial).
 */
function buildFinancingPayload(payload) {
  const body = {};

  if (payload.name !== undefined) {
    body.name = payload.name;
  }

  if (
    payload.borrowed_value !== undefined &&
    payload.borrowed_value !== null &&
    String(payload.borrowed_value).trim() !== ""
  ) {
    body.borrowed_value = toMoneyString(payload.borrowed_value);
  }

  if (
    payload.installments !== undefined &&
    payload.installments !== null &&
    String(payload.installments).trim() !== ""
  ) {
    const installments = Number(payload.installments);
    body.installments = Number.isFinite(installments)
      ? Math.trunc(installments)
      : payload.installments;
  }

  return body;
}

/**
 * `parcel` não é aceito pela API: em pagamentos `ordinary` é a próxima parcela,
 * em pagamentos não `ordinary` é `0`. Por isso nunca é enviado.
 */
function buildPaymentPayload(payload) {
  const body = {};

  if (payload.ordinary !== undefined) {
    body.ordinary = Boolean(payload.ordinary);
  }

  if (payload.paid_parcels !== undefined && String(payload.paid_parcels).trim() !== "") {
    const paidParcels = Number(payload.paid_parcels);
    body.paid_parcels = Number.isFinite(paidParcels)
      ? Math.trunc(paidParcels)
      : payload.paid_parcels;
  }

  if (payload.payment_date !== undefined && String(payload.payment_date).trim() !== "") {
    body.payment_date = payload.payment_date;
  }

  PAYMENT_MONEY_FIELDS.forEach((field) => {
    if (payload[field] !== undefined && String(payload[field]).trim() !== "") {
      body[field] = toMoneyString(payload[field]);
    }
  });

  return body;
}

export async function getFinancings() {
  const response = await api.get(FINANCINGS_PATH);
  return extractList(response.data, "financings").map(normalizeFinancing).filter(Boolean);
}

export async function getFinancing(id) {
  const response = await api.get(`${FINANCINGS_PATH}/${id}`);
  return extractFinancing(response.data);
}

export async function createFinancing(payload) {
  const response = await api.post(FINANCINGS_PATH, {
    financing: buildFinancingPayload(payload),
  });
  return extractFinancing(response.data);
}

export async function updateFinancing(id, payload) {
  const response = await api.patch(`${FINANCINGS_PATH}/${id}`, {
    financing: buildFinancingPayload(payload),
  });
  return extractFinancing(response.data);
}

export async function deleteFinancing(id) {
  await api.delete(`${FINANCINGS_PATH}/${id}`);
}

export async function createPayment(financingId, payload) {
  const response = await api.post(paymentsPath(financingId), {
    payment: buildPaymentPayload(payload),
  });
  // Pagamento de financiamento debita a conta vinculada.
  invalidateReferenceData("accounts");
  return extractPayment(response.data);
}

export async function updatePayment(financingId, paymentId, payload) {
  const response = await api.patch(`${paymentsPath(financingId)}/${paymentId}`, {
    payment: buildPaymentPayload(payload),
  });
  invalidateReferenceData("accounts");
  return extractPayment(response.data);
}

export async function deletePayment(financingId, paymentId) {
  await api.delete(`${paymentsPath(financingId)}/${paymentId}`);
  invalidateReferenceData("accounts");
}

/**
 * Ordena por `payment_date` decrescente (a API já entrega assim, mas o front
 * reforça a ordenação após criar/editar localmente). Datas inválidas vão para o fim.
 */
export function sortPaymentsByDateDesc(payments) {
  if (!Array.isArray(payments)) return [];

  return [...payments].sort((a, b) => {
    const dateA = a?.payment_date ? new Date(`${a.payment_date}T00:00:00`).getTime() : NaN;
    const dateB = b?.payment_date ? new Date(`${b.payment_date}T00:00:00`).getTime() : NaN;

    if (Number.isNaN(dateA) && Number.isNaN(dateB)) return 0;
    if (Number.isNaN(dateA)) return 1;
    if (Number.isNaN(dateB)) return -1;

    return dateB - dateA;
  });
}

function sumMoney(payments, field) {
  return payments.reduce((total, payment) => {
    const amount = Number(payment?.[field]);
    return Number.isFinite(amount) ? total + amount : total;
  }, 0);
}

/**
 * Resumo calculado no front: fonte dos totais por componente (que o backend
 * não entrega) e da contagem de pagamentos. Progresso e parcelas pagas vêm
 * dos agregados do § 6.1/§ 6.2.
 */
export function paymentsSummary(payments) {
  const list = Array.isArray(payments) ? payments : [];

  const totalAmortized = sumMoney(list, "amortization");
  const totalInterest = sumMoney(list, "interest");
  const totalInsurance = sumMoney(list, "insurance");
  const totalFees = sumMoney(list, "fees");
  const totalAdjustment = sumMoney(list, "adjustment");
  const totalMonetaryCorrection = sumMoney(list, "monetary_correction");
  // Mesma regra do `paid_total` do backend: inclui `monetary_correction`.
  const totalPaid = list.reduce((total, payment) => total + paymentTotal(payment), 0);

  const sorted = sortPaymentsByDateDesc(list);

  return {
    count: list.length,
    totalAmortized,
    totalInterest,
    totalInsurance,
    totalFees,
    totalAdjustment,
    totalMonetaryCorrection,
    totalPaid,
    lastPaymentDate: sorted[0]?.payment_date ?? "",
  };
}

/**
 * Progresso financeiro exibido no card da listagem (§ 6.1): `paid_total`,
 * `remaining_total` e `progress_percentage` do backend.
 */
export function financingProgress(financing) {
  return {
    paidTotal: financing?.paid_total ?? "0.00",
    remainingTotal: financing?.remaining_total ?? "0.00",
    progress: financing?.progress_percentage ?? null,
  };
}

/**
 * Visão derivada usada por `FinancingDetails.jsx`: os agregados do § 6.2
 * (`paid_total`, `installments_paid`, `progress_percentage` e
 * `next_installment`) são a única fonte de progresso/parcelas.
 */
export function financingMetrics(financing) {
  const payments = sortPaymentsByDateDesc(financing?.payments ?? []);
  const installments = Number(financing?.installments) || 0;
  const summary = paymentsSummary(payments);

  const paidParcels = Number(financing?.installments_paid ?? 0);
  const nextInstallment = financing?.next_installment ?? null;

  return {
    summary,
    paidTotal: financing?.paid_total ?? "0.00",
    paidParcels,
    remainingParcels: Math.max(installments - paidParcels, 0),
    progress: toNumber(financing?.progress_percentage),
    lastPaymentDate: summary.lastPaymentDate,
    count: summary.count,
    // `null` quando todas as parcelas foram pagas (`next_installment: null`).
    nextInstallment,
    nextParcel: nextInstallment?.parcel ?? null,
  };
}

