import { useCallback, useState } from "react";
import {
  ArrowLeftRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Coins,
  CreditCard,
  Download,
  Info,
  Loader2,
  Minus,
  PieChart,
  RefreshCw,
  Table2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  MONTH_OPTIONS,
  downloadMonthReport,
  getPastSummary,
  monthLabel,
} from "../services/home";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";
import { useAsyncData } from "../hooks/useAsyncData";
import DonutChart from "../components/DonutChart";
import { formatCurrency, formatSignedPercentage, toNumber } from "../utils/format";

const NOW = new Date();
const CURRENT_MONTH = NOW.getMonth() + 1;
const CURRENT_YEAR = NOW.getFullYear();

// 12 anos cobrem o ano anterior do mês mais antigo selecionável (jan/ano-11),
// usado como comparação default quando o período analisado é janeiro.
const YEAR_OPTIONS = Array.from({ length: 12 }, (_, index) => CURRENT_YEAR - index);

/** Mês anterior a `(month, year)`, virando o ano quando o mês é janeiro. */
function previousPeriod(month, year) {
  return month === 1 ? { month: 12, year: year - 1 } : { month: month - 1, year };
}

const INITIAL_COMPARE = previousPeriod(CURRENT_MONTH, CURRENT_YEAR);

/** `true` quando a comparação ainda é o mês anterior automático de `(month, year)`. */
function isAutoCompare(compareMonth, compareYear, month, year) {
  const auto = previousPeriod(month, year);
  return Number(compareMonth) === auto.month && Number(compareYear) === auto.year;
}

/**
 * Indicadores do comparativo lado a lado (`comparison.variations`, § 9.3 do
 * contrato). `invert`: em despesas, subir é negativo.
 */
const COMPARISON_METRICS = [
  { key: "incomes", label: "Receitas" },
  { key: "expenses", label: "Despesas (débito)", invert: true },
  { key: "card_expenses", label: "Despesas em cartões", invert: true },
  { key: "expenses_total", label: "Despesas totais (débito + cartão)", invert: true },
  { key: "balance", label: "Saldo do mês" },
  { key: "invested", label: "Aportado no mês" },
  { key: "redeemed", label: "Resgatado" },
  { key: "earnings", label: "Proventos" },
  { key: "invoice_payments", label: "Fatura paga" },
  { key: "investments", label: "Investimentos (patrimônio)" },
  { key: "savings", label: "Poupança" },
  { key: "total", label: "Total (patrimônio)" },
];

/**
 * Tom de cor de um valor monetário. Zero não é positivo: fica neutro para não
 * sugerir ganho onde não houve movimento (mesmo critério adotado na Home).
 */
function toneClass(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed === 0) return "";
  return parsed > 0 ? "positive" : "negative";
}

/** `"123.45"` → `"+R$ 123,45"`; `"-50.00"` → `"-R$ 50,00"`; zero sem sinal. */
function formatSignedCurrency(value) {
  const parsed = toNumber(value);
  const formatted = formatCurrency(Math.abs(parsed));
  if (parsed > 0) return `+${formatted}`;
  if (parsed < 0) return `-${formatted}`;
  return formatted;
}

