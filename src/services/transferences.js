// src/services/transferences.js
import api from "./api";
import { attributesOf, extractList, normalizeResource, resourceId } from "./normalizers";
import { invalidateReferenceData } from "./referenceCache";

const TRANSFERENCES_PATH = "/api/v1/transferences";

/**
 * `TransferenceSerializer` responde em JSON:API com `sender_name`/`receiver_name`
 * já resolvidos pelo backend (`sender`/`receiver` -> `Account`).
 */
function normalizeTransference(item) {
  if (!item || typeof item !== "object") return null;

  const attributes = attributesOf(item);

  return {
    id: resourceId(item, attributes),
    sender_id: attributes.sender_id ?? null,
    receiver_id: attributes.receiver_id ?? null,
    user_id: attributes.user_id ?? null,
    date: attributes.date ?? "",
    amount: attributes.amount ?? "0.00",
    sender_name: attributes.sender_name ?? "",
    receiver_name: attributes.receiver_name ?? "",
  };
}

function extractTransference(data) {
  return normalizeResource(data, normalizeTransference, "transference");
}

/**
 * Compara duas transferências pela data (desc) e, em empate, pelo id (desc).
 * O contrato já garante `date` decrescente; a ordenação local é apenas uma
 * salvaguarda para manter a tela previsível.
 */
function compareDesc(a, b) {
  const dateA = String(a.date ?? "");
  const dateB = String(b.date ?? "");

  if (dateA !== dateB) return dateA < dateB ? 1 : -1;

  const idA = Number(a.id);
  const idB = Number(b.id);

  if (Number.isFinite(idA) && Number.isFinite(idB) && idA !== idB) {
    return idB - idA;
  }

  return 0;
}

export async function getTransferences() {
  const response = await api.get(TRANSFERENCES_PATH);
  return extractList(response.data, "transferences")
    .map(normalizeTransference)
    .filter(Boolean)
    .sort(compareDesc);
}

/**
 * `POST /api/v1/transferences`
 * `user_id` é injetado pelo backend; `date` é opcional (default: data atual).
 */
export async function createTransference({ senderId, receiverId, amount, date }) {
  const sender = Number(senderId);
  const receiver = Number(receiverId);

  const transference = {
    sender_id: Number.isFinite(sender) && sender > 0 ? sender : null,
    receiver_id: Number.isFinite(receiver) && receiver > 0 ? receiver : null,
    amount,
  };

  // Só envia a data quando informada: sem ela o backend registra na data atual.
  if (date) {
    transference.date = date;
  }

  const response = await api.post(TRANSFERENCES_PATH, { transference });
  // Transferência mexe no saldo das duas contas envolvidas.
  invalidateReferenceData("accounts");
  return extractTransference(response.data);
}
