// src/services/home.js
import api from "./api";
import { normalizeTransaction } from "./transactions";
import { attributesOf, extractList, extractResource, toArray } from "./normalizers";
import { toNumber } from "../utils/format";

const HOME_PATH = "/api/v1/home";
const SUMMARY_PATH = "/api/v1/summary";
const PAST_SUMMARY_PATH = "/api/v1/past_summary";
const TRANSACTIONS_PATH = "/api/v1/transactions";
const MONTH_REPORT_PATH = "/api/v1/download_month_report";

export const MONTH_OPTIONS = [
  { value: 1, label: "Janeiro" },
  { value: 2, label: "Fevereiro" },
  { value: 3, label: "Março" },
  { value: 4, label: "Abril" },
  { value: 5, label: "Maio" },
  { value: 6, label: "Junho" },
  { value: 7, label: "Julho" },
  { value: 8, label: "Agosto" },
  { value: 9, label: "Setembro" },
  { value: 10, label: "Outubro" },
  { value: 11, label: "Novembro" },
  { value: 12, label: "Dezembro" },
];

export function monthLabel(month) {
  const parsed = Number(month);
  return MONTH_OPTIONS.find((option) => option.value === parsed)?.label ?? "";
}

/**
 * `month`/`year` são opcionais no contrato: quando ausentes a API usa o período
 * corrente. Só enviamos os parâmetros preenchidos para não gerar `month=` vazio
 * (o que retornaria `422` em vez de usar o default).
 */
