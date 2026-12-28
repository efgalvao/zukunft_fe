import { useCallback, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Receipt,
  Loader2,
  ArrowLeft,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  Calendar,
  Plus,
  X,
  Pencil,
  CalendarClock,
  CheckCircle2,
} from "lucide-react";
import { getAccount } from "../services/accounts";
import {
  getTransactions,
  createTransaction,
  updateTransaction,
  anticipateTransaction,
  TRANSACTION_TYPE_OPTIONS,
  TRANSACTION_GROUP_OPTIONS,
  TRANSACTION_RECURRENCE_OPTIONS,
  TRANSACTION_KIND_OPTIONS,
  transactionTypeLabel,
  transactionGroupLabel,
  transactionDirection,
} from "../services/transactions";
import { getCategoriesReference, peekReferenceData } from "../services/referenceData";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";
import { useAsyncData } from "../hooks/useAsyncData";
import { formatCurrency, formatDate, today } from "../utils/format";

/**
 * Conta da tela: o cache de referência (peek, sem request) evita o
 * `GET /accounts/:id` na navegação normal. Em deep-link/refresh o cache está
 * frio e caímos no detalhe da conta.
 */
async function resolveAccount(id) {
  const cached = peekReferenceData("accounts");
  const account = Array.isArray(cached)
    ? cached.find((item) => String(item.id) === String(id))
    : null;

  return account ?? getAccount(id);
}

function emptyForm() {
  return {
    title: "",
    amount: "",
    type: "Transaction::Expense",
    categoryId: "",
    date: today(),
    parcels: "1",
    group: TRANSACTION_GROUP_OPTIONS[0].value,
    recurrence: TRANSACTION_RECURRENCE_OPTIONS[0].value,
    kind: "outflow",
  };
}

