import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Landmark,
  Loader2,
  Plus,
  X,
  Trash2,
  Receipt,
  FileBarChart,
  CheckCircle2,
  Pencil,
} from "lucide-react";
import {
  getAccounts,
  createAccount,
  updateAccount,
  deleteAccount,
  consolidateReport,
  ACCOUNT_TYPE_OPTIONS,
  accountTypeLabel,
} from "../services/accounts";
import { getInvestments } from "../services/investments";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";

const DEFAULT_TYPE = ACCOUNT_TYPE_OPTIONS[0].value;

function formatCurrency(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(value) || 0);
}

function formatReference(reference) {
  const value = reference ? String(reference) : "";
  if (value.length !== 4) return value;
  return `${value.slice(0, 2)}/${value.slice(2)}`;
}

export default function Accounts() {
  const navigate = useNavigate();

  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const handleApiError = useApiErrorHandler(setError);

  // Estados para o formulário de criação
  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState(DEFAULT_TYPE);
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  // Estados para edição
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editType, setEditType] = useState(DEFAULT_TYPE);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editFormErrors, setEditFormErrors] = useState({});

  // Exclusão e consolidação
  const [deletingId, setDeletingId] = useState(null);
  const [consolidatingId, setConsolidatingId] = useState(null);
  const [reports, setReports] = useState({});

  // Saldo em investimentos por conta (`{ [accountId]: "150.00" }`)
  const [investmentsByAccount, setInvestmentsByAccount] = useState({});
  const [investmentsLoading, setInvestmentsLoading] = useState(true);
  const [investmentsError, setInvestmentsError] = useState(null);

  const handleInvestmentsError = useApiErrorHandler(setInvestmentsError);

  const loadAccounts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await getAccounts();
      setAccounts(data);
    } catch (err) {
      handleApiError(err, "Erro ao carregar contas. Tente novamente mais tarde.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  /**
   * Investimentos da listagem. A API (`GET /api/v1/investments`) não aceita
   * filtro por conta e devolve apenas investimentos ativos (`released: false`),
   * então agrupamos no cliente pelo `account_id` somando o `balance` (valor
   * atual total do investimento), mesmo critério usado em AccountDetails.jsx.
   */
  const loadInvestments = useCallback(
    async ({ silent = false } = {}) => {
      try {
        if (!silent) setInvestmentsLoading(true);
        setInvestmentsError(null);

        const data = await getInvestments();
        const totals = {};

        data.forEach((investment) => {
          if (investment.released) return;

          const key = String(investment.account_id);
          totals[key] = (totals[key] ?? 0) + (Number(investment.balance) || 0);
        });

        // Mantemos string com 2 casas, igual aos valores monetários do contrato.
        setInvestmentsByAccount(
          Object.fromEntries(
            Object.entries(totals).map(([key, total]) => [key, total.toFixed(2)])
          )
        );
      } catch (err) {
        handleInvestmentsError(
          err,
          "Erro ao carregar o saldo em investimentos. Tente novamente mais tarde."
        );
        console.error(err);
      } finally {
        setInvestmentsLoading(false);
      }
    },
    [handleInvestmentsError]
  );

  useEffect(() => {
    async function fetchData() {
      await Promise.all([loadAccounts(), loadInvestments()]);
    }

    fetchData();
  }, [loadAccounts, loadInvestments]);

  const handleFormError = useCallback(
    (err, setFieldErrors, fallbackMessage) => {
      const parsed = parseApiError(err, fallbackMessage);

      if (parsed.unauthorized) {
        handleApiError(err, fallbackMessage);
        return;
      }

      setFieldErrors(parsed.fieldErrors);
      setError(parsed.message);
    },
    [handleApiError]
  );

  const closeCreateForm = () => {
    setIsCreating(false);
    setName("");
    setType(DEFAULT_TYPE);
    setFormErrors({});
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormErrors({});
    setError(null);
    setSuccess(null);

    try {
      const created = await createAccount({ name: name.trim(), type });

      if (created) {
        setAccounts((prev) => [created, ...prev]);
      } else {
        await loadAccounts();
      }

      setSuccess(`Conta "${created?.name || name}" criada com sucesso.`);
      closeCreateForm();
    } catch (err) {
      handleFormError(err, setFormErrors, "Erro ao criar conta. Tente novamente.");
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const startEditing = (account) => {
    setEditingId(account.id);
    setEditName(account.name);
    setEditType(account.account_type || DEFAULT_TYPE);
    setEditFormErrors({});
    setError(null);
    setSuccess(null);
  };

  const handleUpdateAccount = async (e, accountId) => {
    e.preventDefault();
    setEditSubmitting(true);
    setEditFormErrors({});
    setError(null);
    setSuccess(null);

    try {
      const updated = await updateAccount(accountId, {
        name: editName.trim(),
        type: editType,
      });

      setAccounts((prev) =>
        prev.map((account) =>
          account.id === accountId ? { ...account, ...(updated || {}) } : account
        )
      );
      setEditingId(null);
      setSuccess("Conta atualizada com sucesso.");
    } catch (err) {
      handleFormError(err, setEditFormErrors, "Erro ao atualizar conta. Tente novamente.");
      console.error(err);
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleDeleteAccount = async (account) => {
    const confirmed = window.confirm(
      `Deseja realmente excluir a conta "${account.name}"? As transações vinculadas também serão removidas.`
    );
    if (!confirmed) return;

    setDeletingId(account.id);
    setError(null);
    setSuccess(null);

    try {
      await deleteAccount(account.id);
      setAccounts((prev) => prev.filter((item) => item.id !== account.id));
      setReports((prev) => {
        const next = { ...prev };
        delete next[account.id];
        return next;
      });
      setInvestmentsByAccount((prev) => {
        const next = { ...prev };
        delete next[String(account.id)];
        return next;
      });
      setSuccess(`Conta "${account.name}" excluída com sucesso.`);
    } catch (err) {
      handleApiError(err, "Erro ao excluir conta. Tente novamente.");
      console.error(err);
    } finally {
      setDeletingId(null);
    }
  };

  if (loading && accounts.length === 0) {
    return (
      <div className="center-container">
        <Loader2 className="animate-spin" size={48} />
        <p>Carregando contas...</p>
      </div>
    );
  }

  return (
    <div className="page-container">
      <header className="page-header">
        <div className="header-content">
          <div>
            <h1>Minhas Contas</h1>
            <p>Gerencie suas contas, saldos e relatórios mensais.</p>
          </div>
          <button
            className="btn-primary"
            onClick={() => (isCreating ? closeCreateForm() : setIsCreating(true))}
          >
            {isCreating ? <X size={18} /> : <Plus size={18} />}
            <span>{isCreating ? "Cancelar" : "Criar Conta"}</span>
          </button>
        </div>
      </header>

      {error && <div className="error-message">{error}</div>}

      {success && (
        <div className="success-message">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      {/* Formulário de Criação (empurra o conteúdo para baixo) */}
      {isCreating && (
        <div className="create-account-card">
          <h2>Nova Conta</h2>
          <form onSubmit={handleCreateAccount} className="create-form">
            <div className="form-group">
              <label htmlFor="name">Nome da Conta</label>
              <input
                id="name"
                type="text"
                placeholder="Ex: Nubank, XP Investimentos"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              {formErrors.name && (
                <span className="field-error">Nome {formErrors.name[0]}</span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="type">Tipo de Conta</label>
              <select
                id="type"
                value={type}
                onChange={(e) => setType(e.target.value)}
                required
              >
                {ACCOUNT_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {formErrors.type && (
                <span className="field-error">Tipo {formErrors.type[0]}</span>
              )}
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
                {submitting ? <Loader2 className="animate-spin" size={18} /> : "Salvar Conta"}
              </button>
            </div>
          </form>
        </div>
      )}

      {!loading && accounts.length === 0 && !error && !isCreating && (
        <div className="empty-state">
          <Landmark size={64} opacity={0.2} />
          <p>Você ainda não possui contas cadastradas.</p>
        </div>
      )}

      {investmentsError && (
        <div className="error-message investments-error">
          <span>{investmentsError}</span>
          <button
            type="button"
            className="btn-link"
            onClick={() => loadInvestments()}
            disabled={investmentsLoading}
          >
            Tentar novamente
          </button>
        </div>
      )}

      <div className="accounts-grid">
        {accounts.map((account) => {
          const report = reports[account.id];
          const investmentsBalance = investmentsByAccount[String(account.id)];
          const isEditing = editingId === account.id;

          return (
            <div
              key={account.id}
              className={`account-card ${isEditing ? "" : "clickable-card"}`}
              onClick={() => {
                if (!isEditing) {
                  navigate(`/accounts/${account.id}`);
                }
              }}
            >
              {isEditing ? (
                <form
                  onSubmit={(e) => handleUpdateAccount(e, account.id)}
                  className="edit-form"
                  onClick={(e) => e.stopPropagation()}
                >
                  <h3>Editar Conta</h3>
                  <div className="form-group">
                    <label htmlFor={`edit-name-${account.id}`}>Nome da Conta</label>
                    <input
                      id={`edit-name-${account.id}`}
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      required
                    />
                    {editFormErrors.name && (
                      <span className="field-error">Nome {editFormErrors.name[0]}</span>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor={`edit-type-${account.id}`}>Tipo de Conta</label>
                    <select
                      id={`edit-type-${account.id}`}
                      value={editType}
                      onChange={(e) => setEditType(e.target.value)}
                      required
                    >
                      {ACCOUNT_TYPE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    {editFormErrors.type && (
                      <span className="field-error">Tipo {editFormErrors.type[0]}</span>
                    )}
                  </div>

                  <div className="form-actions">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setEditingId(null)}
                      disabled={editSubmitting}
                    >
                      Cancelar
                    </button>
                    <button type="submit" className="btn-primary" disabled={editSubmitting}>
                      {editSubmitting ? <Loader2 className="animate-spin" size={18} /> : "Salvar"}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="account-top">
                    <div className="account-info">
                      <div className="account-icon">
                        <Landmark size={24} />
                      </div>
                      <div>
                        <h3 className="account-name">{account.name}</h3>
                        <span className="account-type">
                          {accountTypeLabel(account.account_type || account.type)}
                        </span>
                      </div>
                    </div>
                    <div className="account-card-actions">
                      <button
                        className="btn-secondary btn-card-action btn-edit-account"
                        onClick={(e) => {
                          e.stopPropagation();
                          startEditing(account);
                        }}
                        title="Editar Conta"
                      >
                        <Pencil size={16} />
                        <span>Editar</span>
                      </button>
                      <button
                        className="btn-secondary btn-card-action btn-delete-account"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteAccount(account);
                        }}
                        disabled={deletingId === account.id}
                        title="Excluir Conta"
                      >
                        {deletingId === account.id ? (
                          <Loader2 className="animate-spin" size={16} />
                        ) : (
                          <Trash2 size={16} />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="account-balance">
                    <div className="account-balance-main">
                      <span className="balance-label">Saldo Atual</span>
                      <span
                        className={`balance-amount ${
                          Number(account.balance) < 0 ? "negative" : ""
                        }`}
                      >
                        {formatCurrency(account.balance)}
                      </span>
                    </div>
                    <div className="balance-subrow">
                      <span className="balance-label">Investimentos</span>
                      <span className="balance-investments">
                        {investmentsBalance !== undefined
                          ? formatCurrency(investmentsBalance)
                          : investmentsLoading || investmentsError
                            ? "—"
                            : formatCurrency(0)}
                      </span>
                    </div>
                  </div>

                  {report && (
                    <div className="report-summary">
                      <span className="report-title">
                        Relatório do mês
                        {report.reference ? ` · ${formatReference(report.reference)}` : ""}
                      </span>
                      <div className="report-row">
                        <span>Receitas</span>
                        <span className="positive">{formatCurrency(report.month_income)}</span>
                      </div>
                      <div className="report-row">
                        <span>Despesas</span>
                        <span className="negative">{formatCurrency(report.month_expense)}</span>
                      </div>
                      <div className="report-row">
                        <span>Saldo do mês</span>
                        <span>{formatCurrency(report.month_balance)}</span>
                      </div>
                      <div className="report-row">
                        <span>Saldo final</span>
                        <span>{formatCurrency(report.final_account_balance)}</span>
                      </div>
                    </div>
                  )}

                  <div className="account-actions">
                    <button
                      className="btn-secondary btn-card-action"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/accounts/${account.id}/transactions`);
                      }}
                      title="Ver Transações"
                    >
                      <Receipt size={16} />
                      <span>Transações</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })}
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

        .create-account-card {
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

        .create-account-card h2 {
          margin-top: 0;
          margin-bottom: 24px;
        }

        .create-form {
          display: flex;
          flex-direction: column;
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

        .investments-error {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
        }

        .btn-link {
          background: none;
          border: none;
          padding: 0;
          color: var(--accent);
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          text-decoration: underline;
        }

        .btn-link:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 80px 0;
          color: var(--text);
          gap: 16px;
        }

        .accounts-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
          gap: 24px;
        }

        .account-card {
          background-color: var(--bg);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 24px;
          transition: transform 0.2s, box-shadow 0.2s;
          text-align: left;
        }

        .account-card.clickable-card {
          cursor: pointer;
        }

        .account-card:hover {
          transform: translateY(-4px);
          box-shadow: var(--shadow);
          border-color: var(--accent-border);
        }

        .account-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
        }

        .btn-edit-account {
          padding: 6px 12px;
          font-size: 14px;
        }

        .edit-form {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .edit-form h3 {
          margin: 0 0 4px 0;
          font-size: 18px;
          color: var(--text-h);
        }

        .account-info {
          display: flex;
          align-items: center;
          gap: 16px;
        }

        .account-icon {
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

        .account-name {
          margin: 0;
          font-size: 20px;
          color: var(--text-h);
        }

        .account-type {
          font-size: 14px;
          color: var(--text);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .account-balance {
          display: flex;
          flex-direction: column;
          gap: 12px;
          padding-top: 16px;
          border-top: 1px solid var(--border);
        }

        .account-balance-main {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .balance-subrow {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          padding-top: 8px;
          border-top: 1px dashed var(--border);
        }

        .balance-investments {
          font-family: var(--mono);
          font-size: 16px;
          font-weight: 600;
          color: var(--text-h);
        }

        .balance-label {
          font-size: 14px;
          color: var(--text);
        }

        .balance-amount {
          font-size: 24px;
          font-weight: 600;
          color: var(--text-h);
          font-family: var(--mono);
        }

        .balance-amount.negative,
        .negative {
          color: #ff3b3b;
        }

        .positive {
          color: #22c55e;
        }

        .report-summary {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 16px;
          border-radius: 12px;
          background-color: var(--code-bg);
          border: 1px solid var(--border);
        }

        .report-title {
          font-size: 13px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: var(--text);
        }

        .report-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          font-size: 14px;
          color: var(--text);
        }

        .report-row span:last-child {
          font-family: var(--mono);
          color: var(--text-h);
        }

        .account-actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
          margin-top: auto;
          justify-content: flex-end;
        }

        .btn-card-action {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 8px 12px;
          font-size: 14px;
        }

        .btn-delete-account {
          margin-left: auto;
          color: #ff3b3b;
          border-color: rgba(255, 59, 59, 0.4);
        }

        .btn-delete-account:hover {
          background-color: rgba(255, 59, 59, 0.1);
          color: #ff3b3b;
        }

        @media (max-width: 768px) {
          .accounts-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}

