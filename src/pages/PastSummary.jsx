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
} from "lucide-react";
import {
  MONTH_OPTIONS,
  downloadMonthReport,
  getPastSummary,
  monthLabel,
} from "../services/home";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";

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

// Mantém as barras dentro do track quando a API devolve percentuais fora de 0–100.
function clampPercentage(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(100, Math.max(0, parsed));
}

function percentOf(value, total) {
  const parsedValue = Number(value);
  const parsedTotal = Number(total);

  if (!Number.isFinite(parsedValue) || !Number.isFinite(parsedTotal) || parsedTotal === 0) {
    return 0;
  }

  return (parsedValue / parsedTotal) * 100;
}

function sumTotals(list) {
  return (list ?? []).reduce((total, item) => total + (Number(item.total) || 0), 0);
}

/** Usa o percentual da API; quando ele vem `null`, calcula sobre o total da lista. */
function sharePercentage(entry, total) {
  if (entry.percentage !== null && entry.percentage !== undefined) {
    return Number(entry.percentage) || 0;
  }

  return percentOf(entry.total, total);
}

function VariationItem({ label, value }) {
  const parsed = value === null || value === undefined ? null : Number(value);
  const hasValue = parsed !== null && Number.isFinite(parsed);
  const isPositive = hasValue && parsed > 0;
  const isNegative = hasValue && parsed < 0;

  const tone = isPositive ? "positive" : isNegative ? "negative" : "neutral";

  return (
    <article className="variation-card">
      <span className="variation-label">{label}</span>
      <span className={`variation-value ${tone}`}>
        {hasValue ? (
          <>
            {isPositive ? (
              <TrendingUp size={16} />
            ) : isNegative ? (
              <TrendingDown size={16} />
            ) : (
              <Minus size={16} />
            )}
            <span>{formatSignedPercentage(parsed)}</span>
          </>
        ) : (
          <>
            <Minus size={16} />
            <span>Sem base de comparação</span>
          </>
        )}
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

      {error && <div className="error-message">{error}</div>}
      {downloadError && <div className="error-message">{downloadError}</div>}

      {downloadSuccess && (
        <div className="success-message">
          <CheckCircle2 size={18} />
          <span>{downloadSuccess}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="center-container">
          <Loader2 className="animate-spin" size={48} />
          <p>Carregando o resumo de {periodText}...</p>
        </div>
      ) : null}

      {!loading && !hasContent && !error ? (
        <div className="empty-state">
          <BarChart3 size={48} opacity={0.2} />
          <p>Nenhum relatório consolidado para {periodText}.</p>
          <p className="empty-text">
            Selecione outro mês/ano ou consolide o relatório do período em uma conta.
          </p>
        </div>
      ) : null}

      {hasContent ? (
        <>
          <section className="summary-cards">
            <article className="summary-card">
              <span className="summary-label">Total</span>
              <span className="summary-value">{formatCurrency(report.total)}</span>
              <span className="row-meta">Poupança {formatCurrency(report.savings)}</span>
            </article>

            <article className="summary-card">
              <span className="summary-label">Receitas</span>
              <span className="summary-value positive">{formatCurrency(report.incomes)}</span>
              <span className="row-meta">
                Investimentos {formatCurrency(report.investments)}
              </span>
            </article>

            <article className="summary-card">
              <span className="summary-label">Despesas</span>
              <span className="summary-value negative">{formatCurrency(report.expenses)}</span>
              <span className="row-meta">
                Cartões {formatCurrency(report.card_expenses)}
              </span>
            </article>

            <article className="summary-card">
              <span className="summary-label">Saldo do mês</span>
              <span
                className={`summary-value ${Number(report.balance) < 0 ? "negative" : "positive"}`}
              >
                {formatCurrency(report.balance)}
              </span>
              <span className="row-meta">Investido {formatCurrency(report.invested)}</span>
            </article>

            <article className="summary-card">
              <span className="summary-label">Rendimentos</span>
              <span className="summary-value">{formatCurrency(report.earnings)}</span>
              <span className="row-meta">Resgatado {formatCurrency(report.redeemed)}</span>
            </article>

            <article className="summary-card">
              <span className="summary-label">Pagamento de fatura</span>
              <span className="summary-value">
                {formatCurrency(report.invoice_payments)}
              </span>
              <span className="row-meta">Período {periodText}</span>
            </article>
          </section>

          <section className="variations">
            <VariationItem label="Variação de despesas" value={data.expenses_variation} />
            <VariationItem
              label="Variação de despesas em cartões"
              value={data.card_expenses_variation}
            />
            <VariationItem label="Variação de receitas" value={data.incomes_variation} />
            <VariationItem label="Variação de investimentos" value={data.invested_variation} />
          </section>
        </>
      ) : null}

      {hasContent ? (
        <div className="panels-grid">
          <section className="panel">
            <h2>
              <PieChart size={20} />
              <span>Despesas por categoria</span>
            </h2>
            <p className="panel-subtitle">Total: {formatCurrency(categoryTotal)}</p>

            {categoryData.length === 0 ? (
              <p className="empty-text">Nenhuma despesa por categoria no período.</p>
            ) : (
              <ul className="share-list">
                {categoryData.map((entry) => {
                  const percentage = sharePercentage(entry, categoryTotal);

                  return (
                    <li key={entry.name} className="share-row">
                      <div className="share-head">
                        <span>{entry.name}</span>
                        <span className="share-value">
                          {formatCurrency(entry.total)} · {formatPercentage(percentage)}
                        </span>
                      </div>
                      <div className="progress-track">
                        <div
                          className="progress-bar"
                          style={{ width: `${clampPercentage(percentage)}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="panel">
            <h2>
              <BarChart3 size={20} />
              <span>Despesas por grupo</span>
            </h2>
            <p className="panel-subtitle">Total: {formatCurrency(groupTotal)}</p>

            {groupData.length === 0 ? (
              <p className="empty-text">Nenhuma despesa por grupo no período.</p>
            ) : (
              <ul className="share-list">
                {groupData.map((entry) => {
                  const percentage = sharePercentage(entry, groupTotal);

                  return (
                    <li key={entry.name} className="share-row">
                      <div className="share-head">
                        <span>{entry.name}</span>
                        <span className="share-value">
                          {formatCurrency(entry.total)} · {formatPercentage(percentage)}
                        </span>
                      </div>
                      <div className="progress-track">
                        <div
                          className="progress-bar"
                          style={{ width: `${clampPercentage(percentage)}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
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

  .summary-cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 16px;
    margin-bottom: 20px;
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
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 16px;
    margin-bottom: 20px;
  }

  .variation-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 16px 18px;
    background-color: var(--code-bg);
    border: 1px solid var(--border);
    border-radius: 12px;
    text-align: left;
  }

  .variation-label {
    font-size: 13px;
    color: var(--text);
  }

  .variation-value {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-family: var(--mono);
    font-size: 18px;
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

  .panel h2 {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 18px;
    margin: 0 0 12px 0;
  }

  .panel h2 svg {
    color: var(--accent);
  }

  .panel-subtitle {
    font-size: 13px;
    color: var(--text);
    margin: 0 0 16px 0;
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
    overflow: hidden;
  }

  .progress-bar {
    height: 100%;
    border-radius: 999px;
    background-color: var(--accent);
    transition: width 0.3s ease-out;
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

  .empty-text {
    font-size: 14px;
    color: var(--text);
    margin: 0;
  }

  .error-message {
    background-color: rgba(255, 59, 59, 0.1);
    color: #ff3b3b;
    padding: 16px;
    border-radius: 8px;
    margin-bottom: 24px;
    text-align: left;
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
`;