export default function AccountTransactions() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [error, setError] = useState(null);
  const [accountError, setAccountError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [onlyFuture, setOnlyFuture] = useState(false);

  const handleApiError = useApiErrorHandler(setError);

  // Formulário (criação e edição compartilham os mesmos campos)
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // Antecipação
  const [anticipatingId, setAnticipatingId] = useState(null);
  const [anticipateDate, setAnticipateDate] = useState("");
  const [anticipateSubmitting, setAnticipateSubmitting] = useState(false);

  /**
   * Conta + categorias (usadas no formulário). A conta vem do cache de
   * referência (`resolveAccount` → peek) e as categorias do cache da Fase 1,
   * então a tela resolve tudo com o `GET /accounts/:id/transactions`.
   * Falha nas categorias não impede a tela: o formulário apenas fica sem
   * opções de categoria.
   */
  const fetchAccountData = useCallback(async () => {
    const [accountData, categoriesData] = await Promise.all([
      resolveAccount(id),
      getCategoriesReference().catch(() => []),
    ]);

    return { account: accountData, categories: categoriesData };
  }, [id]);

  const {
    data: accountData,
    loading,
    reload: loadAccount,
  } = useAsyncData(fetchAccountData, {
    deps: [id],
    initialData: null,
    fallbackMessage: "Erro ao carregar dados da conta. Tente novamente mais tarde.",
    onError: setAccountError,
  });

  const account = accountData?.account ?? null;
  const categories = accountData?.categories ?? [];

  const fetchTransactions = useCallback(
    () => getTransactions(id, { future: onlyFuture }),
    [id, onlyFuture]
  );

  const {
    data: transactions,
    loading: loadingTransactions,
    reload: loadTransactions,
  } = useAsyncData(fetchTransactions, {
    deps: [id, onlyFuture],
    initialData: [],
    fallbackMessage: "Erro ao carregar transações. Tente novamente mais tarde.",
    onError: setError,
  });

  const categoryName = (categoryId) => {
    if (!categoryId) return null;
    return categories.find((cat) => String(cat.id) === String(categoryId))?.name ?? null;
  };

  const handleRoute = (accountType, accountId) => {
    return accountType === "Account::Card" ? `/cards/${accountId}` : `/accounts/${accountId}`;
  };

  const handleBack = () => {
    if (account?.type) {
      navigate(handleRoute(account.type, id));
    } else {
      navigate(-1);
    }
  };

  const openCreateForm = () => {
    setEditingId(null);
    setForm(emptyForm());
    setFormErrors({});
    setError(null);
    setSuccess(null);
    setIsFormOpen(true);
  };

  const openEditForm = (transaction) => {
    const isIncome = transaction.type === "Transaction::Income";

    setEditingId(transaction.id);
    setForm({
      title: transaction.title ?? "",
      amount: transaction.amount !== null && transaction.amount !== undefined
        ? String(transaction.amount)
        : "",
      type: isIncome ? "Transaction::Income" : "Transaction::Expense",
      categoryId: transaction.category_id ? String(transaction.category_id) : "",
      date: transaction.date || today(),
      parcels: "1",
      group: transaction.group || (isIncome ? "" : TRANSACTION_GROUP_OPTIONS[0].value),
      recurrence: transaction.recurrence || TRANSACTION_RECURRENCE_OPTIONS[0].value,
      kind: transaction.kind || (isIncome ? "inflow" : "outflow"),
    });
    setFormErrors({});
    setError(null);
    setSuccess(null);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditingId(null);
    setForm(emptyForm());
    setFormErrors({});
  };

  const updateField = (field) => (e) => {
    const { value } = e.target;
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleTypeChange = (e) => {
    const { value } = e.target;
    const nextIsIncome = value === "Transaction::Income";
    setForm((prev) => ({
      ...prev,
      type: value,
      kind: nextIsIncome ? "inflow" : "outflow",
      // Receita não exige grupo: limpa a seleção; ao voltar para despesa,
      // garante um grupo válido (o default quando não havia seleção).
      group: nextIsIncome ? "" : prev.group || TRANSACTION_GROUP_OPTIONS[0].value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormErrors({});
    setError(null);
    setSuccess(null);

    const payload = {
      title: form.title.trim(),
      amount: form.amount,
      type: form.type,
      categoryId: form.categoryId,
      date: form.date,
      group: form.group || null,
      recurrence: form.recurrence,
      kind: form.kind,
      parcels: form.parcels,
    };

    const fallbackMessage = editingId
      ? "Erro ao atualizar transação. Tente novamente."
      : "Erro ao criar transação. Tente novamente.";

    try {
      if (editingId) {
        await updateTransaction(id, editingId, payload);
        setSuccess("Transação atualizada com sucesso.");
      } else {
        await createTransaction(id, payload);
        setSuccess("Transação criada com sucesso.");
      }

      closeForm();
      // O serviço já invalidou `["accounts"]` (saldo mudou): a recarga silenciosa
      // da lista não pisca o loading e a da conta busca o detalhe atualizado.
      await loadTransactions({ silent: true });
      await loadAccount({ silent: true });
    } catch (err) {
      const parsed = parseApiError(err, fallbackMessage);

      if (parsed.unauthorized) {
        handleApiError(err, fallbackMessage);
      } else {
        setFormErrors(parsed.fieldErrors);
        setError(parsed.message);
      }
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const startAnticipate = (transaction) => {
    setAnticipatingId(transaction.id);
    setAnticipateDate(transaction.date || today());
    setError(null);
    setSuccess(null);
  };

  const cancelAnticipate = () => {
    setAnticipatingId(null);
    setAnticipateDate("");
  };

  const handleAnticipate = async (transaction) => {
    if (!anticipateDate) {
      setError("Informe a data para antecipar a transação.");
      return;
    }

    setAnticipateSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      await anticipateTransaction(id, transaction.id, anticipateDate);
      setSuccess(
        `Transação "${transaction.title}" antecipada para ${formatDate(anticipateDate)}.`
      );
      cancelAnticipate();
      await loadTransactions({ silent: true });
      await loadAccount({ silent: true });
    } catch (err) {
      handleApiError(err, "Erro ao antecipar transação. Tente novamente.");
      console.error(err);
    } finally {
      setAnticipateSubmitting(false);
    }
  };

  const isIncome = form.type === "Transaction::Income";

  if (loading && !account) {
    return (
      <div className="center-container">
        <Loader2 className="animate-spin" size={48} />
        <p>Carregando transações...</p>
      </div>
    );
  }

  return (
    <div className="page-container">
      <header className="page-header">
        <div className="header-content">
          <button type="button" className="btn-secondary btn-back" onClick={handleBack}>
            <ArrowLeft size={18} />
              <span>
              {account?.type === "Account::Card"
                ? "Voltar para Detalhes do Cartão"
                : "Voltar para Detalhes da Conta"}
            </span>
          </button>
          <button
            className="btn-primary"
            onClick={() => (isFormOpen ? closeForm() : openCreateForm())}
          >
            {isFormOpen ? <X size={18} /> : <Plus size={18} />}
            <span>{isFormOpen ? "Cancelar" : "Nova Transação"}</span>
          </button>
        </div>
      </header>

      {(error || accountError) && (
        <div className="error-message">{error || accountError}</div>
      )}

      {success && (
        <div className="success-message">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      {/* Formulário de Transação (criação e edição) */}
      {isFormOpen && (
        <div className="create-transaction-card">
          <h2>{editingId ? "Editar Transação" : "Nova Transação"}</h2>
          <form onSubmit={handleSubmit} className="create-form">
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="title">Título</label>
                <input
                  id="title"
                  type="text"
                  placeholder="Ex: Supermercado, Salário"
                  value={form.title}
                  onChange={updateField("title")}
                  required
                />
                {formErrors.title && (
                  <span className="field-error">Título {formErrors.title[0]}</span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="amount">Valor (R$)</label>
                <input
                  id="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="0.00"
                  value={form.amount}
                  onChange={updateField("amount")}
                  required
                />
                {formErrors.amount && (
                  <span className="field-error">Valor {formErrors.amount[0]}</span>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="type">Tipo</label>
                <select id="type" value={form.type} onChange={handleTypeChange} required>
                  {TRANSACTION_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {formErrors.type && (
                  <span className="field-error">Tipo {formErrors.type[0]}</span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="category_id">Categoria</label>
                <select
                  id="category_id"
                  value={form.categoryId}
                  onChange={updateField("categoryId")}
                >
                  <option value="">Sem categoria</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                {formErrors.category_id && (
                  <span className="field-error">Categoria {formErrors.category_id[0]}</span>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="date">Data</label>
                <input
                  id="date"
                  type="date"
                  value={form.date}
                  onChange={updateField("date")}
                  required
                />
                {formErrors.date && (
                  <span className="field-error">Data {formErrors.date[0]}</span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="kind">Fluxo</label>
                <select id="kind" value={form.kind} onChange={updateField("kind")}>
                  {TRANSACTION_KIND_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {formErrors.kind && (
                  <span className="field-error">Fluxo {formErrors.kind[0]}</span>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="group">
                  {isIncome ? "Grupo (opcional)" : "Grupo"}
                </label>
                <select
                  id="group"
                  value={form.group}
                  onChange={updateField("group")}
                  required={!isIncome}
                >
                  {isIncome && <option value="">Sem grupo</option>}
                  {TRANSACTION_GROUP_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {formErrors.group && (
                  <span className="field-error">Grupo {formErrors.group[0]}</span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="recurrence">Recorrência</label>
                <select
                  id="recurrence"
                  value={form.recurrence}
                  onChange={updateField("recurrence")}
                >
                  {TRANSACTION_RECURRENCE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {formErrors.recurrence && (
                  <span className="field-error">Recorrência {formErrors.recurrence[0]}</span>
                )}
              </div>
            </div>

            {!editingId && (
              <div className="form-group">
                <label htmlFor="parcels">Parcelas</label>
                <input
                  id="parcels"
                  type="number"
                  min="1"
                  step="1"
                  value={form.parcels}
                  onChange={updateField("parcels")}
                />
                <span className="form-hint">
                  Informe 1 para lançamento único. Valores maiores criam as parcelas futuras.
                </span>
                {formErrors.parcels && (
                  <span className="field-error">Parcelas {formErrors.parcels[0]}</span>
                )}
              </div>
            )}

            <div className="form-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={closeForm}
                disabled={submitting}
              >
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? (
                  <Loader2 className="animate-spin" size={18} />
                ) : editingId ? (
                  "Salvar Transação"
                ) : (
                  "Criar Transação"
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="account-details-card">
        <div className="account-header-info">
          <div className="account-icon-large">
            <Receipt size={36} />
          </div>
          <div>
            <h1>Transações{account ? ` - ${account.name}` : ""}</h1>
            <div className="account-badges">
              <span className="account-type-badge">
                {onlyFuture ? "Somente futuras" : "Mês atual"}
              </span>
              {account && (
                <span className="account-type-badge">
                  Saldo: {formatCurrency(account.balance)}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="filter-bar">
          <button
            type="button"
            className={`btn-filter ${onlyFuture ? "" : "active"}`}
            onClick={() => setOnlyFuture(false)}
          >
            Mês atual
          </button>
          <button
            type="button"
            className={`btn-filter ${onlyFuture ? "active" : ""}`}
            onClick={() => setOnlyFuture(true)}
          >
            Somente futuras
          </button>
        </div>

        <div className="transactions-section">
          {loadingTransactions ? (
            <div className="no-transactions">
              <Loader2 className="animate-spin" size={32} />
              <p>Carregando transações...</p>
            </div>
          ) : transactions.length === 0 ? (
            <div className="no-transactions">
              <Receipt size={48} opacity={0.2} />
              <p>
                {onlyFuture
                  ? "Nenhuma transação futura registrada nesta conta."
                  : "Nenhuma transação registrada nesta conta no mês atual."}
              </p>
            </div>
          ) : (
            <ul className="transactions-list">
              {transactions.map((transaction) => {
                const isTransfer = transaction.type === "Transaction::Transference";
                const isInflow = transactionDirection(transaction) === "inflow";
                const tone = isTransfer ? "transfer" : isInflow ? "income" : "expense";
                const category = categoryName(transaction.category_id);
                const isAnticipating = !isTransfer && anticipatingId === transaction.id;

                return (
                  <li key={transaction.id} className="transaction-item">
                    <div className="transaction-main">
                      <div className="transaction-left">
                        <div className={`transaction-icon-badge ${tone}`}>
                          {isTransfer ? (
                            <ArrowLeftRight size={20} />
                          ) : isInflow ? (
                            <ArrowDownLeft size={20} />
                          ) : (
                            <ArrowUpRight size={20} />
                          )}
                        </div>
                        <div className="transaction-info">
                          <span className="transaction-description">
                            {transaction.title || "Transação"}
                          </span>
                          <div className="transaction-meta">
                            <span className="transaction-type">
                              {transactionTypeLabel(transaction.type, transaction.kind)}
                            </span>
                            {category && (
                              <span className="transaction-category">{category}</span>
                            )}
                            {transaction.group && (
                              <span className="transaction-category">
                                {transactionGroupLabel(transaction.group)}
                              </span>
                            )}
                            {transaction.date && (
                              <span className="transaction-date">
                                <Calendar size={14} />
                                {formatDate(transaction.date)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <span className={`transaction-amount ${tone}`}>
                        {isInflow ? "+" : "-"} {formatCurrency(transaction.amount)}
                      </span>
                    </div>

                    {!isTransfer && (
                      <div className="transaction-actions-row">
                        <button
                          type="button"
                          className="btn-secondary btn-transaction-action"
                          onClick={() => openEditForm(transaction)}
                        >
                          <Pencil size={16} />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          className="btn-secondary btn-transaction-action"
                          onClick={() =>
                            isAnticipating ? cancelAnticipate() : startAnticipate(transaction)
                          }
                        >
                          <CalendarClock size={16} />
                          <span>Antecipar</span>
                        </button>
                      </div>
                    )}

                    {isAnticipating && (
                      <div className="anticipate-panel">
                        <div className="form-group">
                          <label htmlFor={`anticipate-date-${transaction.id}`}>
                            Nova data da transação
                          </label>
                          <input
                            id={`anticipate-date-${transaction.id}`}
                            type="date"
                            value={anticipateDate}
                            onChange={(e) => setAnticipateDate(e.target.value)}
                          />
                        </div>
                        <div className="form-actions">
                          <button
                            type="button"
                            className="btn-secondary btn-transaction-action"
                            onClick={cancelAnticipate}
                            disabled={anticipateSubmitting}
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            className="btn-primary btn-transaction-action"
                            onClick={() => handleAnticipate(transaction)}
                            disabled={anticipateSubmitting}
                          >
                            {anticipateSubmitting ? (
                              <Loader2 className="animate-spin" size={16} />
                            ) : (
                              "Confirmar Antecipação"
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <style>{`
        .page-container {
          max-width: 900px;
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
        }

        .btn-back {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 8px 16px;
          font-size: 14px;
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

        .create-transaction-card {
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

        .create-transaction-card h2 {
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

        .form-hint {
          font-size: 13px;
          color: var(--text);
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

        .account-details-card {
          background-color: var(--bg);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 32px;
          display: flex;
          flex-direction: column;
          gap: 32px;
          text-align: left;
          box-shadow: var(--shadow);
        }

        .account-header-info {
          display: flex;
          align-items: center;
          gap: 20px;
        }

        .account-icon-large {
          width: 64px;
          height: 64px;
          border-radius: 16px;
          background-color: var(--accent-bg);
          color: var(--accent);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .account-header-info h1 {
          margin: 0 0 8px 0;
          font-size: 28px;
          color: var(--text-h);
        }

        .account-badges {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .account-type-badge {
          font-size: 14px;
          color: var(--text);
          text-transform: uppercase;
          letter-spacing: 0.5px;
          background-color: var(--social-bg);
          padding: 4px 10px;
          border-radius: 6px;
          border: 1px solid var(--border);
        }

        .filter-bar {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .btn-filter {
          background-color: transparent;
          color: var(--text);
          border: 1px solid var(--border);
          padding: 8px 16px;
          border-radius: 999px;
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          transition: background-color 0.2s, color 0.2s;
        }

        .btn-filter:hover {
          background-color: var(--social-bg);
          color: var(--text-h);
        }

        .btn-filter.active {
          background-color: var(--accent-bg);
          border-color: var(--accent-border);
          color: var(--accent);
        }

        .transactions-section {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .no-transactions {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 48px 24px;
          background-color: var(--code-bg);
          border-radius: 12px;
          border: 1px solid var(--border);
          color: var(--text);
          gap: 12px;
          text-align: center;
        }

        .transactions-list {
          list-style: none;
          padding: 0;
          margin: 0;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .transaction-item {
          display: flex;
          flex-direction: column;
          gap: 12px;
          padding: 16px;
          background-color: var(--code-bg);
          border-radius: 12px;
          border: 1px solid var(--border);
          transition: border-color 0.2s;
        }

        .transaction-item:hover {
          border-color: var(--accent-border);
        }

        .transaction-main {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
        }

        .transaction-left {
          display: flex;
          align-items: center;
          gap: 16px;
        }

        .transaction-icon-badge {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .transaction-icon-badge.income {
          background-color: rgba(34, 197, 94, 0.15);
          color: #22c55e;
        }

        .transaction-icon-badge.expense {
          background-color: rgba(239, 68, 68, 0.15);
          color: #ef4444;
        }

        .transaction-icon-badge.transfer {
          background-color: rgba(59, 130, 246, 0.15);
          color: #60a5fa;
        }

        .transaction-info {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .transaction-description {
          font-weight: 600;
          color: var(--text-h);
          font-size: 16px;
        }

        .transaction-meta {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
          font-size: 13px;
          color: var(--text);
        }

        .transaction-category {
          background-color: var(--social-bg);
          padding: 2px 8px;
          border-radius: 4px;
          border: 1px solid var(--border);
        }

        .transaction-date {
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .transaction-amount {
          font-weight: 600;
          font-size: 18px;
          font-family: var(--mono);
        }

        .transaction-amount.income {
          color: #22c55e;
        }

        .transaction-amount.expense {
          color: var(--text-h);
        }

        .transaction-amount.transfer {
          color: #60a5fa;
        }

        .transaction-actions-row {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .btn-transaction-action {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 12px;
          font-size: 14px;
        }

        .anticipate-panel {
          display: flex;
          flex-direction: column;
          gap: 12px;
          padding: 16px;
          border-radius: 12px;
          background-color: var(--bg);
          border: 1px dashed var(--accent-border);
        }

        .anticipate-panel .form-actions {
          margin-top: 0;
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

        @media (max-width: 768px) {
          .form-row {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
