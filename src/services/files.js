// src/services/files.js
import api from "./api";
import { extractResource, toArray } from "./normalizers";
import { invalidateReferenceData } from "./referenceCache";

const UPLOAD_PATH = "/api/v1/upload";
const UPLOAD_OPTIONS_PATH = "/api/v1/upload/options";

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

function findOrigin(origin, origins = FILE_ORIGIN_OPTIONS) {
  return origins.find((option) => option.value === origin) ?? null;
}

/** Recurso necessário para a origem: `"card"`, `"account"` ou `"none"`. */
export function originTarget(origin, origins = FILE_ORIGIN_OPTIONS) {
  return findOrigin(origin, origins)?.target ?? "account";
}

/** `upload[account_id]` é obrigatório em todas as origens, exceto `transference`. */
export function originRequiresAccount(origin, origins = FILE_ORIGIN_OPTIONS) {
  // `GET /api/v1/upload/options` já manda `requires_account` explícito; a regra
  // derivada do `target` só vale para a lista local (fallback).
  const option = findOrigin(origin, origins);
  if (typeof option?.requires_account === "boolean") return option.requires_account;

  return originTarget(origin, origins) !== "none";
}

/**
 * `GET /api/v1/upload/options` (`api-backend-changes.md` § 8.2) — JSON plano
 * `{ data: { origins, accounts, cards } }`. As contas já vêm sem os cartões e
 * tanto contas quanto cartões vêm ordenados por nome no backend.
 *
 * `origins` carrega o `target` e o `requires_account` de cada origem, então a
 * tela não precisa duplicar essas regras (`FILE_ORIGIN_OPTIONS` é só o
 * fallback local quando o endpoint não está disponível).
 */
function normalizeOriginOption(item) {
  if (!item || typeof item !== "object") return null;

  const value = item.value ?? item.origin ?? null;
  if (!value) return null;

  const target = item.target ?? "account";

  return {
    value: String(value),
    label: item.label ?? String(value),
    target,
    requires_account:
      typeof item.requires_account === "boolean"
        ? item.requires_account
        : target !== "none",
  };
}

function normalizeTargetOption(item) {
  if (!item || typeof item !== "object") return null;

  const id = item.id ?? null;
  if (id === null || id === undefined) return null;

  return { id, name: item.name ?? `#${id}` };
}

export function normalizeUploadOptions(data) {
  const source = data ?? {};

  return {
    origins: toArray(source.origins).map(normalizeOriginOption).filter(Boolean),
    accounts: toArray(source.accounts).map(normalizeTargetOption).filter(Boolean),
    cards: toArray(source.cards).map(normalizeTargetOption).filter(Boolean),
  };
}

/** Origens, contas e cartões do formulário de upload em 1 request. */
export async function getUploadOptions() {
  const response = await api.get(UPLOAD_OPTIONS_PATH);
  return normalizeUploadOptions(extractResource(response.data));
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
