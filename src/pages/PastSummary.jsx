import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Loader2,
  Download,
  TrendingUp,
  TrendingDown,
  Minus,
  CalendarDays,
  PieChart,
  CheckCircle2,
  RefreshCw,
  Wallet,
  Coins,
  CreditCard,
} from "lucide-react";
import {
  MONTH_OPTIONS,
  downloadMonthReport,
  getPastSummary,
  monthLabel,
} from "../services/home";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";
import DonutChart from "../components/DonutChart";

const NOW = new Date();
const CURRENT_MONTH = NOW.getMonth() + 1;
const CURRENT_YEAR = NOW.getFullYear();

// Mantém o relatório do mês anterior acessível sem exigir digitação de ano.
const YEAR_OPTIONS = Array.from({ length: 11 }, (_, index) => CURRENT_YEAR - index);

function formatCurrency(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(value) || 0);
}

function formatPercentage(value) {
  return `${(Number(value) || 0).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

function formatSignedPercentage(value) {
  const parsed = Number(value) || 0;
  const sign = parsed > 0 ? "+" : "";
  return `${sign}${formatPercentage(parsed)}`;
}

function sumTotals(list) {
  return (list ?? []).reduce((total, item) => total + (Number(item.total) || 0), 0);
}

/**
 * Tom de cor de um valor monetário. Zero não é positivo: fica neutro para não
 * sugerir ganho onde não houve movimento (mesmo critério adotado na Home).
 */
function toneClass(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed === 0) return "";
  return parsed > 0 ? "positive" : "negative";
}

/**
 * Card de variação no padrão da Home (`kpi-delta`): o ícone segue o sinal bruto
 * e o tom de cor respeita `invert` — em despesas, subir é negativo.
 */
function VariationItem({ label, value, invert = false }) {
  const parsed = value === null || value === undefined ? null : Number(value);
  const hasValue = parsed !== null && Number.isFinite(parsed);
  const tone =
    !hasValue || parsed === 0 ? "neutral" : (parsed > 0) !== invert ? "positive" : "negative";
  const Icon = !hasValue || parsed === 0 ? Minus : parsed > 0 ? TrendingUp : TrendingDown;

  return (
    <article className="variation-card">
      <span className="summary-label">
        <Icon size={16} />
        <span>{label}</span>
      </span>
      <span className={`variation-value ${tone}`}>
        {hasValue ? (
          formatSignedPercentage(parsed)
        ) : (
          <span>Sem base de comparação</span>
        )}
      </span>
      <span className="row-meta">
        {hasValue ? "vs. mês anterior" : "Nenhum período anterior para comparar"}
      </span>
    </article>
  );
}

export default function PastSummary() {
  const [month, setMonth] = useState(CURRENT_MONTH);
  const [year, setYear] = useState(CURRENT_YEAR);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(null);
  const [downloadSuccess, setDownloadSuccess] = useState(null);

  const handleApiError = useApiErrorHandler(setError);

  const loadSummary = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const summary = await getPastSummary({ month, year });
      setData(summary);
    } catch (err) {
      // Em erro (ex.: 422 "Período inválido") limpamos o conteúdo anterior para
      // não exibir dados de outro período junto com a mensagem de erro.
      setData(null);
      handleApiError(err, "Erro ao carregar o resumo do período. Tente novamente.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [month, year, handleApiError]);

  useEffect(() => {
    // Mesmo padrão adotado nas demais telas: busca em função async no efeito
    async function fetchData() {
      await loadSummary();
    }

    fetchData();
  }, [loadSummary]);

  const periodText = `${monthLabel(month)} de ${year}`;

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
  // "Despesas" aqui = débito + cartão, mesma composição do bloco por grupo
  // (que agora também soma aportes). `expenses_variation` continua só de débito.
  const expensesTotal = report
    ? (Number(report.expenses) || 0) + (Number(report.card_expenses) || 0)
    : 0;
  const categoryData = data?.category_data ?? [];
  const groupData = data?.group_data ?? [];
  const hasContent = Boolean(report);
  const categoryTotal = sumTotals(categoryData);
  const groupTotal = sumTotals(groupData);

  return (
    <div className="page-container">
      <header className="page-header">
        <div className="header-title">
          <div className="header-icon">
            <BarChart3 size={26} />
          </div>
          <div>
            <h1>Resumo Mensal</h1>
            <p>Consolidado detalhado de um mês já fechado.</p>
          </div>
        </div>
      </header>

      <section className="filters-panel">
        <label className="field" htmlFor="past-summary-month">
          <span>
            <CalendarDays size={16} />
            <span>Mês</span>
          </span>
          <select
            id="past-summary-month"
            value={month}
            onChange={(event) => setMonth(Number(event.target.value))}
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
            <span>Ano</span>
          </span>
          <select
            id="past-summary-year"
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
            disabled={loading}
          >
            {YEAR_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <div className="filters-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => loadSummary()}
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

      {loading && !data ? (
        <div className="center-container">
          <Loader2 className="animate-spin" size={48} />
          <p>Carregando o resumo de {periodText}...</p>
        </div>
      ) : null}

      {!loading && !hasContent && !error ? (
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
            <span>Mês fechado · {periodText}</span>
          </h2>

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
                {data.card_expenses_variation === null ||
                  data.card_expenses_variation === undefined
                  ? "Sem base de comparação"
                  : `Variação vs. mês anterior ${formatSignedPercentage(
                    data.card_expenses_variation
                  )}`}
              </span>
              <span className="row-meta">
                Fatura paga {formatCurrency(report.invoice_payments)}
              </span>
            </article>
          </section>

          <h2 className="section-heading">
            <TrendingUp size={18} />
            <span>Variação vs. mês anterior</span>
          </h2>

          <section className="variations">
            <VariationItem label="Receitas" value={data.incomes_variation} />
            <VariationItem label="Despesas (débito)" value={data.expenses_variation} invert />
            <VariationItem
              label="Despesas em cartões"
              value={data.card_expenses_variation}
              invert
            />
            <VariationItem label="Investimentos" value={data.invested_variation} />
          </section>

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
