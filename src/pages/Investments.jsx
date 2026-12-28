import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TrendingUp, Loader2, Plus, X, Target, CheckCircle2, Eye } from "lucide-react";
import {
  getInvestments,
  getInvestmentsSummary,
  investmentKindLabel,
  investmentBucketLabel,
  investmentTypeLabel,
} from "../services/investments";
import { getAccountsReference } from "../services/referenceData";
import { parseApiError } from "../utils/apiErrors";
import { useAsyncData } from "../hooks/useAsyncData";
import InvestmentForm from "../components/InvestmentForm";
import { formatCurrency, formatPercentage, formatShares, toNumber } from "../utils/format";

function sortAccountsByName(accounts) {
  return [...accounts].sort((a, b) =>
    String(a.name).localeCompare(String(b.name), "pt-BR")
  );
}

// Mantém as barras de alocação dentro do track quando a API devolve percentuais fora de 0–100.
function clampPercentage(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(100, Math.max(0, parsed));
}

/**
 * Fallback do resumo quando `GET /api/v1/investments/summary` (§ 7.1b) não está
 * disponível: mesmas somas e percentuais do backend, calculados sobre a listagem.
 */
function summarizeInvestments(investments) {
  const totals = investments.reduce(
    (acc, investment) => ({
      invested: acc.invested + toNumber(investment.invested_amount),
      current: acc.current + toNumber(investment.current_amount),
    }),
    { invested: 0, current: 0 }
  );

  const balance = totals.current - totals.invested;
  const byKind = new Map();

  investments.forEach((investment) => {
    const kind = investment.kind ?? "";
    byKind.set(kind, (byKind.get(kind) ?? 0) + toNumber(investment.current_amount));
  });

  const allocation = [...byKind.entries()]
    .map(([kind, kindBalance]) => ({
      kind: kind || null,
      kind_human: kind ? investmentKindLabel(kind) : "—",
      balance: kindBalance,
      percentage: totals.current > 0 ? (kindBalance / totals.current) * 100 : 0,
    }))
    .filter((entry) => entry.balance > 0)
    .sort((a, b) => b.balance - a.balance);

  return {
    count: investments.length,
    totals: {
      invested_amount: totals.invested,
      current_amount: totals.current,
      balance,
      earnings_percentage: totals.invested > 0 ? (balance / totals.invested) * 100 : 0,
    },
    allocation,
  };
}

