import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import { Landmark, Loader2, Plus, X } from "lucide-react";

export default function Accounts() {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Estados para o formulário de criação
  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState("Account::Savings");
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  // Estados para edição
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editType, setEditType] = useState("Account::Savings");
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editFormErrors, setEditFormErrors] = useState({});

  useEffect(() => {
    fetchAccounts();
  }, []);

  async function fetchAccounts() {
    try {
      setLoading(true);
      const response = await api.get("/api/v1/accounts");
      const data = response.data;
      
      let rawAccounts = [];
      if (Array.isArray(data)) {
        rawAccounts = data;
      } else if (data.accounts) {
        rawAccounts = data.accounts;
      }

      const formattedAccounts = rawAccounts.map((item) => {
        if (item.attributes) {
          return {
            id: item.attributes.id || item.id,
            ...item.attributes,
          };
        }
        return item;
      });

      setAccounts(formattedAccounts);
    } catch (err) {
      setError("Erro ao carregar contas. Tente novamente mais tarde.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormErrors({});

    try {
      const response = await api.post("/api/v1/accounts", {
        account: {
          name,
          type,
        },
      });

      const resData = response.data;
      let newAccount = null;
      if (resData.account) {
        newAccount = resData.account;
      } else if (resData.attributes) {
        newAccount = {
          id: resData.attributes.id || resData.id,
          ...resData.attributes,
        };
      } else {
        newAccount = resData;
      }

      setAccounts((prev) => [newAccount, ...prev]);
      setName("");
      setType("Account::Savings");
      setIsCreating(false);
    } catch (err) {
      if (err.response && err.response.status === 422) {
        setFormErrors(err.response.data.errors || {});
      } else {
        setError("Erro ao criar conta. Tente novamente.");
      }
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateAccount = async (e, accountId) => {
    e.preventDefault();
    setEditSubmitting(true);
    setEditFormErrors({});

    try {
      const response = await api.put(`/api/v1/accounts/${accountId}`, {
        id: accountId,
        name: editName,
        type: editType,
        account: {
          id: accountId,
          name: editName,
          type: editType,
        },
      });

      const resData = response.data;
      let updatedAccount = null;
      if (resData.account) {
        updatedAccount = resData.account;
      } else if (resData.attributes) {
        updatedAccount = {
          id: resData.attributes.id || resData.id,
          ...resData.attributes,
        };
      } else {
        updatedAccount = resData;
      }

      if (updatedAccount.attributes) {
        updatedAccount = {
          id: updatedAccount.attributes.id || updatedAccount.id,
          ...updatedAccount.attributes,
        };
      }

      setAccounts((prev) =>
        prev.map((acc) => (acc.id === accountId ? { ...acc, ...updatedAccount } : acc))
      );
      setEditingId(null);
    } catch (err) {
      if (err.response && err.response.status === 422) {
        setEditFormErrors(err.response.data.errors || {});
      } else {
        setError("Erro ao atualizar conta. Tente novamente.");
      }
      console.error(err);
    } finally {
      setEditSubmitting(false);
    }
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const getAccountTypeLabel = (typeValue) => {
    const types = {
      "Account::Savings": "Poupança",
      "Account::Broker": "Investimentos",
      "Account::Card": "Cartão de Crédito",
    };
    return types[typeValue] || typeValue;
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
            <p>Gerencie suas contas e saldos.</p>
          </div>
          <button
            className="btn-primary"
            onClick={() => setIsCreating(!isCreating)}
          >
            {isCreating ? <X size={18} /> : <Plus size={18} />}
            <span>{isCreating ? "Cancelar" : "Criar Conta"}</span>
          </button>
        </div>
      </header>

      {error && <div className="error-message">{error}</div>}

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
                <option value="Account::Savings">Poupança</option>
                <option value="Account::Broker">Investimentos</option>
              </select>
              {formErrors.type && (
                <span className="field-error">Tipo {formErrors.type[0]}</span>
              )}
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

      <div className="accounts-grid">
        {accounts.map((account) => (
          <div
            key={account.id}
            className={`account-card ${editingId !== account.id ? 'clickable-card' : ''}`}
            onClick={() => {
              if (editingId !== account.id) {
                navigate(`/accounts/${account.id}`);
              }
            }}
          >
            {editingId === account.id ? (
              <form onSubmit={(e) => handleUpdateAccount(e, account.id)} className="edit-form" onClick={(e) => e.stopPropagation()}>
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
                    <option value="Account::Savings">Poupança</option>
                    <option value="Account::Broker">Investimentos</option>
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
                      <span className="account-type">{getAccountTypeLabel(account.type)}</span>
                    </div>
                  </div>
                  <button
                    className="btn-secondary btn-edit-account"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingId(account.id);
                      setEditName(account.name);
                      setEditType(account.type);
                      setEditFormErrors({});
                    }}
                    title="Editar Conta"
                  >
                    Editar
                  </button>
                </div>
                <div className="account-balance">
                  <span className="balance-label">Saldo Atual</span>
                  <span className={`balance-amount ${account.balance < 0 ? 'negative' : ''}`}>
                    {formatCurrency(account.balance)}
                  </span>
                </div>
              </>
            )}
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
          gap: 4px;
          padding-top: 16px;
          border-top: 1px solid var(--border);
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

        .balance-amount.negative {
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