function periodParams({ month, year } = {}) {
  const params = {};

  const parsedMonth = Number(month);
  if (Number.isInteger(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12) {
    params.month = parsedMonth;
  }

  const parsedYear = Number(year);
  if (Number.isInteger(parsedYear) && parsedYear >= 1900 && parsedYear <= 2100) {
    params.year = parsedYear;
  }

  return params;
}

function normalizeReport(resource) {
  if (!resource || typeof resource !== "object") return null;

  const attributes = attributesOf(resource);

  return {
    id: attributes.id ?? null,
    reference: attributes.reference ?? null,
    date: attributes.date ?? null,
    savings: attributes.savings ?? "0.00",
    investments: attributes.investments ?? "0.00",
    total: attributes.total ?? "0.00",
    incomes: attributes.incomes ?? "0.00",
    expenses: attributes.expenses ?? "0.00",
    invested: attributes.invested ?? "0.00",
    balance: attributes.balance ?? "0.00",
    card_expenses: attributes.card_expenses ?? "0.00",
    earnings: attributes.earnings ?? "0.00",
    invoice_payments: attributes.invoice_payments ?? "0.00",
    redeemed: attributes.redeemed ?? "0.00",
  };
}

/** Hash `{ nome: "0.00" }` → `[{ name, total }]` preservando a ordem da API. */
function normalizeTotalsHash(hash) {
  if (!hash || typeof hash !== "object") return [];

  return Object.entries(hash).map(([name, total]) => ({
    name,
    total: total ?? "0.00",
  }));
}

/**
 * `expenses_summary` (dashboard) detalha a composição das despesas do mês:
 * `debit + card` formam `total`; `invested` são os aportes com grupo e
 * `groups_total` é a base do bloco "Por grupo · real × meta"
 * (débito + cartão + aportes). Quando a API ainda não envia o campo, derivamos
 * de `user_report` + `Total` de `expenses_by_group` para não zerar a tela.
 */
function normalizeExpensesSummary(source, report, groupsTotal) {
  if (source && typeof source === "object") {
    return {
      debit: source.debit ?? "0.00",
      card: source.card ?? "0.00",
      total: source.total ?? "0.00",
      invested: source.invested ?? "0.00",
      groups_total: source.groups_total ?? groupsTotal ?? "0.00",
    };
  }

  const debit = Number(report?.expenses ?? 0) || 0;
  const card = Number(report?.card_expenses ?? 0) || 0;

  return {
    debit: report?.expenses ?? "0.00",
    card: report?.card_expenses ?? "0.00",
    total: (debit + card).toFixed(2),
    invested: report?.invested ?? "0.00",
    groups_total: groupsTotal ?? "0.00",
  };
}

/**
 * `expenses_by_group_detail` → `{ grupo: { debit, card, invested, total } }`.
 * Preserva as chaves da API (inclusive `Total`) para o detalhamento por grupo.
 */
function normalizeGroupDetail(hash) {
  if (!hash || typeof hash !== "object") return {};

  return Object.fromEntries(
    Object.entries(hash).map(([name, entry]) => [
      name,
      {
        debit: entry?.debit ?? "0.00",
        card: entry?.card ?? "0.00",
        invested: entry?.invested ?? "0.00",
        total: entry?.total ?? "0.00",
      },
    ])
  );
}

/** Lista `[{ name, total, percentage }]` (percentual `null` quando não houver base). */
function normalizeShares(list) {
  return toArray(list).map((item) => ({
    name: item?.name ?? "—",
    total: item?.total ?? "0.00",
    percentage:
      item?.percentage === null || item?.percentage === undefined
        ? null
        : item.percentage,
  }));
}

/** Soma de `total` em listas `[{ name, total }]` (fallback dos `totals` do backend). */
function sumShares(list) {
  return toArray(list).reduce((total, item) => total + toNumber(item?.total), 0);
}

/**
 * `totals` (`api-backend-changes.md` § 9.3): denominadores já calculados pelo
 * backend. Sem o campo, somamos as listas normalizadas para não zerar a tela.
 * `groups` = despesas por grupo (inclui lançamentos legados sem categoria) e
 * não é usado pela tela, por isso não tem fallback.
 */
function normalizePeriodTotals(source, categoryData, groupData) {
  const totals = source && typeof source === "object" ? source : {};

  return {
    categories: totals.categories ?? sumShares(categoryData).toFixed(2),
    groups: totals.groups ?? null,
    groups_with_invested: totals.groups_with_invested ?? sumShares(groupData).toFixed(2),
  };
}

/**
 * `category_data`/`group_data` vazios caem para `charts.*` (mesmo conteúdo em
 * formato de hash), mantendo a tela útil mesmo quando a API só envia o gráfico.
 */
function sharesWithChartFallback(list, chart) {
  const shares = normalizeShares(list);
  if (shares.length > 0) return shares;

  return normalizeTotalsHash(chart).map((entry) => ({ ...entry, percentage: null }));
}

function normalizeAccountEntry(item) {
  return {
    id: item?.id ?? null,
    name: item?.name ?? "—",
    balance: item?.balance ?? "0.00",
    investments: item?.investments ?? "0.00",
    total: item?.total ?? "0.00",
  };
}

function normalizeCardEntry(item) {
  return {
    id: item?.id ?? null,
    name: item?.name ?? "—",
    month_incomes: item?.month_incomes ?? "0.00",
    month_expenses: item?.month_expenses ?? "0.00",
    month_balance: item?.month_balance ?? "0.00",
    card_balance: item?.card_balance ?? "0.00",
  };
}

function normalizeBucketEntry(name, bucket) {
  return {
    name: bucket?.name ?? name ?? "—",
    bucket_key: bucket?.bucket ?? null,
    total_invested: bucket?.total_invested ?? "0.00",
    total_current: bucket?.total_current ?? "0.00",
    count: Number(bucket?.count ?? 0),
  };
}

function normalizeAllocation(allocation) {
  if (!allocation || typeof allocation !== "object") {
    return { total_patrimony: "0.00", classes: [] };
  }

  return {
    total_patrimony: allocation.total_patrimony ?? "0.00",
    classes: toArray(allocation.classes).map((assetClass) => ({
      kind: assetClass?.kind ?? "—",
      kind_human: assetClass?.kind_human ?? assetClass?.kind ?? "—",
      total_value: assetClass?.total_value ?? "0.00",
      real_percentage: assetClass?.real_percentage ?? "0.00",
      target_percentage: assetClass?.target_percentage ?? "0.00",
      deviation: assetClass?.deviation ?? "0.00",
    })),
  };
}

/**
 * Normaliza o resumo consolidado. O payload é o mesmo em `GET /api/v1/summary`
 * e no bloco `summary` embutido em `GET /api/v1/home` (§ 9.1/§ 9.2).
 */
function normalizeSummary(source) {
  const data = source ?? {};
  const expenseByCategory = data.expense_by_category ?? {};
  const report = normalizeReport(data.user_report);
  const expensesByGroup = normalizeTotalsHash(data.expenses_by_group);

  return {
    user_report: report,
    past_reports: toArray(data.past_reports).map(normalizeReport).filter(Boolean),
    past_reports_chart_data: data.past_reports_chart_data ?? null,
    accounts: toArray(data.accounts).map(normalizeAccountEntry),
    cards: toArray(data.cards).map(normalizeCardEntry),
    expense_by_category: {
      card_expenses: normalizeTotalsHash(expenseByCategory.card_expenses),
      account_expenses: normalizeTotalsHash(expenseByCategory.account_expenses),
    },
    incomes_by_category: {
      incomes: normalizeTotalsHash(data.incomes_by_category?.incomes),
    },
    expenses_by_group: expensesByGroup,
    expenses_summary: normalizeExpensesSummary(
      data.expenses_summary,
      report,
      expensesByGroup.find((entry) => entry.name === "Total")?.total
    ),
    expenses_by_group_detail: normalizeGroupDetail(data.expenses_by_group_detail),
    ideal_expenses_data: normalizeTotalsHash(data.ideal_expenses_data),
    investments_by_bucket: Object.entries(data.investments_by_bucket ?? {}).map(
      ([name, bucket]) => normalizeBucketEntry(name, bucket)
    ),
    investments_allocation_percentual: normalizeAllocation(
      data.investments_allocation_percentual
    ),
  };
}

/** `GET /api/v1/summary` — resumo consolidado do mês corrente (dashboard). */
export async function getSummary() {
  const response = await api.get(SUMMARY_PATH);

  return normalizeSummary(extractResource(response.data));
}

/**
 * `GET /api/v1/home` — usuário autenticado, período corrente e o bloco
 * `summary` (§ 9.1, mesmo payload de `GET /api/v1/summary`). Enquanto o backend
 * não enviar `summary`, cai para `GET /api/v1/summary`.
 */
export async function getHome() {
  const response = await api.get(HOME_PATH);
  const data = extractResource(response.data) ?? {};
  const period = data.current_period ?? null;
  const embeddedSummary =
    data.summary && typeof data.summary === "object" && Object.keys(data.summary).length > 0
      ? data.summary
      : null;

  return {
    user: data.user ?? null,
    current_period: period
      ? {
          month: period.month ?? null,
          year: period.year ?? null,
          label: period.label ?? "",
        }
      : null,
    summary: embeddedSummary ? normalizeSummary(embeddedSummary) : await getSummary(),
  };
}

/**
 * `GET /api/v1/past_summary` — resumo detalhado do período informado.
 * Variações chegam como `null` quando não existe base de comparação.
 */
export async function getPastSummary({ month, year } = {}) {
  const response = await api.get(PAST_SUMMARY_PATH, {
    params: periodParams({ month, year }),
  });
  const data = extractResource(response.data) ?? {};
  const categoryData = sharesWithChartFallback(data.category_data, data.charts?.categories);
  const groupData = sharesWithChartFallback(data.group_data, data.charts?.groups);

  return {
    summary: normalizeReport(data.summary),
    expenses_variation: data.expenses_variation ?? null,
    card_expenses_variation: data.card_expenses_variation ?? null,
    incomes_variation: data.incomes_variation ?? null,
    invested_variation: data.invested_variation ?? null,
    category_data: categoryData,
    group_data: groupData,
    totals: normalizePeriodTotals(data.totals, categoryData, groupData),
    charts: {
      categories: data.charts?.categories ?? {},
      groups: data.charts?.groups ?? {},
    },
  };
}

/**
 * `GET /api/v1/transactions` — transações do mês corrente de todas as contas.
 *
 * O contrato pede arrays no formato `chave[]=valor`; montamos a query manualmente
 * com `URLSearchParams` (o Rails decodifica `groups%5B%5D` para `groups[]`) para
 * garantir o nome exato das chaves e não enviar filtros vazios.
 */
export async function getGlobalTransactions({ groups = [], categories = [] } = {}) {
  const query = new URLSearchParams();

  toArray(groups)
    .filter((group) => Boolean(group))
    .forEach((group) => query.append("groups[]", String(group)));

  toArray(categories)
    .filter((id) => id !== null && id !== undefined && id !== "")
    .forEach((id) => query.append("categories[]", String(id)));

  const search = query.toString();
  const response = await api.get(search ? `${TRANSACTIONS_PATH}?${search}` : TRANSACTIONS_PATH);

  return extractList(response.data).map(normalizeTransaction).filter(Boolean);
}

/** Extrai o nome do arquivo do header `Content-Disposition` (exposto no CORS). */
function filenameFromDisposition(disposition) {
  if (!disposition || typeof disposition !== "string") return null;

  const utf8Match = /filename\*=(?:UTF-8|utf-8)''([^;]+)/i.exec(disposition);
  if (utf8Match?.[1]) {
    const raw = utf8Match[1].trim().replace(/^"|"$/g, "");
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }

  const match = /filename="?([^";]+)"?/i.exec(disposition);
  return match?.[1]?.trim() ?? null;
}