export default function Investments() {
  const navigate = useNavigate();

  const [error, setError] = useState(null);
  const [accountsError, setAccountsError] = useState(null);
  const [success, setSuccess] = useState(null);

  const {
    data: investments,
    setData: setInvestments,
    loading,
    reload: loadInvestments,
  } = useAsyncData(getInvestments, {
    initialData: [],
    fallbackMessage: "Erro ao carregar investimentos. Tente novamente mais tarde.",
    onError: setError,
  });

  // Formulário de criação
  const [isCreating, setIsCreating] = useState(false);

  const fetchAccounts = useCallback(
    async () => sortAccountsByName(await getAccountsReference()),
    []
  );

  const { data: accounts } = useAsyncData(fetchAccounts, {
    initialData: [],
    fallbackMessage: "Erro ao carregar as contas disponíveis para o investimento.",
    onError: setAccountsError,
  });

  /**
   * Resumo da carteira (§ 7.1b, JSON plano). É complementar: se o endpoint não
   * existir/falhar, a tela soma a listagem (`summarizeInvestments`). Só o `401`
   * sobe para o `useAsyncData`, que encerra a sessão pelo `useApiErrorHandler`.
   */
  const fetchSummary = useCallback(async () => {
    try {
      return await getInvestmentsSummary();
    } catch (err) {
      if (parseApiError(err).unauthorized) throw err;
      return null;
    }
  }, []);

  const {
    data: summary,
    reload: loadSummary,
  } = useAsyncData(fetchSummary, {
    fallbackMessage: "Erro ao carregar o resumo dos investimentos.",
  });

  const displayError = error || accountsError;

  const handleCreateSuccess = async (created) => {
    setError(null);

    if (created) {
      setInvestments((prev) => [...prev, created]);
    } else {
      await loadInvestments({ silent: true });
    }

    // O novo investimento muda totais/alocação; sem o endpoint, o fallback local já cobre.
    if (summary) await loadSummary({ silent: true });

    setSuccess(`Investimento "${created?.name || "novo"}" criado com sucesso.`);
    setIsCreating(false);
  };

  if (loading && investments.length === 0) {
    return (
      <div className="center-container">
        <Loader2 className="animate-spin" size={48} />
        <p>Carregando investimentos...</p>
      </div>
    );
  }

  // `summary` (backend) é a fonte principal; sem ele, soma a listagem como antes.
  const portfolio = summary ?? summarizeInvestments(investments);
  const showSummary = investments.length > 0;
  const summaryItems = [
    { label: "Valor investido", value: formatCurrency(portfolio.totals.invested_amount) },
    { label: "Valor atual", value: formatCurrency(portfolio.totals.current_amount) },
    { label: "Saldo", value: formatCurrency(portfolio.totals.balance) },
    { label: "Rendimento", value: formatPercentage(portfolio.totals.earnings_percentage) },
  ];

  return (
    <div className="page-container">
      <header className="page-header">
        <div className="header-content">
          <div>
            <h1>Meus Investimentos</h1>
            <p>Acompanhe sua carteira, cotações e proventos.</p>
          </div>
          <div className="header-actions">
            <button
              className="btn-secondary btn-header"
              onClick={() => navigate("/portfolio/targets")}
              title="Metas de Portfólio"
            >
              <Target size={18} />
              <span>Metas de Portfólio</span>
            </button>
            <button
              className="btn-primary"
              onClick={() => setIsCreating((prev) => !prev)}
            >
              {isCreating ? <X size={18} /> : <Plus size={18} />}
              <span>{isCreating ? "Cancelar" : "Novo Investimento"}</span>
            </button>
          </div>
        </div>
      </header>

      {displayError && <div className="error-message">{displayError}</div>}

      {success && (
        <div className="success-message">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      {isCreating && (
        <InvestmentForm
          accounts={accounts}
          onCancel={() => setIsCreating(false)}
          onSuccess={handleCreateSuccess}
        />
      )}

      {showSummary && (
        <section className="portfolio-summary">
          <div className="summary-grid">
            {summaryItems.map((item) => (
              <div className="summary-item" key={item.label}>
                <span className="summary-label">{item.label}</span>
                <span className="summary-value">{item.value}</span>
              </div>
            ))}
          </div>

          {portfolio.allocation.length > 0 && (
            <div className="allocation-list">
              {portfolio.allocation.map((entry) => (
                <div className="allocation-row" key={entry.kind ?? "sem-classe"}>
                  <div className="allocation-head">
                    <span className="allocation-name">{entry.kind_human}</span>
                    <span className="allocation-value">
                      {formatCurrency(entry.balance)} · {formatPercentage(entry.percentage)}
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-bar"
                      style={{ width: `${clampPercentage(entry.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {!loading && investments.length === 0 && !displayError && !isCreating && (
        <div className="empty-state">
          <TrendingUp size={64} opacity={0.2} />
          <p>Você ainda não possui investimentos cadastrados.</p>
        </div>
      )}

      <div className="investments-grid">
        {investments.map((investment) => (
          <div
            key={investment.id}
            className="investment-item clickable-card"
            onClick={() => navigate(`/investments/${investment.id}`)}
          >
            <div className="investment-top">
              <div className="investment-info">
                <div className="investment-icon">
                  <TrendingUp size={24} />
                </div>
                <div>
                  <h3 className="investment-name">{investment.name}</h3>
                  <span className="investment-type">
                    {investmentTypeLabel(investment.investment_type)}
                  </span>
                </div>
              </div>
              {investment.released && <span className="badge badge-released">Liquidado</span>}
            </div>

            <div className="investment-badges">
              <span className="badge">{investmentKindLabel(investment.kind)}</span>
              <span className="badge">{investmentBucketLabel(investment.bucket)}</span>
            </div>

            <div className="investment-values">
              <div className="investment-value">
                <span className="balance-label">Valor investido</span>
                <span className="balance-amount">
                  {formatCurrency(investment.invested_amount)}
                </span>
              </div>
              <div className="investment-value">
                <span className="balance-label">Valor atual</span>
                <span className="balance-amount">
                  {formatCurrency(investment.current_amount)}
                </span>
              </div>
            </div>

            <div className="investment-actions">
              <span className="balance-detail">{formatShares(investment.shares_total)}</span>
              <button
                className="btn-secondary btn-investment-action"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(`/investments/${investment.id}`);
                }}
                title="Ver detalhes do investimento"
              >
                <Eye size={16} />
                <span>Ver detalhes</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      <style>{`
        .page-container {
          max-width: 1126px;
          margin: 0 auto;
          padding: 40px 20px;
          flex-grow: 1;
        }

        .page-header {
          margin-bottom: 32px;
        }

        .header-content {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 16px;
        }

        .page-header h1 {
          margin: 0 0 8px;
        }

        .page-header p {
          color: var(--text);
          font-size: 18px;
          margin: 0;
        }

        .header-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
        }

        .btn-primary {
          display: flex;
          align-items: center;
          gap: 8px;
          background-color: var(--accent);
          color: white;
          border: none;
          padding: 10px 20px;
          border-radius: 8px;
          font-size: 16px;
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
          display: flex;
          align-items: center;
          gap: 8px;
          background-color: transparent;
          color: var(--text);
          border: 1px solid var(--border);
          padding: 10px 20px;
          border-radius: 8px;
          font-size: 16px;
          font-weight: 500;
          cursor: pointer;
          transition: background-color 0.2s;
        }

        .btn-secondary:hover {
          background-color: var(--social-bg);
          color: var(--text-h);
        }

        .btn-header {
          font-size: 15px;
          padding: 9px 16px;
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
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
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

        .empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 80px 0;
          color: var(--text);
          gap: 16px;
        }

        .portfolio-summary {
          background-color: var(--bg);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 24px;
          margin-bottom: 24px;
          text-align: left;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .summary-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 16px;
        }

        .summary-item {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .summary-label {
          font-size: 14px;
          color: var(--text);
        }

        .summary-value {
          font-size: 20px;
          font-weight: 600;
          color: var(--text-h);
          font-family: var(--mono);
        }

        .allocation-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .allocation-row {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .allocation-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
        }

        .allocation-name {
          font-size: 14px;
          color: var(--text-h);
        }

        .allocation-value {
          font-size: 13px;
          color: var(--text);
          font-family: var(--mono);
        }

        .progress-track {
          height: 8px;
          background-color: var(--social-bg);
          border-radius: 999px;
          overflow: hidden;
        }

        .progress-bar {
          height: 100%;
          background-color: var(--accent);
          border-radius: 999px;
          transition: width 0.3s ease;
        }

        .investments-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
          gap: 24px;
        }

        .investment-item {
          background-color: var(--bg);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 16px;
          transition: transform 0.2s, box-shadow 0.2s;
          text-align: left;
        }

        .investment-item.clickable-card {
          cursor: pointer;
        }

        .investment-item:hover {
          transform: translateY(-4px);
          box-shadow: var(--shadow);
          border-color: var(--accent-border);
        }

        .investment-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
        }

        .investment-info {
          display: flex;
          align-items: center;
          gap: 16px;
        }

        .investment-icon {
          width: 48px;
          height: 48px;
          border-radius: 12px;
          background-color: var(--accent-bg);
          color: var(--accent);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .investment-name {
          margin: 0;
          font-size: 20px;
          color: var(--text-h);
        }

        .investment-type {
          font-size: 13px;
          color: var(--text);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .investment-badges {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .badge {
          display: inline-flex;
          align-items: center;
          font-size: 12px;
          font-weight: 500;
          color: var(--accent);
          background-color: var(--accent-bg);
          border: 1px solid var(--accent-border);
          border-radius: 999px;
          padding: 4px 10px;
        }

        .badge-released {
          color: var(--text);
          background-color: var(--social-bg);
          border-color: var(--border);
        }

        .investment-values {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
          padding-top: 16px;
          border-top: 1px solid var(--border);
        }

        .investment-value {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .balance-label {
          font-size: 14px;
          color: var(--text);
        }

        .balance-amount {
          font-size: 20px;
          font-weight: 600;
          color: var(--text-h);
          font-family: var(--mono);
        }

        .balance-detail {
          font-size: 14px;
          color: var(--text);
        }

        .investment-actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
          margin-top: auto;
        }

        .btn-investment-action {
          margin-left: auto;
          padding: 8px 12px;
          font-size: 14px;
        }

        @media (max-width: 768px) {
          .investments-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
