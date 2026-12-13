// src/services/financings.js
import api from "./api";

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
 * A correção monetária não é desembolsada pelo usuário: o banco soma esse valor ao
 * saldo devedor. Por isso ela fica de fora dos totais (pagamento e total pago).
 */
export const PAYMENT_TOTAL_FIELDS = PAYMENT_MONEY_FIELDS.filter(
  (field) => field !== "monetary_correction"
);

/**
 * Soma dos valores efetivamente pagos em um pagamento (sem `monetary_correction`).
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

  const attributes = item.attributes ?? item;

  return {
    id: item.id ?? attributes.id,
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
 * `payments` só existe no `show`; no index o contrato não envia pagamentos.
 * `null` indica "pagamentos não carregados" (diferente de lista vazia).
 */
function normalizeFinancing(item) {
  if (!item || typeof item !== "object") return null;

  const attributes = item.attributes ?? item;
  const payments = Array.isArray(attributes.payments)
    ? attributes.payments.map(normalizePayment).filter(Boolean)
    : null;

  return {
    id: item.id ?? attributes.id,
    name: attributes.name ?? "",
    user_id: attributes.user_id ?? null,
    installments: Number(attributes.installments ?? 0),
    borrowed_value: attributes.borrowed_value ?? "0.00",
    payments,
  };
}

function extractList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.financings)) return data.financings;
  return [];
}

function extractFinancing(data) {
  if (!data) return null;
  if (data.data && !Array.isArray(data.data)) return normalizeFinancing(data.data);
  if (data.financing) return normalizeFinancing(data.financing);
  return normalizeFinancing(data);
}

function extractPayment(data) {
  if (!data) return null;
  if (data.data && !Array.isArray(data.data)) return normalizePayment(data.data);
  if (Array.isArray(data.data)) return normalizePayment(data.data[0]);
  if (data.payment) return normalizePayment(data.payment);
  return normalizePayment(data);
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
  return extractList(response.data).map(normalizeFinancing).filter(Boolean);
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
  return extractPayment(response.data);
}

export async function updatePayment(financingId, paymentId, payload) {
  const response = await api.patch(`${paymentsPath(financingId)}/${paymentId}`, {
    payment: buildPaymentPayload(payload),
  });
  return extractPayment(response.data);
}

export async function deletePayment(financingId, paymentId) {
  await api.delete(`${paymentsPath(financingId)}/${paymentId}`);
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

function sumParcels(payments, field) {
  return payments.reduce((total, payment) => {
    const parcels = Number(payment?.[field]);
    return Number.isFinite(parcels) ? total + parcels : total;
  }, 0);
}

/**
 * Resumo calculado no front: o contrato explicita que a API não calcula
 * totais/saldos, apenas expõe os dados cadastrados.
 */
export function paymentsSummary(payments, installments = 0) {
  const list = Array.isArray(payments) ? payments : [];
  const totalInstallments = Number(installments) || 0;
  const paidParcels = sumParcels(list, "paid_parcels");

  const totalAmortized = sumMoney(list, "amortization");
  const totalInterest = sumMoney(list, "interest");
  const totalInsurance = sumMoney(list, "insurance");
  const totalFees = sumMoney(list, "fees");
  const totalAdjustment = sumMoney(list, "adjustment");
  const totalMonetaryCorrection = sumMoney(list, "monetary_correction");
  // `monetary_correction` não entra no total pago: o banco soma esse valor ao saldo devedor.
  const totalPaid = list.reduce((total, payment) => total + paymentTotal(payment), 0);

  const sorted = sortPaymentsByDateDesc(list);

  return {
    count: list.length,
    paidParcels,
    remainingParcels: Math.max(totalInstallments - paidParcels, 0),
    progress: totalInstallments > 0 ? Math.min((paidParcels / totalInstallments) * 100, 100) : 0,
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

