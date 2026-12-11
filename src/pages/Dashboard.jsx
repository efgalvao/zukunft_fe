import { useCallback, useEffect, useState } from "react";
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
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { getHome, getSummary, downloadMonthReport } from "../services/home";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";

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

function formatReference(reference) {
  const value = reference ? String(reference) : "";
  if (value.length !== 4) return value;
  return `${value.slice(0, 2)}/${value.slice(2)}`;
}


export default function Dashboard() {
  const { user } = useAuth();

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
        // continua útil com o resumo.
        const [homeData, summaryData] = await Promise.all([
          getHome().catch(() => null),
          getSummary(),
        ]);

        setHome(homeData);
        setSummary(summaryData);
      } catch (err) {
        handleApiError(
          err,
          "Erro ao carregar o resumo financeiro. Tente novamente mais tarde."
        );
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
    setDownloading(true);
    setDownloadError(null);
    setDownloadSuccess(null);

    try {
      const filename = await downloadMonthReport();
      setDownloadSuccess(`Relatório gerado: ${filename}`);
    } catch (err) {
      const parsed = parseApiError(err, "Erro ao baixar o relatório do mês. Tente novamente.");

      if (parsed.unauthorized) {
        handleApiError(err, "Erro ao baixar o relatório do mês. Tente novamente.");
      } else {
        setDownloadError(parsed.message);
      }

      console.error(err);
    } finally {
      setDownloading(false);
    }
  };

  if (loading && !summary) {
    return (
      <div className="page-container">
        <div className="center-container">
          <Loader2 className="animate-spin" size={48} />
          <p>Carregando seu resumo financeiro...</p>
        </div>
        <style>{pageStyles}</style>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="page-container">
        <div className="error-message">
          {error || "Não foi possível carregar o resumo financeiro."}
        </div>
        <button type="button" className="btn-secondary" onClick={() => loadData()}>
          <RefreshCw size={18} />
          <span>Tentar novamente</span>
        </button>
        <style>{pageStyles}</style>
      </div>
    );
  }

  const report = summary.user_report;
  const periodLabel = home?.current_period?.label || report?.reference || "";
  const displayName = home?.user?.name || user?.name || user?.email || "";

  const cardExpenses = summary.expense_by_category.card_expenses;
  const accountExpenses = summary.expense_by_category.account_expenses;
  const totalCategoryExpenses = sumTotals([...cardExpenses, ...accountExpenses]);

  const groupEntries = summary.expenses_by_group.filter((entry) => entry.name !== "Total");
  const groupTotalEntry = summary.expenses_by_group.find((entry) => entry.name === "Total");
  const groupTotal = groupTotalEntry?.total ?? sumTotals(groupEntries);
  const idealByGroup = new Map(
    summary.ideal_expenses_data.map((entry) => [entry.name, entry.total])
  );

  const allocation = summary.investments_allocation_percentual;

  return (
    <div className="page-container">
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
            {periodLabel && (
              <span className="period-badge">Período {formatReference(periodLabel)}</span>
            )}
            <button
              type="button"
              className="btn-primary"
              onClick={handleDownload}
              disabled={downloading}
            >
              {downloading ? (
                <Loader2 className="animate-spin" size={18} />
              ) : (
                <Download size={18} />
              )}
              <span>{downloading ? "Gerando PDF..." : "Baixar Relatório PDF do Mês"}</span>
            </button>
          </div>
        </div>
      </header>

      {error && <div className="error-message">{error}</div>}
      {downloadError && <div className="error-message">{downloadError}</div>}

      {downloadSuccess && (
        <div className="success-message">
          <CheckCircle2 size={18} />
          <span>{downloadSuccess}</span>
        </div>
      )}

      {report ? (
        <section className="summary-cards">
          <article className="summary-card">
            <span className="summary-label">
              <Wallet size={16} />
              <span>Total</span>
            </span>
            <span className="summary-value">{formatCurrency(report.total)}</span>
            <span className="row-meta">Poupança {formatCurrency(report.savings)}</span>
          </article>

          <article className="summary-card">
            <span className="summary-label">
              <TrendingUp size={16} />
              <span>Receitas</span>
            </span>
            <span className="summary-value positive">{formatCurrency(report.incomes)}</span>
            <span className="row-meta">
              Investimentos {formatCurrency(report.investments)}
            </span>
          </article>

          <article className="summary-card">
            <span className="summary-label">
              <TrendingDown size={16} />
              <span>Despesas</span>
            </span>
            <span className="summary-value negative">{formatCurrency(report.expenses)}</span>
            <span className="row-meta">Cartões {formatCurrency(report.card_expenses)}</span>
          </article>

          <article className="summary-card">
            <span className="summary-label">
              <BarChart3 size={16} />
              <span>Saldo do mês</span>
            </span>
            <span
              className={`summary-value ${Number(report.balance) < 0 ? "negative" : "positive"}`}
            >
              {formatCurrency(report.balance)}
            </span>
            <span className="row-meta">Investido {formatCurrency(report.invested)}</span>
          </article>

          <article className="summary-card">
            <span className="summary-label">
              <PieChart size={16} />
              <span>Rendimentos</span>
            </span>
            <span className="summary-value">{formatCurrency(report.earnings)}</span>
            <span className="row-meta">Resgatado {formatCurrency(report.redeemed)}</span>
          </article>

          <article className="summary-card">
            <span className="summary-label">
              <CreditCard size={16} />
              <span>Pagamento de fatura</span>
            </span>
            <span className="summary-value">{formatCurrency(report.invoice_payments)}</span>
            <span className="row-meta">
              Referência {formatReference(report.reference) || "—"}
            </span>
          </article>
        </section>
      ) : (
        <div className="empty-state">
          <BarChart3 size={48} opacity={0.2} />
          <p>Nenhum relatório consolidado para o período corrente ainda.</p>
          <p className="empty-text">
            Consolide um relatório em uma conta ou importe um arquivo para começar.
          </p>
        </div>
      )}

      <div className="panels-grid">
        <section className="panel">
          <h2>
            <Landmark size={20} />
            <span>Contas</span>
          </h2>

          {summary.accounts.length === 0 ? (
            <p className="empty-text">Nenhuma conta cadastrada.</p>
          ) : (
            <ul className="simple-list">
              {summary.accounts.map((account) => (
                <li key={account.id ?? account.name} className="simple-row">
                  <span className="row-name">{account.name}</span>
                  <div className="row-values">
                    <span className="row-meta">Saldo {formatCurrency(account.balance)}</span>
                    <span className="row-meta">
                      Investimentos {formatCurrency(account.investments)}
                    </span>
                    <span className="row-total">{formatCurrency(account.total)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <h2>
            <CreditCard size={20} />
            <span>Cartões</span>
          </h2>

          {summary.cards.length === 0 ? (
            <p className="empty-text">Nenhum cartão cadastrado.</p>
          ) : (
            <ul className="simple-list">
              {summary.cards.map((card) => (
                <li key={card.id ?? card.name} className="simple-row">
                  <span className="row-name">{card.name}</span>
                  <div className="row-values">
                    <span className="row-meta">Entradas {formatCurrency(card.month_incomes)}</span>
                    <span className="row-meta">Saídas {formatCurrency(card.month_expenses)}</span>
                    <span
                      className={`row-total ${Number(card.month_balance) < 0 ? "negative" : ""}`}
                    >
                      {formatCurrency(card.month_balance)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="panel">
        <h2>
          <BarChart3 size={20} />
          <span>Despesas por categoria</span>
        </h2>
        <p className="panel-subtitle">
          Total no período: {formatCurrency(totalCategoryExpenses)}
        </p>

        {cardExpenses.length === 0 && accountExpenses.length === 0 ? (
          <p className="empty-text">Nenhuma despesa registrada no período corrente.</p>
        ) : (
          <div className="panels-grid">
            <div>
              <h3 className="subsection-title">
                Cartões <span className="row-meta">({cardExpenses.length})</span>
              </h3>
              {cardExpenses.length === 0 ? (
                <p className="empty-text">Nenhuma despesa em cartões.</p>
              ) : (
                <ul className="share-list">
                  {cardExpenses.map((entry) => {
                    const percentage = percentOf(entry.total, totalCategoryExpenses);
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
            </div>

            <div>
              <h3 className="subsection-title">
                Contas e corretoras <span className="row-meta">({accountExpenses.length})</span>
              </h3>
              {accountExpenses.length === 0 ? (
                <p className="empty-text">Nenhuma despesa em contas.</p>
              ) : (
                <ul className="share-list">
                  {accountExpenses.map((entry) => {
                    const percentage = percentOf(entry.total, totalCategoryExpenses);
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
            </div>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>
          <PieChart size={20} />
          <span>Despesas por grupo (real × ideal)</span>
        </h2>
        <p className="panel-subtitle">
          Total gasto no período: {formatCurrency(groupTotal)}
        </p>

        {groupEntries.length === 0 ? (
          <p className="empty-text">Nenhuma despesa agrupada no período corrente.</p>
        ) : (
          <ul className="share-list">
            {groupEntries.map((entry) => {
              const percentage = percentOf(entry.total, groupTotal);
              const ideal = idealByGroup.get(entry.name);

              return (
                <li key={entry.name} className="share-row">
                  <div className="share-head">
                    <span>{entry.name}</span>
                    <span className="share-value">
                      {formatCurrency(entry.total)} · {formatPercentage(percentage)}
                      {ideal !== undefined ? ` · ideal ${formatCurrency(ideal)}` : ""}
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
          <PieChart size={20} />
          <span>Investimentos</span>
        </h2>

        {summary.investments_by_bucket.length === 0 && allocation.classes.length === 0 ? (
          <p className="empty-text">Nenhum investimento registrado no período corrente.</p>
        ) : (
          <div className="panels-grid">
            <div>
              <h3 className="subsection-title">
                Por caixinha{" "}
                <span className="row-meta">({summary.investments_by_bucket.length})</span>
              </h3>

              {summary.investments_by_bucket.length === 0 ? (
                <p className="empty-text">Nenhum investimento em caixinhas.</p>
              ) : (
                <ul className="simple-list">
                  {summary.investments_by_bucket.map((bucket) => (
                    <li key={bucket.name} className="simple-row">
                      <span className="row-name">{bucket.name}</span>
                      <div className="row-values">
                        <span className="row-meta">
                          Investido {formatCurrency(bucket.total_invested)}
                        </span>
                        <span className="row-meta">
                          {bucket.count} {bucket.count === 1 ? "ativo" : "ativos"}
                        </span>
                        <span className="row-total">{formatCurrency(bucket.total_current)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="subsection-title">Alocação da carteira</h3>
              <p className="row-meta">
                Patrimônio investido: {formatCurrency(allocation.total_patrimony)}
              </p>

              {allocation.classes.length === 0 ? (
                <p className="empty-text">Nenhuma classe de ativo com saldo.</p>
              ) : (
                <ul className="share-list">
                  {allocation.classes.map((assetClass) => (
                    <li key={assetClass.kind} className="share-row">
                      <div className="share-head">
                        <span>{assetClass.kind_human}</span>
                        <span className="share-value">
                          {formatPercentage(assetClass.real_percentage)} · meta{" "}
                          {formatPercentage(assetClass.target_percentage)}
                        </span>
                      </div>
                      <div className="progress-track">
                        <div
                          className="progress-bar"
                          style={{ width: `${clampPercentage(assetClass.real_percentage)}%` }}
                        />
                      </div>
                      <span className="row-meta">
                        {formatCurrency(assetClass.total_value)} · desvio{" "}
                        {formatPercentage(assetClass.deviation)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      {summary.past_reports.length > 0 && (
        <section className="panel">
          <h2>
            <Landmark size={20} />
            <span>Últimos relatórios</span>
          </h2>

          <ul className="simple-list">
            {/* A API já devolve `past_reports` do mais recente para o mais antigo */}
            {summary.past_reports.slice(0, 6).map((pastReport) => (
              <li key={pastReport.id ?? pastReport.reference} className="simple-row">
                <span className="row-name">
                  {formatReference(pastReport.reference) || "—"}
                </span>
                <div className="row-values">
                  <span className="row-meta">Receitas {formatCurrency(pastReport.incomes)}</span>
                  <span className="row-meta">Despesas {formatCurrency(pastReport.expenses)}</span>
                  <span className="row-total">{formatCurrency(pastReport.total)}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Estilos da página também no estado com dados: sem isso os painéis,
          grids e as barras (.progress-track/.progress-bar) ficam sem CSS. */}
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

  .summary-cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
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

  .subsection-title {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: var(--text);
    margin: 0 0 12px 0;
  }

  .simple-list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .simple-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 12px 14px;
    background-color: var(--code-bg);
    border: 1px solid var(--border);
    border-radius: 10px;
  }

  .row-name {
    font-weight: 600;
    color: var(--text-h);
    font-size: 15px;
  }

  .row-values {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  .row-meta {
    font-size: 13px;
    color: var(--text);
  }

  .row-total {
    font-family: var(--mono);
    font-weight: 600;
    color: var(--text-h);
  }

  .row-total.negative {
    color: #ef4444;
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
`;
