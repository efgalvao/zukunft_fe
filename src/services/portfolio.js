// src/services/portfolio.js
import api from "./api";
import { toMoneyString } from "./financings";
import { attributesOf, extractResource } from "./normalizers";

// Recurso "singleton" por usuário: nunca recebe `:id`.
const PORTFOLIO_TARGETS_PATH = "/api/v1/portfolio/targets";

function normalizeClass(item) {
  if (!item || typeof item !== "object") return null;

  return {
    kind: item.kind ?? null,
    kind_human: item.kind_human ?? item.kind ?? "",
    total_value: item.total_value ?? "0.00",
    real_percentage: item.real_percentage ?? "0.00",
    target_percentage: item.target_percentage ?? "0.00",
    // `deviation` = real − meta (pode ser negativo).
    deviation: item.deviation ?? "0.00",
  };
}

function normalizeTarget(item) {
  if (!item || typeof item !== "object") return null;

  return {
    kind: item.kind ?? null,
    target_percentage: item.target_percentage ?? "0.00",
  };
}

function normalizePortfolioTargets(data) {
  if (!data || typeof data !== "object") return null;

  const resource = extractResource(data);
  const attributes = attributesOf(resource);

  return {
    id: resource?.id ?? attributes.user_id ?? null,
    user_id: attributes.user_id ?? null,
    total_patrimony: attributes.total_patrimony ?? "0.00",
    classes: Array.isArray(attributes.classes)
      ? attributes.classes.map(normalizeClass).filter(Boolean)
      : [],
    targets: Array.isArray(attributes.targets)
      ? attributes.targets.map(normalizeTarget).filter(Boolean)
      : [],
  };
}

/**
 * Formato plano do contrato: `{ "fixed": "60.00", "stock": "40.00" }`.
 * Percentuais são strings com 2 casas; classes em branco não são enviadas
 * (no PATCH as metas não enviadas permanecem inalteradas).
 */
function buildTargetsPayload(targets) {
  const body = {};

  Object.entries(targets ?? {}).forEach(([kind, value]) => {
    if (!kind || value === null || value === undefined || String(value).trim() === "") return;
    body[kind] = toMoneyString(value);
  });

  return body;
}

export async function getPortfolioTargets() {
  const response = await api.get(PORTFOLIO_TARGETS_PATH);
  return normalizePortfolioTargets(response.data);
}

export async function createPortfolioTargets(targets) {
  const response = await api.post(PORTFOLIO_TARGETS_PATH, {
    targets: buildTargetsPayload(targets),
  });
  return normalizePortfolioTargets(response.data);
}

export async function updatePortfolioTargets(targets) {
  const response = await api.patch(PORTFOLIO_TARGETS_PATH, {
    targets: buildTargetsPayload(targets),
  });
  return normalizePortfolioTargets(response.data);
}
