import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  CreditCard,
  Loader2,
  Download,
  BarChart3,
  Landmark,
  PieChart,
  RefreshCw,
  Coins,
  PiggyBank,
  Target,
  History,
  Table2,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { getHome, getSummary, downloadMonthReport } from "../services/home";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";
import DonutChart from "../components/DonutChart";
import LineChart from "../components/LineChart";

// Mesmo recorte do legado/organizer_v2: até 6 relatórios anteriores.
const PAST_MONTHS_LIMIT = 6;

const MONTH_LABELS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatCurrency(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(toNumber(value));
}

function formatPercentage(value) {
  return `${toNumber(value).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

function formatSignedPercentage(value) {
  const parsed = toNumber(value);
  return `${parsed > 0 ? "+" : ""}${formatPercentage(parsed)}`;
}

/**
 * A API expõe `reference` como "12/26" ou como inteiro (ex.: 223 = 02/23),
 * então completamos com zero à esquerda antes de formatar como MM/AA.
 */
function formatReference(reference) {
  if (reference === null || reference === undefined || reference === "") return "";

  const value = String(reference);
  if (value.includes("/")) return value;

  const padded = value.padStart(4, "0");
  return padded.length === 4 ? `${padded.slice(0, 2)}/${padded.slice(2)}` : value;
}

function parseReportDate(dateString) {
  if (!dateString) return null;
  const date = new Date(`${dateString}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatMonthLabel(dateString) {
  const date = parseReportDate(dateString);
  if (!date) return "";

  return `${MONTH_LABELS[date.getMonth()]}/${String(date.getFullYear()).slice(2)}`;
}

function formatReportPeriod(item) {
  return formatReference(item?.reference) || formatMonthLabel(item?.date);
}

function percentOf(value, total) {
  const parsedValue = Number(value);
  const parsedTotal = Number(total);

  if (!Number.isFinite(parsedValue) || !Number.isFinite(parsedTotal) || parsedTotal === 0) {
    return 0;
  }

  return (parsedValue / parsedTotal) * 100;
}

// Mantém as barras dentro do track quando a API devolve percentuais fora de 0–100.
function clampPercentage(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(100, Math.max(0, parsed));
}

function sumValues(list, getter) {
  return (list ?? []).reduce((total, item) => total + toNumber(getter(item)), 0);
}

function sumTotals(list) {
  return sumValues(list, (item) => item.total);
}

/**
 * Tom de cor de um valor monetário. Zero não é positivo: fica neutro para não
 * sugerir ganho onde não houve movimento.
 */
function toneClass(value) {
  const parsed = toNumber(value);
  if (parsed > 0) return "positive";
  if (parsed < 0) return "negative";
  return "";
}

/** Variação percentual entre dois períodos; `null` quando não há base. */
function variation(current, previous) {
  const currentValue = Number(current);
  const previousValue = Number(previous);

  if (
    !Number.isFinite(currentValue) ||
    !Number.isFinite(previousValue) ||
    previousValue === 0
  ) {
    return null;
  }

  return ((currentValue - previousValue) / Math.abs(previousValue)) * 100;
}

/**
 * Variação vs. relatório anterior. Em despesas usamos `invert` para que o
 * aumento apareça como negativo (vermelho), mantendo a leitura financeira.
 */
function DeltaBadge({ value, invert = false, label }) {
  const hasValue = value !== null && value !== undefined && Number.isFinite(Number(value));
  const parsed = hasValue ? Number(value) : 0;
  const tone =
    !hasValue || parsed === 0 ? "neutral" : (parsed > 0) !== invert ? "positive" : "negative";
  const Icon = !hasValue || parsed === 0 ? Minus : parsed > 0 ? ArrowUpRight : ArrowDownRight;

  return (
    <span className={`kpi-delta ${tone}`}>
      <Icon size={14} />
      <span>{hasValue ? formatSignedPercentage(parsed) : "sem base de comparação"}</span>
      {hasValue && label ? <span className="kpi-delta-label">{label}</span> : null}
    </span>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [home, setHome] = useState(null);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(null);
  const [downloadSuccess, setDownloadSuccess] = useState(null);

  const handleApiError = useApiErrorHandler(setError);

  const loadData = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        setError(null);

        // `getHome` alimenta apenas a saudação/período: se falhar, o dashboard
        // continua útil com os dados do resumo.
        const [homeData, summaryData] = await Promise.all([
          getHome().catch(() => null),
          getSummary(),
        ]);

        setHome(homeData);
        setSummary(summaryData);
      } catch (err) {
        handleApiError(err, "Erro ao carregar o resumo financeiro. Tente novamente mais tarde.");
        console.error(err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    // Mesmo padrão adotado nas demais telas: busca inicial em função async no efeito
    async function fetchData() {
      await loadData();
    }

    fetchData();
  }, [loadData]);

  const handleDownload = async () => {
    try {
      setDownloading(true);
      setDownloadError(null);
      setDownloadSuccess(null);

      await downloadMonthReport();
      setDownloadSuccess("Relatório do mês baixado com sucesso!");
    } catch (err) {
      console.error(err);

      const { message } = parseApiError(err);
      setDownloadError(message || "Erro ao baixar o relatório. Tente novamente.");
    } finally {
      setDownloading(false);
    }
  };

  // Todas as agregações são derivadas do único payload de `GET /summary`
  // (nenhuma requisição extra) e recalculadas apenas quando ele muda.
  const view = useMemo(() => {
    const report = summary?.user_report ?? null;
    const accounts = summary?.accounts ?? [];
    const cards = summary?.cards ?? [];
    const pastReports = summary?.past_reports ?? [];
    const cardExpenses = summary?.expense_by_category?.card_expenses ?? [];
    const accountExpenses = summary?.expense_by_category?.account_expenses ?? [];
    const incomeEntries = summary?.incomes_by_category?.incomes ?? [];
    const buckets = summary?.investments_by_bucket ?? [];
    const allocation = summary?.investments_allocation_percentual ?? {
      total_patrimony: "0.00",
      classes: [],
    };
    // Composição das despesas corrigida pela API (débito, cartão, aportes).
    const expensesSummary = summary?.expenses_summary ?? null;
    const groupDetail = summary?.expenses_by_group_detail ?? {};

    // "Total" é uma linha de fechamento da API: não deve virar barra/linha.
    const groupEntries = (summary?.expenses_by_group ?? []).filter(
      (entry) => entry.name !== "Total"
    );
    const groupTotalEntry = (summary?.expenses_by_group ?? []).find(
      (entry) => entry.name === "Total"
    );
    const idealEntries = summary?.ideal_expenses_data ?? [];
    const idealTotalEntry = idealEntries.find((entry) => entry.name === "Total");

    const groupRealTotal = groupTotalEntry
      ? toNumber(groupTotalEntry.total)
      : sumTotals(groupEntries);
    const groupIdealTotal = idealTotalEntry
      ? toNumber(idealTotalEntry.total)
      : sumTotals(idealEntries.filter((entry) => entry.name !== "Total"));
    const idealByGroup = new Map(
      idealEntries.map((entry) => [entry.name, toNumber(entry.total)])
    );

    const groupRows = groupEntries.map((entry) => {
      const real = toNumber(entry.total);
      const ideal = idealByGroup.has(entry.name) ? idealByGroup.get(entry.name) : null;
      // Meta zerada ou ausente não é meta: evita "acima/abaixo da meta" sem base.
      const hasIdeal = ideal !== null && ideal > 0;
      const difference = hasIdeal ? real - ideal : null;
      // A barra é proporcional ao maior valor da própria linha (real ou meta),
      // com uma folga para o marcador, para que grupos pequenos continuem
      // visíveis. Sem meta, a referência volta a ser o total do período.
      const scaleBase = hasIdeal
        ? Math.max(real, ideal) * 1.08
        : Math.max(groupRealTotal, real) * 1.08;
      const realBar = scaleBase > 0 ? clampPercentage((real / scaleBase) * 100) : 0;
      const targetBar = hasIdeal ? clampPercentage((ideal / scaleBase) * 100) : null;
      // Detalhe da composição do "Real" do grupo (débito + cartão + aportes).
      const detail = groupDetail[entry.name] ?? null;

      return {
        name: entry.name,
        total: real,
        percentage: percentOf(real, groupRealTotal),
        composition: detail
          ? {
            debit: toNumber(detail.debit),
            card: toNumber(detail.card),
            invested: toNumber(detail.invested),
          }
          : null,
        ideal,
        hasIdeal,
        realBar,
        targetBar,
        difference,
        status:
          real === 0 && hasIdeal
            ? "empty"
            : difference === null
              ? null
              : difference > 0.005
                ? "above"
                : difference < -0.005
                  ? "below"
                  : "on-target",
      };
    });

    const accountsBalance = sumValues(accounts, (account) => account.balance);
    const accountsInvestments = sumValues(accounts, (account) => account.investments);
    const accountsTotal = sumValues(accounts, (account) => account.total);
    const cardsBalance = sumValues(cards, (card) => card.card_balance);
    const cardsMonthIncomes = sumValues(cards, (card) => card.month_incomes);
    const cardsMonthExpenses = sumValues(cards, (card) => card.month_expenses);
    const cardsMonthBalance = sumValues(cards, (card) => card.month_balance);
    const cardExpenseTotal = sumTotals(cardExpenses);
    const accountExpenseTotal = sumTotals(accountExpenses);
    const incomeTotal = sumTotals(incomeEntries);

    const bucketRows = buckets.map((bucket) => {
      const invested = toNumber(bucket.total_invested);
      const current = toNumber(bucket.total_current);

      return { ...bucket, invested, current, earnings: current - invested };
    });
    const bucketsInvested = sumValues(bucketRows, (bucket) => bucket.invested);
    const bucketsCurrent = sumValues(bucketRows, (bucket) => bucket.current);
    const bucketsEarnings = sumValues(bucketRows, (bucket) => bucket.earnings);

    const allocationRows = (allocation.classes ?? []).map((assetClass) => ({
      ...assetClass,
      totalValue: toNumber(assetClass.total_value),
      real: toNumber(assetClass.real_percentage),
      target: toNumber(assetClass.target_percentage),
      deviationValue: toNumber(assetClass.deviation),
    }));
    const allocationTotal = toNumber(allocation.total_patrimony);
    // Histórico em ordem cronológica: `past_reports` vem do mais recente para o
    // mais antigo, então invertemos antes de anexar o relatório atual.
    const chronological = [...pastReports].slice(0, PAST_MONTHS_LIMIT).reverse();
    const timeline = report ? [...chronological, report] : chronological;
    const chartLabels = timeline.map((item) => formatReportPeriod(item));

    const seriesFor = (key, label, color, field) => ({
      key,
      label,
      color,
      points: timeline.map((item, index) => ({
        label: chartLabels[index],
        value: item?.[field],
      })),
    });

    const wealthSeries = [
      seriesFor("total", "Patrimônio", "var(--accent)", "total"),
      seriesFor("savings", "Saldo em contas", "#22c55e", "savings"),
      seriesFor("investments", "Investimentos", "#f59e0b", "investments"),
    ];
    const flowSeries = [
      seriesFor("incomes", "Receitas", "#22c55e", "incomes"),
      seriesFor("expenses", "Despesas", "#ff3b3b", "expenses"),
      seriesFor("invested", "Investido", "#f59e0b", "invested"),
      seriesFor("card_expenses", "Cartões", "#3b82f6", "card_expenses"),
    ];

    const previousReport = pastReports[0] ?? null;

    // "Despesas" no dashboard = débito + cartão, com a mesma base do saldo do
    // mês (`user_report`). `expenses_summary` é usado no detalhe por grupo:
    // ele ignora lançamentos legados sem grupo (documentado no contrato).
    const expensesTotal = toNumber(report?.expenses) + toNumber(report?.card_expenses);
    const previousExpensesTotal = previousReport
      ? toNumber(previousReport.expenses) + toNumber(previousReport.card_expenses)
      : null;

    const variations =
      report && previousReport
        ? {
          total: variation(report.total, previousReport.total),
          investments: variation(report.investments, previousReport.investments),
          incomes: variation(report.incomes, previousReport.incomes),
          expenses_total: variation(expensesTotal, previousExpensesTotal),
          card_expenses: variation(report.card_expenses, previousReport.card_expenses),
          invested: variation(report.invested, previousReport.invested),
          balance: variation(report.balance, previousReport.balance),
        }
        : {};

    const historyRows = [
      ...(report
        ? [
          {
            key: "current",
            isCurrent: true,
            label: formatReportPeriod(report),
            report,
          },
        ]
        : []),
      ...pastReports.slice(0, PAST_MONTHS_LIMIT).map((item) => ({
        key: item.id ?? `${item.reference}-${item.date}`,
        isCurrent: false,
        label: formatReportPeriod(item),
        report: item,
      })),
    ];

    return {
      report,
      accounts,
      cards,
      cardExpenses,
      accountExpenses,
      incomeEntries,
      bucketRows,
      groupRows,
      groupRealTotal,
      groupIdealTotal,
      expensesTotal,
      expensesSummary,
      accountsBalance,
      accountsInvestments,
      accountsTotal,
      cardsBalance,
      cardsMonthIncomes,
      cardsMonthExpenses,
      cardsMonthBalance,
      cardExpenseTotal,
      accountExpenseTotal,
      incomeTotal,
      bucketsInvested,
      bucketsCurrent,
      bucketsEarnings,
      allocationRows,
      allocationTotal,
      wealthSeries,
      flowSeries,
      variations,
      previousReport,
      historyRows,
    };
  }, [summary]);

  if (loading && !summary) {
    return (
      <main className="page-container">
        <header className="page-header">
          <div className="header-content">
            <div className="header-title">
              <div className="header-icon">
                <Wallet size={26} />
              </div>
              <div>
                <h1>Home</h1>
                <p>Carregando resumo financeiro...</p>
              </div>
            </div>
          </div>
        </header>
        <div className="center-container">
          <Loader2 className="animate-spin" size={32} />
          <p>Carregando dados...</p>
        </div>
        <style>{pageStyles}</style>
      </main>
    );
  }

  if (!summary) {
    return (
      <main className="page-container">
        <header className="page-header">
          <div className="header-content">
            <div className="header-title">
              <div className="header-icon">
                <Wallet size={26} />
              </div>
              <div>
                <h1>Home</h1>
                <p>Resumo financeiro</p>
              </div>
            </div>
          </div>
        </header>
        <div className="center-container">
          <p>{error || "Não foi possível carregar o resumo financeiro."}</p>
          <button type="button" className="btn-secondary" onClick={() => loadData()}>
            <RefreshCw size={16} />
            <span>Tentar novamente</span>
          </button>
        </div>
        <style>{pageStyles}</style>
      </main>
    );
  }

  const {
    report,
    accounts,
    cards,
    cardExpenses,
    accountExpenses,
    incomeEntries,
    bucketRows,
    groupRows,
    groupRealTotal,
    groupIdealTotal,
    expensesTotal,
    expensesSummary,
    accountsBalance,
    accountsInvestments,
    accountsTotal,
    cardsBalance,
    cardsMonthIncomes,
    cardsMonthExpenses,
    cardsMonthBalance,
    cardExpenseTotal,
    accountExpenseTotal,
    incomeTotal,
    bucketsInvested,
    bucketsCurrent,
    bucketsEarnings,
    allocationRows,
    allocationTotal,
    wealthSeries,
    flowSeries,
    variations,
    previousReport,
    historyRows,
  } = view;

  const displayName = home?.user?.name || user?.name || user?.email || "";
  const periodLabel = home?.current_period?.label || formatReportPeriod(report);
  const previousLabel = previousReport ? formatReportPeriod(previousReport) : "";
  const comparisonLabel = previousLabel ? `vs. ${previousLabel}` : "vs. mês anterior";

  return (
    <main className="page-container">
      <style>{pageStyles}</style>
      <header className="page-header">
        <div className="header-content">
          <div className="header-title">
            <div className="header-icon">
              <Wallet size={26} />
            </div>
            <div>
              <h1>Home</h1>
              <p>Bem-vindo de volta{displayName ? `, ${displayName}` : ""}!</p>
            </div>
          </div>
          <div className="header-actions">
            {periodLabel ? <span className="period-badge">Período {periodLabel}</span> : null}
            <button
              type="button"
              className="btn-primary"
              onClick={handleDownload}
              disabled={downloading}
            >
              {downloading ? (
                <Loader2 className="animate-spin" size={16} />
              ) : (
                <Download size={16} />
              )}
              <span>{downloading ? "Baixando..." : "Baixar relatório"}</span>
            </button>
          </div>
        </div>
      </header>

      {error ? (
        <div className="error-message">
          <span>{error}</span>
          <button type="button" className="btn-secondary" onClick={() => loadData()}>
            <RefreshCw size={16} />
            <span>Tentar novamente</span>
          </button>
        </div>
      ) : null}

      {downloadError ? <div className="error-message">{downloadError}</div> : null}
      {downloadSuccess ? <div className="success-message">{downloadSuccess}</div> : null}

      <h2 className="section-heading">
        <Coins size={18} />
        <span>Visão geral</span>
      </h2>

      <section className="overview-grid">
        <article className="overview-card overview-card-total">
          <span className="summary-label">
            <Wallet size={16} />
            <span>Contas + cartões</span>
          </span>
          <span className="overview-value">
            {formatCurrency(accountsTotal + cardsBalance)}
          </span>
          <div className="overview-meta">
            <span className="row-meta">
              Contas {formatCurrency(accountsTotal)} + cartões {formatCurrency(cardsBalance)}
            </span>
            <span className="row-meta">Investido {formatCurrency(bucketsCurrent)}</span>
            {report ? (
              <span className="row-meta">
                Patrimônio do relatório {formatCurrency(report.total)}
                {periodLabel ? ` · Ref. ${periodLabel}` : ""}
              </span>
            ) : null}
          </div>
        </article>

        <article className="overview-card">
          <span className="summary-label">
            <Landmark size={16} />
            <span>Contas ({accounts.length})</span>
          </span>
          <span className="overview-value">{formatCurrency(accountsTotal)}</span>
          <div className="overview-meta">
            <span className="row-meta">Saldo {formatCurrency(accountsBalance)}</span>
            <span className="row-meta">
              Investimentos {formatCurrency(accountsInvestments)}
            </span>
          </div>
        </article>

        <article className="overview-card">
          <span className="summary-label">
            <CreditCard size={16} />
            <span>Cartões ({cards.length})</span>
          </span>
          <span className={`overview-value ${toneClass(cardsBalance)}`}>
            {formatCurrency(cardsBalance)}
          </span>
          <div className="overview-meta">
            <span className="row-meta">Entradas {formatCurrency(cardsMonthIncomes)}</span>
            <span className="row-meta">Saídas {formatCurrency(cardsMonthExpenses)}</span>
          </div>
        </article>

        <article className="overview-card">
          <span className="summary-label">
            <PiggyBank size={16} />
            <span>Carteiras ({bucketRows.length})</span>
          </span>
          <span className="overview-value">{formatCurrency(bucketsCurrent)}</span>
          <div className="overview-meta">
            <span className="row-meta">
              Investido {formatCurrency(bucketsInvested)} · Rendimento{" "}
              {formatCurrency(bucketsEarnings)}
            </span>
          </div>
        </article>
      </section>

      <h2 className="section-heading">
        <Wallet size={18} />
        <span>Mês atual{periodLabel ? ` · ${periodLabel}` : ""}</span>
      </h2>

      {report ? (
        <section className="summary-cards">
          <article className="summary-card">
            <span className="summary-label">
              <Wallet size={16} />
              <span>Total</span>
            </span>
            <span className="summary-value">{formatCurrency(report.total)}</span>
            <DeltaBadge value={variations.total} label={comparisonLabel} />
          </article>

          <article className="summary-card">
            <span className="summary-label">
              <TrendingUp size={16} />
              <span>Receitas</span>
            </span>
            <span className="summary-value positive">{formatCurrency(report.incomes)}</span>
            <DeltaBadge value={variations.incomes} label={comparisonLabel} />
          </article>

          <article className="summary-card">
            <span className="summary-label">
              <TrendingDown size={16} />
              <span>Despesas</span>
            </span>
            <span className="summary-value negative">{formatCurrency(expensesTotal)}</span>
            <DeltaBadge value={variations.expenses_total} invert label={comparisonLabel} />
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
            <DeltaBadge value={variations.balance} label={comparisonLabel} />
          </article>

          <article className="summary-card">
            <span className="summary-label">
              <Coins size={16} />
              <span>Investimentos</span>
            </span>
            <span className="summary-value">{formatCurrency(report.investments)}</span>
            <DeltaBadge value={variations.investments} label={comparisonLabel} />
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
            <DeltaBadge value={variations.card_expenses} invert label={comparisonLabel} />
            {previousReport ? (
              <span className="row-meta">
                Mês anterior {formatCurrency(previousReport.card_expenses)}
              </span>
            ) : null}
            <span className="row-meta">
              Fatura paga {formatCurrency(report.invoice_payments)}
            </span>
          </article>
        </section>
      ) : (
        <div className="empty-state">
          <div className="empty-icon">
            <BarChart3 size={48} />
          </div>
          <h2>Nenhum relatório disponível</h2>
          <p>Envie os arquivos do mês para gerar o resumo financeiro.</p>
        </div>
      )}

      <h2 className="section-heading">
        <PieChart size={18} />
        <span>Despesas por categoria</span>
      </h2>

      <div className="panels-grid">
        <section className="panel">
          <h2>
            <CreditCard size={20} />
            <span>Cartões</span>
          </h2>
          <p className="panel-subtitle">Total {formatCurrency(cardExpenseTotal)}</p>
          <DonutChart
            segments={cardExpenses.map((entry) => ({
              key: entry.name,
              label: entry.name,
              value: entry.total,
            }))}
            centerLabel="Cartões"
            centerValue={formatCurrency(cardExpenseTotal)}
            emptyMessage="Nenhuma despesa em cartões no período corrente."
          />
        </section>

        <section className="panel">
          <h2>
            <Landmark size={20} />
            <span>Contas e corretoras</span>
          </h2>
          <p className="panel-subtitle">Total {formatCurrency(accountExpenseTotal)}</p>
          <DonutChart
            segments={accountExpenses.map((entry) => ({
              key: entry.name,
              label: entry.name,
              value: entry.total,
            }))}
            centerLabel="Contas"
            centerValue={formatCurrency(accountExpenseTotal)}
            emptyMessage="Nenhuma despesa em contas no período corrente."
          />
        </section>

        <section className="panel">
          <h2>
            <TrendingUp size={20} />
            <span>Receitas</span>
          </h2>
          <p className="panel-subtitle">Total {formatCurrency(incomeTotal)}</p>
          <DonutChart
            segments={incomeEntries.map((entry) => ({
              key: entry.name,
              label: entry.name,
              value: entry.total,
            }))}
            centerLabel="Receitas"
            centerValue={formatCurrency(incomeTotal)}
            emptyMessage="Nenhuma receita no período corrente."
          />
        </section>
      </div>

      <section className="panel">
        <h2>
          <Target size={20} />
          <span>Por grupo · real × meta</span>
        </h2>
        <p className="panel-subtitle">
          {groupRealTotal === 0
            ? `Nenhuma despesa lançada no período · Meta ${formatCurrency(groupIdealTotal)}`
            : `Real ${formatCurrency(groupRealTotal)} · Meta ${formatCurrency(groupIdealTotal)}`}
          {groupRealTotal > 0 && groupIdealTotal > 0
            ? ` · ${formatPercentage(percentOf(groupRealTotal, groupIdealTotal))} da meta`
            : ""}
        </p>
        {groupRows.length > 0 ? (
          <p className="panel-subtitle">
            Real = débito + cartão + aportes
            {expensesSummary && groupRealTotal > 0
              ? ` (débito ${formatCurrency(expensesSummary.debit)} · cartão ${formatCurrency(expensesSummary.card)} · aportes ${formatCurrency(expensesSummary.invested)})`
              : ""}
            {" · barra = real, marcador = meta"}
          </p>
        ) : null}

        {groupRows.length === 0 ? (
          <p className="empty-text">Nenhuma despesa agrupada no período corrente.</p>
        ) : (
          <ul className="share-list">
            {groupRows.map((row) => (
              <li key={row.name} className="share-row">
                <div className="share-head">
                  <span className="share-name">{row.name}</span>
                  <span className="share-value">
                    {formatCurrency(row.total)} · {formatPercentage(row.percentage)}
                  </span>
                </div>

                <div className="progress-track">
                  <div className="progress-bar" style={{ width: `${row.realBar}%` }} />
                  {row.targetBar !== null ? (
                    <span
                      className="progress-target"
                      style={{ left: `${row.targetBar}%` }}
                      title={`Meta: ${formatCurrency(row.ideal)}`}
                    />
                  ) : null}
                </div>

                <span
                  className={`row-meta ${row.status === "above"
                    ? "negative"
                    : row.status === "below"
                      ? "positive"
                      : ""
                    }`}
                >
                  {row.status === "above"
                    ? `Acima da meta em ${formatCurrency(row.difference)}`
                    : row.status === "below"
                      ? `Abaixo da meta em ${formatCurrency(Math.abs(row.difference))}`
                      : row.status === "on-target"
                        ? "Na meta"
                        : row.status === "empty"
                          ? "Sem despesas no período"
                          : "Sem meta definida"}
                  {row.hasIdeal ? ` · meta ${formatCurrency(row.ideal)}` : ""}
                </span>

                {row.composition &&
                  (row.composition.debit > 0 ||
                    row.composition.card > 0 ||
                    row.composition.invested > 0) ? (
                  <span className="row-meta">
                    {[
                      row.composition.debit > 0
                        ? `Débito ${formatCurrency(row.composition.debit)}`
                        : null,
                      row.composition.card > 0
                        ? `Cartão ${formatCurrency(row.composition.card)}`
                        : null,
                      row.composition.invested > 0
                        ? `Aportes ${formatCurrency(row.composition.invested)}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <h2 className="section-heading">
        <Landmark size={18} />
        <span>Contas e cartões</span>
      </h2>

      <div className="panels-grid">
        <section className="panel">
          <h2>
            <Landmark size={20} />
            <span>Contas</span>
          </h2>
          <p className="panel-subtitle">Saldo, investimentos e total por conta.</p>

          {accounts.length === 0 ? (
            <p className="empty-text">Nenhuma conta cadastrada.</p>
          ) : (
            <div className="home-table-wrapper">
              <table className="home-table">
                <thead>
                  <tr>
                    <th>Conta</th>
                    <th>Saldo</th>
                    <th>Investimentos</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((account, index) => {
                    const isClickable = Boolean(account.id);
                    const openAccount = () => {
                      if (isClickable) navigate(`/accounts/${account.id}`);
                    };

                    return (
                      <tr
                        key={account.id ?? `${account.name}-${index}`}
                        className={isClickable ? "clickable-row" : ""}
                        onClick={openAccount}
                        onKeyDown={(e) => {
                          if (!isClickable) return;
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openAccount();
                          }
                        }}
                        tabIndex={isClickable ? 0 : undefined}
                        role={isClickable ? "link" : undefined}
                        title={isClickable ? "Ver detalhes da conta" : undefined}
                      >
                        <td className="cell-name">{account.name}</td>
                        <td>{formatCurrency(account.balance)}</td>
                        <td>{formatCurrency(account.investments)}</td>
                        <td>{formatCurrency(account.total)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Total</td>
                    <td>{formatCurrency(accountsBalance)}</td>
                    <td>{formatCurrency(accountsInvestments)}</td>
                    <td>{formatCurrency(accountsTotal)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        <section className="panel">
          <h2>
            <CreditCard size={20} />
            <span>Cartões</span>
          </h2>
          <p className="panel-subtitle">Entradas, saídas e saldo por cartão.</p>

          {cards.length === 0 ? (
            <p className="empty-text">Nenhum cartão cadastrado.</p>
          ) : (
            <div className="home-table-wrapper">
              <table className="home-table">
                <thead>
                  <tr>
                    <th>Cartão</th>
                    <th>Entradas</th>
                    <th>Saídas</th>
                    <th>Saldo do mês</th>
                    <th>Saldo do cartão</th>
                  </tr>
                </thead>
                <tbody>
                  {cards.map((card, index) => {
                    const isClickable = Boolean(card.id);
                    const openCard = () => {
                      if (isClickable) navigate(`/cards/${card.id}`);
                    };

                    return (
                      <tr
                        key={card.id ?? `${card.name}-${index}`}
                        className={isClickable ? "clickable-row" : ""}
                        onClick={openCard}
                        onKeyDown={(e) => {
                          if (!isClickable) return;
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openCard();
                          }
                        }}
                        tabIndex={isClickable ? 0 : undefined}
                        role={isClickable ? "link" : undefined}
                        title={isClickable ? "Ver detalhes do cartão" : undefined}
                      >
                        <td className="cell-name">{card.name}</td>
                        <td>{formatCurrency(card.month_incomes)}</td>
                        <td>{formatCurrency(card.month_expenses)}</td>
                        <td className={toneClass(card.month_balance)}>
                          {formatCurrency(card.month_balance)}
                        </td>
                        <td>{formatCurrency(card.card_balance)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Total</td>
                    <td>{formatCurrency(cardsMonthIncomes)}</td>
                    <td>{formatCurrency(cardsMonthExpenses)}</td>
                    <td>{formatCurrency(cardsMonthBalance)}</td>
                    <td>{formatCurrency(cardsBalance)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      </div>

      <h2 className="section-heading">
        <PiggyBank size={18} />
        <span>Investimentos</span>
      </h2>

      <div className="panels-grid">
        <section className="panel">
          <h2>
            <PiggyBank size={20} />
            <span>Por carteira</span>
          </h2>
          <p className="panel-subtitle">
            {bucketRows.length} carteira(s) · rendimento{" "}
            {formatCurrency(bucketsEarnings)}
          </p>

          {bucketRows.length === 0 ? (
            <p className="empty-text">Nenhuma carteira de investimento cadastrada.</p>
          ) : (
            <div className="home-table-wrapper">
              <table className="home-table">
                <thead>
                  <tr>
                    <th>Carteira</th>
                    <th>Investido</th>
                    <th>Saldo atual</th>
                    <th>Rendimento</th>
                    <th>Ativos</th>
                  </tr>
                </thead>
                <tbody>
                  {bucketRows.map((bucket, index) => (
                    <tr key={bucket.id ?? `${bucket.name}-${index}`}>
                      <td className="cell-name">{bucket.name}</td>
                      <td>{formatCurrency(bucket.invested)}</td>
                      <td>{formatCurrency(bucket.current)}</td>
                      <td className={toneClass(bucket.earnings)}>
                        {formatCurrency(bucket.earnings)}
                      </td>
                      <td>{toNumber(bucket.count)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Total</td>
                    <td>{formatCurrency(bucketsInvested)}</td>
                    <td>{formatCurrency(bucketsCurrent)}</td>
                    <td className={toneClass(bucketsEarnings)}>
                      {formatCurrency(bucketsEarnings)}
                    </td>
                    <td>{sumValues(bucketRows, (bucket) => bucket.count)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        <section className="panel">
          <h2>
            <PieChart size={20} />
            <span>Alocação da carteira</span>
          </h2>
          <p className="panel-subtitle">Patrimônio {formatCurrency(allocationTotal)}</p>

          {allocationRows.length === 0 ? (
            <p className="empty-text">Nenhuma classe de investimento cadastrada.</p>
          ) : (
            <>
              <DonutChart
                segments={allocationRows.map((assetClass) => ({
                  key: assetClass.kind,
                  label: assetClass.kind_human,
                  value: assetClass.totalValue,
                }))}
                centerLabel="Patrimônio"
                centerValue={formatCurrency(allocationTotal)}
                emptyMessage="Sem patrimônio alocado para exibir."
              />

              <ul className="legend-list">
                {allocationRows.map((assetClass) => (
                  <li key={assetClass.kind}>
                    <span className="legend-name">{assetClass.kind_human}</span>
                    <span className="legend-metrics">
                      <span>meta {formatPercentage(assetClass.target)}</span>
                      <span>real {formatPercentage(assetClass.real)}</span>
                      <span
                        className={`legend-dev ${toneClass(assetClass.deviationValue)}`}
                        title="Desvio em relação à meta"
                      >
                        {formatSignedPercentage(assetClass.deviationValue)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <h2 className="section-heading">
        <History size={18} />
        <span>Histórico</span>
      </h2>

      <section className="panel">
        <h2>
          <Table2 size={20} />
          <span>Meses anteriores</span>
        </h2>
        <p className="panel-subtitle">
          {historyRows.length} relatório(s) · o mês atual aparece destacado
        </p>

        {historyRows.length === 0 ? (
          <p className="empty-text">Nenhum relatório consolidado ainda.</p>
        ) : (
          <div className="home-table-wrapper">
            <table className="home-table home-table--compact">
              <thead>
                <tr>
                  <th>Referência</th>
                  <th>Receitas</th>
                  <th>Despesas</th>
                  <th>Desp. cartão</th>
                  <th>Pag. fatura</th>
                  <th>Investido</th>
                  <th>Rendimento</th>
                  <th>Resgatado</th>
                  <th>Saldo</th>
                </tr>
              </thead>
              <tbody>
                {historyRows.map((row) => (
                  <tr key={row.key} className={row.isCurrent ? "is-current" : ""}>
                    <td>
                      <span className="history-ref">{row.label || "—"}</span>
                      {row.isCurrent ? <span className="pill">Atual</span> : null}
                    </td>
                    <td className="positive">{formatCurrency(row.report.incomes)}</td>
                    <td className="negative">{formatCurrency(row.report.expenses)}</td>
                    <td>{formatCurrency(row.report.card_expenses)}</td>
                    <td>{formatCurrency(row.report.invoice_payments)}</td>
                    <td>{formatCurrency(row.report.invested)}</td>
                    <td className={toneClass(row.report.earnings)}>
                      {formatCurrency(row.report.earnings)}
                    </td>
                    <td>{formatCurrency(row.report.redeemed)}</td>
                    <td className={toneClass(row.report.balance)}>
                      {formatCurrency(row.report.balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="panels-grid chart-grid">
        <section className="panel">
          <h2>
            <TrendingUp size={20} />
            <span>Crescimento do patrimônio</span>
          </h2>
          <p className="panel-subtitle">
            Total, saldo em contas e investimentos por referência
          </p>
          <LineChart
            series={wealthSeries}
            height={240}
            emptyMessage="Sem relatórios para montar o gráfico."
          />
        </section>

        <section className="panel">
          <h2>
            <BarChart3 size={20} />
            <span>Fluxo do mês</span>
          </h2>
          <p className="panel-subtitle">
            Receitas, despesas, investimentos e cartões por referência
          </p>
          <LineChart
            series={flowSeries}
            height={240}
            emptyMessage="Sem relatórios para montar o gráfico."
          />
        </section>
      </div>
    </main>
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

  .header-content {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 16px;
    text-align: left;
  }

  .header-title {
    display: flex;
    align-items: center;
    gap: 16px;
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

  .header-actions {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  .period-badge {
    font-size: 13px;
    color: var(--text);
    text-transform: uppercase;
    letter-spacing: 0.5px;
    background-color: var(--social-bg);
    padding: 6px 12px;
    border-radius: 999px;
    border: 1px solid var(--border);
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
    padding: 8px 14px;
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

  .overview-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 16px;
  }

  .overview-card {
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

  .overview-card-total {
    border-color: var(--accent-border);
    background-color: var(--accent-bg);
  }

  .overview-meta {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: auto;
  }

  .overview-value {
    font-size: 26px;
    font-weight: 600;
    font-family: var(--mono);
    color: var(--text-h);
  }

  .overview-card-total .overview-value {
    font-size: 30px;
  }

  .overview-value.negative {
    color: #ef4444;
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

  .kpi-delta {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    font-family: var(--mono);
    color: var(--text);
  }

  .kpi-delta.positive {
    color: #22c55e;
  }

  .kpi-delta.negative {
    color: #ef4444;
  }

  .kpi-delta.neutral {
    color: var(--text);
  }

  .kpi-delta-label {
    font-family: var(--sans);
    font-size: 11px;
    color: var(--text);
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

  .row-meta {
    font-size: 13px;
    color: var(--text);
  }

  .share-list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .share-row {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .share-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    font-size: 14px;
    color: var(--text-h);
  }

  .share-name {
    font-weight: 600;
  }

  .share-value {
    font-family: var(--mono);
    font-size: 13px;
    color: var(--text);
  }

  .progress-track {
    position: relative;
    height: 8px;
    width: 100%;
    border-radius: 999px;
    background-color: var(--social-bg);
    border: 1px solid var(--border);
    overflow: visible;
  }

  .progress-bar {
    height: 100%;
    border-radius: 999px;
    background-color: var(--accent);
    transition: width 0.3s ease-out;
  }

  .progress-target {
    position: absolute;
    top: -3px;
    bottom: -3px;
    width: 2px;
    border-radius: 999px;
    background-color: #f59e0b;
    box-shadow: 0 0 0 1px var(--bg);
    transform: translateX(-1px);
    pointer-events: none;
  }

  .row-meta.positive,
  .legend-list .positive {
    color: #22c55e;
  }

  .row-meta.negative,
  .legend-list .negative {
    color: #ef4444;
  }
  .home-table-wrapper {
    width: 100%;
    overflow-x: auto;
    border: 1px solid var(--border);
    border-radius: 10px;
  }

  .home-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }

  .home-table--compact {
    font-size: 13px;
  }

  .home-table--compact th,
  .home-table--compact td {
    padding: 10px 12px;
  }

  .home-table th,
  .home-table td {
    padding: 12px 16px;
    text-align: right;
    white-space: nowrap;
    border-bottom: 1px solid var(--border);
  }

  .home-table th:first-child,
  .home-table td:first-child {
    text-align: left;
  }

  .home-table thead th {
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: var(--text);
    background-color: var(--social-bg);
  }

  .home-table tbody td {
    color: var(--text-h);
    font-family: var(--mono);
  }

  .home-table td.cell-name {
    font-family: var(--sans);
    font-weight: 600;
  }

  .home-table td.positive {
    color: #22c55e;
  }

  .home-table td.negative {
    color: #ef4444;
  }

  .home-table tbody tr.is-current td {
    background-color: var(--accent-bg);
  }

  .home-table tbody tr:last-child td {
    border-bottom: none;
  }

  .home-table tbody tr:hover td {
    background-color: var(--social-bg);
  }

  .home-table tbody tr.clickable-row {
    cursor: pointer;
  }

  .home-table tbody tr.clickable-row:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }

  .home-table tbody tr.is-current:hover td {
    background-color: var(--accent-bg);
  }

  .home-table tfoot td {
    background-color: var(--social-bg);
    border-top: 1px solid var(--border);
    border-bottom: none;
    font-family: var(--mono);
    font-weight: 600;
    color: var(--text-h);
  }

  .home-table tfoot td.positive {
    color: #22c55e;
  }

  .home-table tfoot td.negative {
    color: #ef4444;
  }

  .history-ref {
    font-weight: 600;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    margin-left: 8px;
    padding: 2px 8px;
    border-radius: 999px;
    background-color: var(--accent-bg);
    color: var(--accent);
    font-family: var(--sans);
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .legend-list {
    list-style: none;
    padding: 0;
    margin: 16px 0 0 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
    text-align: left;
  }

  .legend-list li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .legend-name {
    font-weight: 600;
    color: var(--text-h);
    font-size: 14px;
  }

  .legend-metrics {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: center;
    gap: 8px;
    min-width: 230px;
    font-family: var(--mono);
    font-size: 12px;
    color: var(--text);
    text-align: right;
  }

  .legend-dev {
    justify-self: end;
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background-color: var(--social-bg);
    white-space: nowrap;
  }

  .legend-dev.positive {
    color: #22c55e;
    border-color: rgba(34, 197, 94, 0.35);
    background-color: rgba(34, 197, 94, 0.12);
  }

  .legend-dev.negative {
    color: #ef4444;
    border-color: rgba(239, 68, 68, 0.35);
    background-color: rgba(239, 68, 68, 0.12);
  }

  .chart-grid {
    margin-top: 20px;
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
    height: 60vh;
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

    .overview-value,
    .overview-card-total .overview-value {
      font-size: 22px;
    }

    .summary-value {
      font-size: 22px;
    }

    .summary-cards {
      grid-template-columns: 1fr;
    }

    .legend-metrics {
      min-width: 0;
      width: 100%;
    }

    .panel {
      padding: 18px;
    }
  }
`;
