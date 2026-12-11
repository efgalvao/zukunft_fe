import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TrendingUp, Loader2, Plus, X, Target, CheckCircle2, Eye } from "lucide-react";
import {
  getInvestments,
  createInvestment,
  INVESTMENT_KIND_OPTIONS,
  INVESTMENT_BUCKET_OPTIONS,
  INVESTMENT_TYPE_OPTIONS,
  investmentKindLabel,
  investmentBucketLabel,
  investmentTypeLabel,
  assetClassLabel,
} from "../services/investments";
import { getAccounts } from "../services/accounts";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";

const EMPTY_FORM = {
  name: "",
  account_id: "",
  type: "VariableInvestment",
  invested_amount: "",
  current_amount: "",
  shares_total: "",
  kind: "stock",
  bucket: "freedom",
};

function formatCurrency(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(value) || 0);
}

function formatShares(value) {
  const shares = Number(value);
  if (!Number.isFinite(shares)) return "—";
  return `${shares.toLocaleString("pt-BR")} ${shares === 1 ? "cota" : "cotas"}`;
}

function sortAccountsByName(accounts) {
  return [...accounts].sort((a, b) =>
    String(a.name).localeCompare(String(b.name), "pt-BR")
  );
}

export default function Investments() {
  const navigate = useNavigate();

  const [investments, setInvestments] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const handleApiError = useApiErrorHandler(setError);

  // Formulário de criação
  const [isCreating, setIsCreating] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const loadInvestments = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        setError(null);
        const data = await getInvestments();
        setInvestments(data);
      } catch (err) {
        handleApiError(err, "Erro ao carregar investimentos. Tente novamente mais tarde.");
        console.error(err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [handleApiError]
  );

  const loadAccounts = useCallback(async () => {
    try {
      const data = await getAccounts();
      setAccounts(sortAccountsByName(data));
    } catch (err) {
      handleApiError(err, "Erro ao carregar as contas disponíveis para o investimento.");
      console.error(err);
    }
  }, [handleApiError]);

  useEffect(() => {
    // Mesmo padrão adotado em Transferences.jsx: buscas iniciais em função async no efeito
    async function fetchData() {
      await Promise.all([loadInvestments(), loadAccounts()]);
    }

    fetchData();
  }, [loadInvestments, loadAccounts]);

  const handleFormError = useCallback(
    (err, fallbackMessage) => {
      const parsed = parseApiError(err, fallbackMessage);

      if (parsed.unauthorized) {
        handleApiError(err, fallbackMessage);
        return;
      }

      setFormErrors(parsed.fieldErrors);
      setError(
        parsed.status === 404
          ? "Conta não encontrada ou pertence a outro usuário. Atualize as contas e tente novamente."
          : parsed.message
      );
    },
    [handleApiError]
  );

  const updateField = (field) => (e) => {
    const { value } = e.target;
    setForm((prev) => ({ ...prev, [field]: value }));
    setFormErrors({});
  };

  const closeCreateForm = () => {
    setIsCreating(false);
    setForm(EMPTY_FORM);
    setFormErrors({});
  };

  const handleCreateInvestment = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormErrors({});
    setError(null);
    setSuccess(null);

    try {
      const created = await createInvestment(form);

      if (created) {
        setInvestments((prev) => [...prev, created]);
      } else {
        await loadInvestments(true);
      }

      setSuccess(`Investimento "${created?.name || form.name}" criado com sucesso.`);
      closeCreateForm();
    } catch (err) {
      handleFormError(err, "Erro ao criar investimento. Tente novamente.");
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && investments.length === 0) {
    return (
      <div className="center-container">
        <Loader2 className="animate-spin" size={48} />
        <p>Carregando investimentos...</p>
      </div>
    );
  }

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
              onClick={() => (isCreating ? closeCreateForm() : setIsCreating(true))}
            >
              {isCreating ? <X size={18} /> : <Plus size={18} />}
              <span>{isCreating ? "Cancelar" : "Novo Investimento"}</span>
            </button>
          </div>
        </div>
      </header>

      {error && <div className="error-message">{error}</div>}

      {success && (
        <div className="success-message">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      {isCreating && (
        <div className="create-investment-card">
          <h2>Novo Investimento</h2>
          <form onSubmit={handleCreateInvestment} className="create-form">
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="name">Nome / Ticker</label>
                <input
                  id="name"
                  type="text"
                  placeholder="Ex: PETR4"
                  value={form.name}
                  onChange={updateField("name")}
                  required
                />
                {formErrors.name && (
                  <span className="field-error">Nome {formErrors.name[0]}</span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="account_id">Conta</label>
                <select
                  id="account_id"
                  value={form.account_id}
                  onChange={updateField("account_id")}
                  disabled={submitting}
                  required
                >
                  <option value="">Selecione uma conta</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </select>
                {accounts.length === 0 && (
                  <span className="form-hint">
                    Nenhuma conta encontrada. Cadastre uma conta antes de criar um investimento.
                  </span>
                )}
                {formErrors.account_id && (
                  <span className="field-error">{formErrors.account_id[0]}</span>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="type">Classe</label>
                <select
                  id="type"
                  value={form.type}
                  onChange={updateField("type")}
                  disabled={submitting}
                >
                  {INVESTMENT_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <span className="form-hint">
                  A classe (renda fixa/variável) não pode ser alterada depois da criação.
                </span>
              </div>

              <div className="form-group">
                <label htmlFor="kind">Tipo do ativo</label>
                <select
                  id="kind"
                  value={form.kind}
                  onChange={updateField("kind")}
                  disabled={submitting}
                >
                  {INVESTMENT_KIND_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {formErrors.kind && (
                  <span className="field-error">{formErrors.kind[0]}</span>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="bucket">Bucket</label>
                <select
                  id="bucket"
                  value={form.bucket}
                  onChange={updateField("bucket")}
                  disabled={submitting}
                >
                  {INVESTMENT_BUCKET_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="shares_total">Cotas</label>
                <input
                  id="shares_total"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Ex: 10"
                  value={form.shares_total}
                  onChange={updateField("shares_total")}
                />
                {formErrors.shares_total && (
                  <span className="field-error">{formErrors.shares_total[0]}</span>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="invested_amount">Valor investido (R$)</label>
                <input
                  id="invested_amount"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={form.invested_amount}
                  onChange={updateField("invested_amount")}
                />
                {formErrors.invested_amount && (
                  <span className="field-error">{formErrors.invested_amount[0]}</span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="current_amount">Valor atual (R$)</label>
                <input
                  id="current_amount"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={form.current_amount}
                  onChange={updateField("current_amount")}
                />
                {formErrors.current_amount && (
                  <span className="field-error">{formErrors.current_amount[0]}</span>
                )}
              </div>
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={closeCreateForm}
                disabled={submitting}
              >
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? <Loader2 className="animate-spin" size={18} /> : <Plus size={18} />}
                <span>Salvar Investimento</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {!loading && investments.length === 0 && !error && !isCreating && (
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
                    {investmentTypeLabel(investment.investment_type)} ·{" "}
                    {assetClassLabel(investment.asset_class)}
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

        .create-investment-card {
          background-color: var(--bg);
          border: 1px solid var(--accent-border);
          border-radius: 16px;
          padding: 32px;
          margin-bottom: 32px;
          box-shadow: var(--shadow);
          text-align: left;
          animation: slideDown 0.3s ease-out;
        }

        @keyframes slideDown {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .create-investment-card h2 {
          margin-top: 0;
          margin-bottom: 24px;
        }

        .create-form {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .form-row {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 20px;
        }

        .form-group {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .form-group label {
          font-size: 14px;
          font-weight: 500;
          color: var(--text-h);
        }

        .form-group input,
        .form-group select {
          padding: 12px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background-color: var(--code-bg);
          color: var(--text-h);
          font-size: 16px;
          outline: none;
          transition: border-color 0.2s;
        }

        .form-group input:focus,
        .form-group select:focus {
          border-color: var(--accent);
        }

        .field-error {
          font-size: 14px;
          color: #ff3b3b;
        }

        .form-hint {
          font-size: 13px;
          color: var(--text);
        }

        .form-actions {
          display: flex;
          justify-content: flex-end;
          gap: 12px;
          margin-top: 8px;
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

          .form-row {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
