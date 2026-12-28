// src/services/files.js
import api from "./api";
import { invalidateReferenceData } from "./referenceCache";

const UPLOAD_PATH = "/api/v1/upload";

export const TRANSFERENCE_ORIGIN = "transference";

/**
 * Origens aceitas por `POST /api/v1/upload` (api-contract.md - seção 8).
 * `target` indica qual recurso precisa ser escolhido na tela:
 * - `card`: fatura de cartão (`nu_invoice`)
 * - `account`: extrato bancário (`account_id` obrigatório)
 * - `none`: transferências por CSV (`account_id` opcional)
 */
export const FILE_ORIGIN_OPTIONS = [
  { value: "nu_invoice", label: "Fatura Nubank", target: "card" },
  { value: "nu_statement", label: "Extrato Nubank", target: "account" },
  { value: "bb_statement", label: "Extrato Banco do Brasil", target: "account" },
  { value: "ml_statement", label: "Extrato Mercado Livre", target: "account" },
  { value: TRANSFERENCE_ORIGIN, label: "Transferências", target: "none" },
];

function findOrigin(origin) {
  return FILE_ORIGIN_OPTIONS.find((option) => option.value === origin) ?? null;
}

/** Recurso necessário para a origem: `"card"`, `"account"` ou `"none"`. */
export function originTarget(origin) {
  return findOrigin(origin)?.target ?? "account";
}

/** `upload[account_id]` é obrigatório em todas as origens, exceto `transference`. */
export function originRequiresAccount(origin) {
  return originTarget(origin) !== "none";
}

/**
 * Resposta de sucesso (201 Created):
 * `{ status: "success", message: "...", upload: { origin, account_id, processed_count } }`
 */
function normalizeUploadResult(data) {
  const payload = data && typeof data === "object" && !Array.isArray(data) ? data : {};
  const upload =
    payload.upload && typeof payload.upload === "object" ? payload.upload : payload;

  const processedCount = Number(upload.processed_count ?? 0);

  return {
    message: payload.message ?? "Arquivo enviado com sucesso.",
    origin: upload.origin ?? null,
    account_id: upload.account_id ?? null,
    processed_count: Number.isFinite(processedCount) ? processedCount : 0,
  };
}

/**
 * `POST /api/v1/upload` (multipart/form-data)
 *
 * `receiver`/`account_id` é omitido em `transference`, onde o contrato o define
 * como opcional (as contas são identificadas pelo nome dentro do CSV).
 *
 * O `Content-Type` é sobrescrito porque a instância do axios define
 * `application/json` por padrão: com ele o axios serializaria o `FormData` como
 * JSON. Declarando `multipart/form-data` (sem boundary), o browser é quem
 * acrescenta o `boundary` correto.
 */
export async function uploadFile({ file, origin, accountId }) {
  const formData = new FormData();

  formData.append("upload[file]", file);
  formData.append("upload[origin]", origin);

  if (
    originRequiresAccount(origin) &&
    accountId !== null &&
    accountId !== undefined &&
    accountId !== ""
  ) {
    formData.append("upload[account_id]", String(accountId));
  }

  const response = await api.post(UPLOAD_PATH, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });

  // O upload gera transações/faturas: saldos de contas e cartões mudam.
  invalidateReferenceData(["accounts", "cards"]);

  return normalizeUploadResult(response.data);
}