function fallbackReportFilename({ month, year } = {}) {
  const now = new Date();
  const parsedMonth = Number(month);
  const parsedYear = Number(year);

  const safeMonth =
    Number.isInteger(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12
      ? parsedMonth
      : now.getMonth() + 1;
  const safeYear = Number.isInteger(parsedYear) ? parsedYear : now.getFullYear();

  return `Resumo_${String(safeMonth).padStart(2, "0")}_${safeYear}.pdf`;
}

function triggerBrowserDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";

  document.body.appendChild(link);
  link.click();
  link.remove();

  // Alguns navegadores só iniciam o download depois do clique; revogamos depois.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Erros de uma requisição `responseType: "blob"` chegam com o corpo JSON dentro
 * de um `Blob`. Convertemos para texto/JSON em `error.response.data` para que
 * `parseApiError` consiga extrair a mensagem amigável da API (`422`, `401`, ...).
 */
async function parseBlobError(error) {
  const data = error?.response?.data;
  if (typeof Blob === "undefined" || !(data instanceof Blob)) return error;

  let text = "";
  try {
    text = await data.text();
  } catch {
    text = "";
  }

  let parsed = null;
  if (text.trim()) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text.trim();
    }
  }

  error.response.data = parsed;
  return error;
}

/**
 * `GET /api/v1/download_month_report` — baixa o PDF do mês e dispara o download
 * no navegador, retornando o nome do arquivo usado.
 */
export async function downloadMonthReport({ month, year } = {}) {
  try {
    const response = await api.get(MONTH_REPORT_PATH, {
      params: periodParams({ month, year }),
      responseType: "blob",
    });

    const filename =
      filenameFromDisposition(response.headers?.["content-disposition"]) ??
      fallbackReportFilename({ month, year });

    triggerBrowserDownload(response.data, filename);

    return filename;
  } catch (error) {
    throw await parseBlobError(error);
  }
}

