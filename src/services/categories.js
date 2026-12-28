import api from "./api";
import { attributesOf, extractList, normalizeResource } from "./normalizers";
import { invalidateReferenceData } from "./referenceCache";

const CATEGORIES_PATH = "/api/v1/categories";

// Enums do contrato (api-contract.md - seção 1): classificação especial da categoria.
export const CATEGORY_KIND_OPTIONS = [
  { value: "", label: "Categoria comum" },
  { value: "earning", label: "Proventos" },
  { value: "salary", label: "Salário" },
  { value: "cashback", label: "Cashback" },
];

const VALID_KINDS = new Set(
  CATEGORY_KIND_OPTIONS.map((option) => option.value).filter(Boolean)
);

/** Normaliza o `kind` recebido: qualquer valor fora do enum vira `null` (categoria comum). */
export function normalizeCategoryKind(value) {
  return VALID_KINDS.has(value) ? value : null;
}

/** Rótulo de exibição do `kind`; categorias sem classificação aparecem como "Categoria". */
export function categoryKindLabel(value) {
  if (!value) return "Categoria";
  return CATEGORY_KIND_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

/**
 * `attributes.id` é numérico no contrato (o `id` do recurso é string). Mantemos o id
 * numérico porque as telas cruzam `category.id` com `transaction.category_id`.
 */
function toCategoryId(attributes, resource) {
  const rawId = attributes.id ?? resource?.id;
  if (rawId === null || rawId === undefined || rawId === "") return rawId;
  const numericId = Number(rawId);
  return Number.isNaN(numericId) ? rawId : numericId;
}

export function normalizeCategory(resource) {
  if (!resource || typeof resource !== "object") return null;

  const attributes = attributesOf(resource);

  return {
    id: toCategoryId(attributes, resource),
    name: attributes.name ?? "",
    kind: normalizeCategoryKind(attributes.kind),
  };
}

export async function getCategories() {
  const response = await api.get(CATEGORIES_PATH);
  return extractList(response.data, "categories").map(normalizeCategory).filter(Boolean);
}

/** `POST /api/v1/categories` — `kind: ""`/`null` é gravado como `null` pelo backend. */
export async function createCategory(name, kind = "") {
  const response = await api.post(CATEGORIES_PATH, {
    category: {
      name,
      kind: normalizeCategoryKind(kind) ?? "",
    },
  });
  invalidateReferenceData("categories");
  return normalizeResource(response.data, normalizeCategory, "category");
}

/**
 * `PATCH /api/v1/categories/:id` — campos omitidos ficam como estão.
 * Para remover a classificação especial, envie `kind: ""` (ou `null`).
 */
export async function updateCategory(id, { name, kind } = {}) {
  const payload = {};
  if (name !== undefined) payload.name = name;
  if (kind !== undefined) payload.kind = normalizeCategoryKind(kind) ?? "";

  const response = await api.patch(`${CATEGORIES_PATH}/${id}`, {
    category: payload,
  });
  invalidateReferenceData("categories");
  return normalizeResource(response.data, normalizeCategory, "category");
}

export async function deleteCategory(id) {
  await api.delete(`${CATEGORIES_PATH}/${id}`);
  invalidateReferenceData("categories");
}