/** Percentual vindo da API (`"8.00"`, `"-12.50"`, `null`) → number ou `null`. */
function parsePercentage(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Tom do percentual; `null` (sem base) e zero ficam neutros. */
function percentageTone(parsed, invert = false) {
  if (parsed === null || parsed === 0) return "neutral";
  return (parsed > 0) !== invert ? "positive" : "negative";
}

/**
 * Card de variação no padrão da Home (`kpi-delta`): o ícone segue o sinal bruto
 * e o tom de cor respeita `invert` — em despesas, subir é negativo.
 *
 * Com `entry` (`comparison.variations`, § 9.3) mostra também analisado ×
 * comparado e a diferença; sem `entry` cai no `value` legado (4 variações).
 */
function VariationItem({ label, entry = null, value = null, compareLabel, invert = false }) {
  const percentage = parsePercentage(entry ? entry.percentage : value);
  const hasValue = percentage !== null;
  const tone = percentageTone(percentage, invert);
  const Icon = !hasValue || percentage === 0 ? Minus : percentage > 0 ? TrendingUp : TrendingDown;
  const current = entry?.current ?? null;
  const previous = entry?.previous ?? null;
  const difference = entry?.difference ?? null;

  return (
    <article className="variation-card">
      <span className="summary-label">
        <Icon size={16} />
        <span>{label}</span>
      </span>
      <span className={`variation-value ${tone}`}>
        {hasValue ? (
          formatSignedPercentage(percentage)
        ) : (
          <span>Sem base de comparação</span>
        )}
      </span>
      {entry && (current !== null || previous !== null) ? (
        <span className="row-meta">
          {current !== null ? formatCurrency(current) : "—"}
          {" × "}
          {previous !== null ? formatCurrency(previous) : "—"}
          {difference !== null ? ` · ${formatSignedCurrency(difference)}` : ""}
        </span>
      ) : null}
      <span className="row-meta">
        {hasValue ? `vs. ${compareLabel}` : `Sem dados em ${compareLabel}`}
      </span>
    </article>
  );
}

/** Linha do comparativo de indicadores (`comparison.variations`). */
function ComparisonRow({ label, entry, invert = false }) {
  const percentage = parsePercentage(entry?.percentage);
  const tone = percentageTone(percentage, invert);
  const current = entry?.current ?? null;
  const previous = entry?.previous ?? null;
  const difference = entry?.difference ?? null;

  return (
    <tr>
      <td>{label}</td>
      <td className="numeric">{current === null ? "—" : formatCurrency(current)}</td>
      <td className="numeric">{previous === null ? "—" : formatCurrency(previous)}</td>
      <td className={`numeric ${difference === null ? "" : toneClass(difference)}`}>
        {difference === null ? "—" : formatSignedCurrency(difference)}
      </td>
      <td className={`numeric ${tone}`}>
        {percentage === null ? "Sem base" : formatSignedPercentage(percentage)}
      </td>
    </tr>
  );
}

/** Tabela de `category_comparison`/`group_comparison` (união dos dois períodos). */
function ShareComparisonTable({ rows, currentLabel, previousLabel }) {
  return (
    <div className="comparison-scroll">
      <table className="comparison-table">
        <thead>
          <tr>
            <th>Nome</th>
            <th className="numeric">{currentLabel}</th>
            <th className="numeric">{previousLabel}</th>
            <th className="numeric">Diferença</th>
            <th className="numeric">Variação</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const percentage = parsePercentage(row.percentage);
            const difference = row.difference;

            return (
              <tr key={row.name}>
                <td>{row.name}</td>
                <td className="numeric">{formatCurrency(row.current)}</td>
                <td className="numeric">{formatCurrency(row.previous)}</td>
                <td className={`numeric ${difference === null ? "" : toneClass(difference)}`}>
                  {difference === null ? "—" : formatSignedCurrency(difference)}
                </td>
                <td className={`numeric ${percentageTone(percentage)}`}>
                  {percentage === null ? "Sem base" : formatSignedPercentage(percentage)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function PastSummary() {
  const [month, setMonth] = useState(CURRENT_MONTH);
  const [year, setYear] = useState(CURRENT_YEAR);
  const [compareMonth, setCompareMonth] = useState(INITIAL_COMPARE.month);
  const [compareYear, setCompareYear] = useState(INITIAL_COMPARE.year);
  const [error, setError] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(null);
  const [downloadSuccess, setDownloadSuccess] = useState(null);

  const handleApiError = useApiErrorHandler(setError);

  const samePeriod =
    Number(compareMonth) === Number(month) && Number(compareYear) === Number(year);

  const fetchSummary = useCallback(async () => {
    setError(null);
    // O backend não tem regra para período analisado igual ao comparado; a tela
    // mostra o aviso inline e evita a requisição.
    if (samePeriod) return null;
    return getPastSummary({ month, year, compareMonth, compareYear });
  }, [month, year, compareMonth, compareYear, samePeriod]);

  const {
    data: summaryData,
    loading,
    reload: loadSummary,
  } = useAsyncData(fetchSummary, {
    deps: [month, year, compareMonth, compareYear],
    initialData: null,
    fallbackMessage: "Erro ao carregar o resumo do período. Tente novamente.",
    onError: setError,
  });

  // Em erro (ex.: 422 "Período inválido") ou com os dois períodos iguais
  // escondemos o conteúdo anterior para não exibir dados de outro período.
  const data = error || samePeriod ? null : summaryData;

  // Período do PDF (sempre o analisado) e texto usado no loading/erro.
  const periodText = `${monthLabel(month)} de ${year}`;

  // Enquanto a comparação for o mês anterior automático, ela acompanha o
  // período analisado; uma escolha manual do usuário é preservada.
  const handleMonthChange = (nextMonth) => {
    if (isAutoCompare(compareMonth, compareYear, month, year)) {
      const nextCompare = previousPeriod(nextMonth, year);
      setCompareMonth(nextCompare.month);
      setCompareYear(nextCompare.year);
    }
    setMonth(nextMonth);
  };

  const handleYearChange = (nextYear) => {
    if (isAutoCompare(compareMonth, compareYear, month, year)) {
      const nextCompare = previousPeriod(month, nextYear);
      setCompareMonth(nextCompare.month);
      setCompareYear(nextCompare.year);
    }
    setYear(nextYear);
  };

  const handleDownload = async () => {
    setDownloading(true);
    setDownloadError(null);
    setDownloadSuccess(null);

    try {
      const filename = await downloadMonthReport({ month, year });
      setDownloadSuccess(`Relatório de ${periodText} gerado: ${filename}`);
    } catch (err) {
      const parsed = parseApiError(
        err,
        "Erro ao baixar o relatório do período. Tente novamente."
      );

      if (parsed.unauthorized) {
        handleApiError(err, "Erro ao baixar o relatório do período. Tente novamente.");
      } else {
        setDownloadError(parsed.message);
      }

      console.error(err);
    } finally {
      setDownloading(false);
    }
  };

  const report = data?.summary ?? null;
  const comparison = data?.comparison ?? null;
  const comparisonSummary = comparison?.summary ?? null;

  // Rótulos saem de `period`/`comparison.period` da API (inclui o default de
  // comparação resolvido no backend), com fallback para a seleção da tela.
  const analyzedPeriod = data?.period ?? { month, year };
  const analysisText = `${monthLabel(analyzedPeriod.month ?? month)} de ${
    analyzedPeriod.year ?? year
  }`;
  const comparisonPeriod = comparison?.period ?? { month: compareMonth, year: compareYear };
  const comparisonText = `${monthLabel(comparisonPeriod.month ?? compareMonth)} de ${
    comparisonPeriod.year ?? compareYear
  }`;
  // Cabeçalhos das tabelas: `MM/AA` da API ou derivado da seleção.
  const analysisShort =
    analyzedPeriod.label ||
    `${String(analyzedPeriod.month ?? month).padStart(2, "0")}/${analyzedPeriod.year ?? year}`;
  const comparisonShort =
    comparisonPeriod.label ||
    `${String(comparisonPeriod.month ?? compareMonth).padStart(2, "0")}/${
      comparisonPeriod.year ?? compareYear
    }`;

  // "Despesas" aqui = débito + cartão (`expenses_total`, § 9.3), com fallback de
  // soma local para APIs sem o campo. `expenses_variation` continua só débito.
  const fallbackExpensesTotal = report
    ? (Number(report.expenses) || 0) + (Number(report.card_expenses) || 0)
    : 0;
  const expensesTotal = data?.expenses_total ?? fallbackExpensesTotal;
  const categoryData = data?.category_data ?? [];
  const groupData = data?.group_data ?? [];
  // `totals` vem do backend (§ 9.3): denominadores já calculados, sem soma no FE.
  const categoryTotal = toNumber(data?.totals?.categories);
  const groupTotal = toNumber(data?.totals?.groups_with_invested);

  const variations = comparison?.variations ?? {};
  const categoryComparison = comparison?.category_comparison ?? [];
  const groupComparison = comparison?.group_comparison ?? [];

  const hasReport = Boolean(report);
  const hasBreakdown = categoryData.length > 0 || groupData.length > 0;
  const hasComparison = Boolean(comparison);
  const hasContent = hasReport || hasBreakdown || hasComparison;

  // Com `comparison` a variação do cartão vem do bloco novo; sem ele mantemos o
  // campo legado e o rótulo fixo "mês anterior".
  const cardUsagePercentage = parsePercentage(
    comparison ? variations.card_expenses?.percentage : data?.card_expenses_variation
  );
  const cardUsageLabel = comparison ? comparisonText : "mês anterior";

  return (
    <div className="page-container">
      <header className="page-header">
        <div className="header-title">
          <div className="header-icon">
            <BarChart3 size={26} />
          </div>
          <div>
            <h1>Resumo Mensal</h1>
            <p>Compare o consolidado de dois meses distintos.</p>
          </div>
        </div>
      </header>

      <section className="filters-panel">
        <label className="field" htmlFor="past-summary-month">
          <span>
            <CalendarDays size={16} />
            <span>Mês analisado</span>
          </span>
          <select
            id="past-summary-month"
            value={month}
            onChange={(event) => handleMonthChange(Number(event.target.value))}
            disabled={loading}
          >
            {MONTH_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field" htmlFor="past-summary-year">
          <span>
            <CalendarDays size={16} />
            <span>Ano analisado</span>
          </span>
          <select
            id="past-summary-year"
            value={year}
            onChange={(event) => handleYearChange(Number(event.target.value))}
            disabled={loading}
          >
            {YEAR_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label className="field" htmlFor="past-summary-compare-month">
          <span>
            <ArrowLeftRight size={16} />
            <span>Mês de comparação</span>
          </span>
          <select
            id="past-summary-compare-month"
            value={compareMonth}
            onChange={(event) => setCompareMonth(Number(event.target.value))}
            disabled={loading}
          >
            {MONTH_OPTIONS.map((option) => (
              <option
                key={option.value}
                value={option.value}
                disabled={compareYear === year && option.value === month}
              >
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field" htmlFor="past-summary-compare-year">
          <span>
            <ArrowLeftRight size={16} />
            <span>Ano de comparação</span>
          </span>
          <select
            id="past-summary-compare-year"
            value={compareYear}
            onChange={(event) => setCompareYear(Number(event.target.value))}
            disabled={loading}
          >
            {YEAR_OPTIONS.map((option) => (
              <option
                key={option}
                value={option}
                disabled={option === year && compareMonth === month}
              >
                {option}
              </option>
            ))}
          </select>
        </label>

        <div className="filters-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => loadSummary({ silent: true, force: true })}
            disabled={loading}
          >
            <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
            <span>Atualizar</span>
          </button>

          <button
            type="button"
            className="btn-primary"
            onClick={handleDownload}
            disabled={downloading || loading}
          >
            {downloading ? (
              <Loader2 className="animate-spin" size={18} />
            ) : (
              <Download size={18} />
            )}
            <span>{downloading ? "Gerando PDF..." : "Baixar PDF do período"}</span>
          </button>
        </div>
      </section>

      {error ? (
        <div className="error-message">
          <span>{error}</span>
          <button type="button" className="btn-secondary" onClick={() => loadSummary()}>
            <RefreshCw size={16} />
            <span>Tentar novamente</span>
          </button>
        </div>
      ) : null}
      {downloadError ? (
        <div className="error-message">
          <span>{downloadError}</span>
        </div>
      ) : null}

      {downloadSuccess ? (
        <div className="success-message">
          <CheckCircle2 size={18} />
          <span>{downloadSuccess}</span>
        </div>
      ) : null}

      {samePeriod ? (
        <div className="error-message">
          <span>Escolha um período de comparação diferente do período analisado.</span>
        </div>
      ) : null}

      {loading && !data ? (
        <div className="center-container">
          <Loader2 className="animate-spin" size={48} />
          <p>Carregando o resumo de {periodText}...</p>
        </div>
      ) : null}

      {!loading && !hasContent && !error && !samePeriod ? (
        <div className="empty-state">
          <div className="empty-icon">
            <BarChart3 size={48} />
          </div>
          <h2>Nenhum relatório consolidado</h2>
          <p>Não há relatório consolidado para {periodText}.</p>
          <p className="empty-text">
            Selecione outro mês/ano ou consolide o relatório do período em uma conta.
          </p>
        </div>
      ) : null}

      {hasContent ? (
        <>
          <h2 className="section-heading">
            <Wallet size={18} />
            <span>Mês fechado · {analysisText}</span>
          </h2>

          {!hasReport ? (
            <div className="info-message">
              <Info size={18} />
              <span>
                Sem relatório consolidado em {analysisText}. Exibindo o detalhamento e a
                comparação a partir das transações do período.
              </span>
            </div>
          ) : null}

          {hasReport ? (
          <section className="summary-cards">
            <article className="summary-card">
              <span className="summary-label">
                <Wallet size={16} />
                <span>Total</span>
              </span>
              <span className="summary-value">{formatCurrency(report.total)}</span>
            </article>

            <article className="summary-card">
              <span className="summary-label">
                <TrendingUp size={16} />
                <span>Receitas</span>
              </span>
              <span className="summary-value positive">{formatCurrency(report.incomes)}</span>
            </article>

            <article className="summary-card">
              <span className="summary-label">
                <TrendingDown size={16} />
                <span>Despesas</span>
              </span>
              <span className="summary-value negative">{formatCurrency(expensesTotal)}</span>
              <span className="row-meta">Débito {formatCurrency(report.expenses)}</span>
              <span className="row-meta">Cartão {formatCurrency(report.card_expenses)}</span>
            </article>

            <article className="summary-card">
              <span className="summary-label">
                <BarChart3 size={16} />
                <span>Saldo do mês</span>
              </span>
              <span className={`summary-value ${toneClass(report.balance)}`}>
                {formatCurrency(report.balance)}
              </span>
            </article>

            <article className="summary-card">
              <span className="summary-label">
                <Coins size={16} />
                <span>Investimentos</span>
              </span>
              <span className="summary-value">{formatCurrency(report.investments)}</span>
              <span className="row-meta">
                Aportado no mês {formatCurrency(report.invested)}
              </span>
              <span className="row-meta">Resgatado {formatCurrency(report.redeemed)}</span>
              <span className="row-meta">Proventos {formatCurrency(report.earnings)}</span>
            </article>

            <article className="summary-card">
              <span className="summary-label">
                <CreditCard size={16} />
                <span>Uso do cartão</span>
              </span>
              <span className="summary-value">{formatCurrency(report.card_expenses)}</span>
              <span className="row-meta">
                {cardUsagePercentage === null
                  ? "Sem base de comparação"
                  : `Variação vs. ${cardUsageLabel} ${formatSignedPercentage(
                      cardUsagePercentage
                    )}`}
              </span>
              <span className="row-meta">
                Fatura paga {formatCurrency(report.invoice_payments)}
              </span>
            </article>
          </section>
          ) : null}

          {hasComparison ? (
            <>
              <h2 className="section-heading">
                <ArrowLeftRight size={18} />
                <span>Variação vs. {comparisonText}</span>
              </h2>

              {!comparisonSummary ? (
                <p className="comparison-note">
                  <Info size={14} />
                  <span>
                    Sem relatório consolidado em {comparisonText}: indicadores do mês comparado
                    ficam sem base de comparação.
                  </span>
                </p>
              ) : null}

              <section className="variations">
                <VariationItem
                  label="Receitas"
                  entry={variations.incomes}
                  compareLabel={comparisonText}
                />
                <VariationItem
                  label="Despesas (débito)"
                  entry={variations.expenses}
                  compareLabel={comparisonText}
                  invert
                />
                <VariationItem
                  label="Despesas em cartões"
                  entry={variations.card_expenses}
                  compareLabel={comparisonText}
                  invert
                />
                <VariationItem
                  label="Investimentos"
                  entry={variations.investments}
                  compareLabel={comparisonText}
                />
              </section>

              <h2 className="section-heading">
                <Table2 size={18} />
                <span>
                  Comparativo · {analysisText} × {comparisonText}
                </span>
              </h2>

              <section className="panel comparison-panel">
                <div className="comparison-scroll">
                  <table className="comparison-table">
                    <thead>
                      <tr>
                        <th>Indicador</th>
                        <th className="numeric">{analysisShort}</th>
                        <th className="numeric">{comparisonShort}</th>
                        <th className="numeric">Diferença</th>
                        <th className="numeric">Variação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {COMPARISON_METRICS.map((metric) => (
                        <ComparisonRow
                          key={metric.key}
                          label={metric.label}
                          entry={variations[metric.key]}
                          invert={metric.invert}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          ) : (
            <>
              <h2 className="section-heading">
                <TrendingUp size={18} />
                <span>Variação vs. mês anterior</span>
              </h2>

              <section className="variations">
                <VariationItem
                  label="Receitas"
                  value={data.incomes_variation}
                  compareLabel="mês anterior"
                />
                <VariationItem
                  label="Despesas (débito)"
                  value={data.expenses_variation}
                  compareLabel="mês anterior"
                  invert
                />
                <VariationItem
                  label="Despesas em cartões"
                  value={data.card_expenses_variation}
                  compareLabel="mês anterior"
                  invert
                />
                <VariationItem
                  label="Investimentos"
                  value={data.invested_variation}
                  compareLabel="mês anterior"
                />
              </section>
            </>
          )}

          <h2 className="section-heading">
            <PieChart size={18} />
            <span>Despesas no período</span>
          </h2>

          <div className="panels-grid">
            <section className="panel">
              <h2>
                <PieChart size={20} />
                <span>Por categoria</span>
              </h2>
              <p className="panel-subtitle">
                Total {formatCurrency(categoryTotal)} · {categoryData.length} categoria(s)
              </p>
              <DonutChart
                segments={categoryData.map((entry) => ({
                  key: entry.name,
                  label: entry.name,
                  value: entry.total,
                }))}
                centerLabel="Categorias"
                centerValue={formatCurrency(categoryTotal)}
                emptyMessage="Nenhuma despesa por categoria no período."
              />
            </section>

            <section className="panel">
              <h2>
                <BarChart3 size={20} />
                <span>Por grupo</span>
              </h2>
              <p className="panel-subtitle">
                Total {formatCurrency(groupTotal)} (débito + cartão + aportes) ·{" "}
                {groupData.length} grupo(s)
              </p>
              <DonutChart
                segments={groupData.map((entry) => ({
                  key: entry.name,
                  label: entry.name,
                  value: entry.total,
                }))}
                centerLabel="Grupos"
                centerValue={formatCurrency(groupTotal)}
                emptyMessage="Nenhuma despesa por grupo no período."
              />
            </section>
          </div>

          {hasComparison && (categoryComparison.length > 0 || groupComparison.length > 0) ? (
            <>
              <h2 className="section-heading">
                <ArrowLeftRight size={18} />
                <span>Comparação por categoria e grupo</span>
              </h2>

              <div className="panels-grid">
                {categoryComparison.length > 0 ? (
                  <section className="panel">
                    <h2>
                      <PieChart size={20} />
                      <span>Por categoria</span>
                    </h2>
                    <p className="panel-subtitle">
                      {analysisText} × {comparisonText}
                    </p>
                    <ShareComparisonTable
                      rows={categoryComparison}
                      currentLabel={analysisShort}
                      previousLabel={comparisonShort}
                    />
                  </section>
                ) : null}

                {groupComparison.length > 0 ? (
                  <section className="panel">
                    <h2>
                      <BarChart3 size={20} />
                      <span>Por grupo</span>
                    </h2>
                    <p className="panel-subtitle">
                      {analysisText} × {comparisonText}
                    </p>
                    <ShareComparisonTable
                      rows={groupComparison}
                      currentLabel={analysisShort}
                      previousLabel={comparisonShort}
                    />
                  </section>
                ) : null}
              </div>
            </>
          ) : null}
        </>
      ) : null}

      <style>{pageStyles}</style>
    </div>
  );
}

const pageStyles = `
  .page-container {
    max-width: 1126px;
    margin: 0 auto;
    padding: 40px 20px;
    flex-grow: 1;
  }

  .page-header {
    margin-bottom: 24px;
  }

  .header-title {
    display: flex;
    align-items: center;
    gap: 16px;
    text-align: left;
  }

  .header-icon {
    width: 52px;
    height: 52px;
    border-radius: 14px;
    background-color: var(--accent-bg);
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .header-title h1 {
    margin: 0 0 4px 0;
    font-size: 30px;
  }

  .header-title p {
    color: var(--text);
    font-size: 16px;
  }

  .filters-panel {
    display: flex;
    align-items: flex-end;
    gap: 16px;
    flex-wrap: wrap;
    padding: 20px;
    margin-bottom: 24px;
    background-color: var(--bg);
    border: 1px solid var(--border);
    border-radius: 16px;
    box-shadow: var(--shadow);
    text-align: left;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 160px;
  }

  .field > span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: var(--text);
  }

  .field select {
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background-color: var(--bg);
    color: var(--text-h);
    font-size: 15px;
    font-family: inherit;
    cursor: pointer;
  }

  .field select:focus {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  .field select:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .filters-actions {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    margin-left: auto;
  }

  .btn-primary {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background-color: var(--accent);
    color: white;
    border: none;
    padding: 10px 18px;
    border-radius: 8px;
    font-size: 15px;
    font-weight: 500;
    cursor: pointer;
    transition: opacity 0.2s;
  }

  .btn-primary:hover {
    opacity: 0.9;
  }

  .btn-primary:disabled,
  .btn-secondary:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .btn-secondary {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background-color: transparent;
    color: var(--text);
    border: 1px solid var(--border);
    padding: 9px 14px;
    border-radius: 8px;
    font-size: 15px;
    font-weight: 500;
    cursor: pointer;
    transition: background-color 0.2s;
  }

  .btn-secondary:hover {
    background-color: var(--social-bg);
    color: var(--text-h);
  }

  .section-heading {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 32px 0 16px 0;
    font-size: 14px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: var(--text);
    text-align: left;
  }

  .section-heading svg {
    color: var(--accent);
    flex-shrink: 0;
  }

  .summary-cards {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
    margin-bottom: 24px;
  }

  .summary-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 20px;
    background-color: var(--bg);
    border: 1px solid var(--border);
    border-radius: 14px;
    text-align: left;
    box-shadow: var(--shadow);
  }

  .summary-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: var(--text);
  }

  .summary-value {
    font-size: 24px;
    font-weight: 600;
    font-family: var(--mono);
    color: var(--text-h);
  }

  .summary-value.positive {
    color: #22c55e;
  }

  .summary-value.negative {
    color: #ef4444;
  }

  .row-meta {
    font-size: 13px;
    color: var(--text);
  }

  .variations {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 16px;
    margin-bottom: 20px;
  }

  .variation-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 20px;
    background-color: var(--bg);
    border: 1px solid var(--border);
    border-radius: 14px;
    text-align: left;
    box-shadow: var(--shadow);
  }

  .variation-value {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-family: var(--mono);
    font-size: 22px;
    font-weight: 600;
    color: var(--text-h);
  }

  .variation-value.positive {
    color: #22c55e;
  }

  .variation-value.negative {
    color: #ef4444;
  }

  .variation-value.neutral {
    color: var(--text);
    font-size: 14px;
    font-weight: 500;
  }

  .info-message {
    display: flex;
    align-items: center;
    gap: 8px;
    background-color: var(--accent-bg);
    color: var(--text-h);
    padding: 14px 16px;
    border-radius: 8px;
    margin-bottom: 20px;
    text-align: left;
    font-size: 14px;
  }

  .info-message svg {
    color: var(--accent);
    flex-shrink: 0;
  }

  .comparison-note {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: -8px 0 16px 0;
    font-size: 13px;
    color: var(--text);
    text-align: left;
  }

  .comparison-note svg {
    color: var(--accent);
    flex-shrink: 0;
  }

  .comparison-scroll {
    overflow-x: auto;
  }

  .comparison-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
    text-align: left;
  }

  .comparison-table th {
    padding: 0 12px 10px 0;
    border-bottom: 1px solid var(--border);
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    color: var(--text);
    white-space: nowrap;
  }

  .comparison-table td {
    padding: 10px 12px 10px 0;
    border-bottom: 1px solid var(--border);
    color: var(--text-h);
    white-space: nowrap;
  }

  .comparison-table tbody tr:last-child td {
    border-bottom: none;
  }

  .comparison-table th:last-child,
  .comparison-table td:last-child {
    padding-right: 0;
  }

  .comparison-table .numeric {
    text-align: right;
    font-family: var(--mono);
  }

  .comparison-table td.positive {
    color: #22c55e;
  }

  .comparison-table td.negative {
    color: #ef4444;
  }

  .panels-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 20px;
  }

  .panel {
    background-color: var(--bg);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 24px;
    text-align: left;
    box-shadow: var(--shadow);
    margin-bottom: 20px;
  }

  .panels-grid .panel {
    margin-bottom: 0;
  }

  .panel h2 {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 18px;
    margin: 0 0 16px 0;
  }

  .panel h2 svg {
    color: var(--accent);
  }

  .panel-subtitle {
    font-size: 13px;
    color: var(--text);
    margin: -8px 0 16px 0;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 48px 24px;
    background-color: var(--code-bg);
    border: 1px solid var(--border);
    border-radius: 12px;
    color: var(--text);
    text-align: center;
  }

  .empty-state h2 {
    margin: 0;
    font-size: 18px;
    color: var(--text-h);
  }

  .empty-state p {
    margin: 0;
    font-size: 14px;
  }

  .empty-icon {
    color: var(--text);
  }

  .empty-text {
    font-size: 14px;
    color: var(--text);
    margin: 0;
  }

  .error-message {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    background-color: rgba(255, 59, 59, 0.1);
    color: #ff3b3b;
    padding: 16px;
    border-radius: 8px;
    margin-bottom: 24px;
    text-align: left;
  }

  .error-message .btn-secondary {
    color: inherit;
    border-color: currentColor;
  }

  .success-message {
    display: flex;
    align-items: center;
    gap: 8px;
    background-color: rgba(34, 197, 94, 0.12);
    color: #22c55e;
    padding: 16px;
    border-radius: 8px;
    margin-bottom: 24px;
    text-align: left;
  }

  .center-container {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 50vh;
    gap: 16px;
    color: var(--text);
  }

  .animate-spin {
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }

  @media (max-width: 1024px) {
    .summary-cards {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .page-container {
      padding: 24px 16px;
    }

    .header-title h1 {
      font-size: 24px;
    }

    .header-title p {
      font-size: 14px;
    }

    .section-heading {
      margin-top: 28px;
    }

    .summary-value {
      font-size: 22px;
    }

    .summary-cards {
      grid-template-columns: 1fr;
    }

    .panel {
      padding: 18px;
    }
  }
`;
