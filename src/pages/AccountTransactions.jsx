import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../services/api";
import { Receipt, Loader2, ArrowLeft, ArrowUpRight, ArrowDownLeft, Calendar, Plus, X } from "lucide-react";

export default function AccountTransactions() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [account, setAccount] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Estados para o formulário de criação de transação
  const [isCreating, setIsCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [future, setFuture] = useState(false);
  const [parcels, setParcels] = useState("1");
  const [group, setGroup] = useState("");
  const [recurrence, setRecurrence] = useState("0");
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  useEffect(() => {
    let isMounted = true;

    async function fetchData() {
      try {
        setLoading(true);
        const [accountRes, transactionsRes, categoriesRes] = await Promise.all([
          api.get(`/api/v1/accounts/${id}`),
          api.get(`/api/v1/accounts/${id}/transactions`),
          api.get("/api/v1/categories").catch(() => ({ data: [] }))
        ]);

        if (!isMounted) return;

        // Parse account
        const accountData = accountRes.data;
        let rawAccount = accountData.account || accountData;
        if (rawAccount.attributes) {
          rawAccount = {
            id: rawAccount.attributes.id || rawAccount.id,
            ...rawAccount.attributes,
          };
        }
        setAccount(rawAccount);

        // Parse transactions
        const txData = transactionsRes.data;
        let rawTransactions = [];
        if (Array.isArray(txData)) {
          rawTransactions = txData;
        } else if (txData.transactions) {
          rawTransactions = txData.transactions;
        } else if (txData.data) {
          rawTransactions = txData.data;
        }

        const formattedTransactions = rawTransactions.map((item) => {
          if (item.attributes) {
            return {
              id: item.attributes.id || item.id,
              ...item.attributes,
            };
          }
          return item;
        });
        setTransactions(formattedTransactions);

        // Parse categories
        const catData = categoriesRes.data;
        let rawCategories = [];
        if (Array.isArray(catData)) {
          rawCategories = catData;
        } else if (catData.categories) {
          rawCategories = catData.categories;
        } else if (catData.data) {
          rawCategories = catData.data;
        }

        const formattedCategories = rawCategories.map((item) => {
          if (item.attributes) {
            return {
              id: item.attributes.id || item.id,
              ...item.attributes,
            };
          }
          return item;
        });
        setCategories(formattedCategories);

        setLoading(false);
      } catch (err) {
        if (!isMounted) return;
        setError("Erro ao carregar dados. Tente novamente mais tarde.");
        setLoading(false);
        console.error(err);
      }
    }

    fetchData();

    return () => {
      isMounted = false;
    };
  }, [id]);

  const handleCreateTransaction = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormErrors({});
    setError(null);

    try {
      const response = await api.post(`/api/v1/accounts/${id}/transactions`, {
        transaction: {
          title,
          category_id: categoryId ? parseInt(categoryId, 10) : null,
          amount: parseFloat(amount),
          type,
          date,
          future: Boolean(future),
          parcels: parcels ? parseInt(parcels, 10) : 1,
          group: group || null,
          recurrence: recurrence || null,
        },
      });

      const resData = response.data;
      let newTx = null;
      if (resData.transaction) {
        newTx = resData.transaction;
      } else if (resData.attributes) {
        newTx = {
          id: resData.attributes.id || resData.id,
          ...resData.attributes,
        };
      } else {
        newTx = resData;
      }

      if (newTx && newTx.attributes) {
        newTx = {
          id: newTx.attributes.id || newTx.id,
          ...newTx.attributes,
        };
      }

      setTransactions((prev) => [newTx, ...prev]);

      // Reset form
      setTitle("");
      setCategoryId("");
      setAmount("");
      setType("");
      setDate(new Date().toISOString().split("T")[0]);
      setFuture(false);
      setParcels("1");
      setGroup("");
      setRecurrence("");
      setIsCreating(false);
    } catch (err) {
      if (err.response && err.response.status === 422) {
        const errData = err.response.data.errors;
        if (Array.isArray(errData)) {
          setError(errData.join(", "));
        } else if (typeof errData === "object" && errData !== null) {
          setFormErrors(errData);
        } else {
          setError("Dados inválidos ao criar transação.");
        }
      } else {
        setError("Erro ao criar transação. Tente novamente.");
      }
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value || 0);
  };

  const formatDate = (dateString) => {
    if (!dateString) return "";
    try {
      const date = new Date(dateString);
      return new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(date);
    } catch {
      return dateString;
    }
  };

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
          <button className="btn-secondary btn-back" onClick={() => navigate(`/accounts/${id}`)}>
            <ArrowLeft size={18} />
            <span>Voltar para Detalhes da Conta</span>
          </button>
          <button
            className="btn-primary"
            onClick={() => setIsCreating(!isCreating)}
          >
            {isCreating ? <X size={18} /> : <Plus size={18} />}
            <span>{isCreating ? "Cancelar" : "Nova Transação"}</span>
          </button>
        </div>
      </header>

      {error && <div className="error-message">{error}</div>}

      {/* Formulário de Criação de Transação */}
      {isCreating && (
        <div className="create-transaction-card">
          <h2>Nova Transação</h2>
          <form onSubmit={handleCreateTransaction} className="create-form">
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="title">Título</label>
                <input
                  id="title"
                  type="text"
                  placeholder="Ex: Supermercado, Salário"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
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
                  step="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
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
                <select
                  id="type"
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  required
                >
                  <option value="" disabled>Selecione o tipo</option>
                  <option value="1">Despesa</option>
                  <option value="0">Receita</option>
                </select>
                {formErrors.type && (
                  <span className="field-error">Tipo {formErrors.type[0]}</span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="category_id">Categoria</label>
                <select
                  id="category_id"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">Selecione uma categoria (opcional)</option>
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
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
                {formErrors.date && (
                  <span className="field-error">Data {formErrors.date[0]}</span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="parcels">Parcelas</label>
                <input
                  id="parcels"
                  type="number"
                  min="1"
                  value={parcels}
                  onChange={(e) => setParcels(e.target.value)}
                />
                {formErrors.parcels && (
                  <span className="field-error">Parcelas {formErrors.parcels[0]}</span>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="group">Grupo</label>
                <select
                  id="group"
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                >
                  <option value="">Sem grupo (opcional)</option>
                  <option value="0">Custos fixos</option>
                  <option value="1">Conforto</option>
                  <option value="2">Metas</option>
                  <option value="3">Prazeres</option>
                  <option value="4">Liberdade financeira</option>
                  <option value="5">Conhecimento</option>
                </select>
                {formErrors.group && (
                  <span className="field-error">Grupo {formErrors.group[0]}</span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="recurrence">Recorrência</label>
                <select
                  id="recurrence"
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value)}
                >
                  <option value="0">Sem recorrência</option>
                  <option value="1">Recorrente</option>
                  <option value="2">Parcelado</option>
                </select>
              </div>
            </div>

            <div className="form-group checkbox-group">
              <label>
                <input
                  type="checkbox"
                  checked={future}
                  onChange={(e) => setFuture(e.target.checked)}
                />
                <span>Transação Futura</span>
              </label>
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setIsCreating(false)}
                disabled={submitting}
              >
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? <Loader2 className="animate-spin" size={18} /> : "Salvar Transação"}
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
            <span className="account-type-badge">Histórico de Movimentações</span>
          </div>
        </div>

        <div className="transactions-section">
          {transactions.length === 0 ? (
            <div className="no-transactions">
              <Receipt size={48} opacity={0.2} />
              <p>Nenhuma transação registrada nesta conta.</p>
            </div>
          ) : (
            <ul className="transactions-list">
              {transactions.map((tx, index) => {
                const amountVal = tx.amount !== undefined ? tx.amount : (tx.value || 0);
                const isIncome = tx.type === "Transaction::Income";
                return (
                  <li key={tx.id || index} className="transaction-item">
                    <div className="transaction-left">
                      <div className={`transaction-icon-badge ${isIncome ? 'income' : 'expense'}`}>
                        {isIncome ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}
                      </div>
                      <div className="transaction-info">
                        <span className="transaction-description">
                          {tx.title || tx.description || "Transação"}
                        </span>
                        <div className="transaction-meta">
                          {tx.category && <span className="transaction-category">{tx.category.name || tx.category}</span>}
                          {tx.date && (
                            <span className="transaction-date">
                              <Calendar size={14} />
                              {formatDate(tx.date)}
                            </span>
                          )}
                          {tx.parcels && tx.parcels > 1 && (
                            <span className="transaction-parcels">{tx.parcels} parcelas</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className={`transaction-amount ${isIncome ? 'income' : 'expense'}`}>
                      {isIncome ? "+" : ""} {formatCurrency(amountVal)}
                    </span>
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
          @media (max-width: 768px) {
            grid-template-columns: 1fr;
          }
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

        .checkbox-group label {
          display: flex;
          align-items: center;
          gap: 8px;
          cursor: pointer;
          font-weight: 500;
        }

        .checkbox-group input[type="checkbox"] {
          width: 18px;
          height: 18px;
          accent-color: var(--accent);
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
        }

        .account-header-info h1 {
          margin: 0 0 6px 0;
          font-size: 28px;
          color: var(--text-h);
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
          justify-content: space-between;
          align-items: center;
          padding: 16px;
          background-color: var(--code-bg);
          border-radius: 12px;
          border: 1px solid var(--border);
          transition: border-color 0.2s;
        }

        .transaction-item:hover {
          border-color: var(--accent-border);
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
        }

        .transaction-icon-badge.income {
          background-color: rgba(34, 197, 94, 0.15);
          color: #22c55e;
        }

        .transaction-icon-badge.expense {
          background-color: rgba(239, 68, 68, 0.15);
          color: #ef4444;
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

        .transaction-parcels {
          background-color: var(--social-bg);
          padding: 2px 8px;
          border-radius: 4px;
          border: 1px solid var(--border);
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
      `}</style>
    </div>
  );
}
