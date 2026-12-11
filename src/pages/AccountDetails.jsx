import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../services/api";
import { Landmark, Loader2, ArrowLeft, PieChart, Receipt } from "lucide-react";

export default function AccountDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [account, setAccount] = useState(null);
  const [expensesByCategory, setExpensesByCategory] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;

    // Se já tivermos dados e o ID mudar, resetamos o estado de carregamento
    // No entanto, como o loading começa como true, só precisamos disparar a busca.
    
    api.get(`/api/v1/accounts/${id}`)
      .then((response) => {
        if (!isMounted) return;
        const data = response.data;

        let rawAccount = data.account || data;
        if (rawAccount.attributes) {
          rawAccount = {
            id: rawAccount.attributes.id || rawAccount.id,
            ...rawAccount.attributes,
          };
        }

        setAccount(rawAccount);
        setExpensesByCategory(data.expenses_by_category || data.account_expenses || {});
        setLoading(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        setError("Erro ao carregar detalhes da conta. Tente novamente mais tarde.");
        setLoading(false);
        console.error(err);
      });

    return () => {
      isMounted = false;
    };
  }, [id]);

  const formatCurrency = (value) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value || 0);
  };

  const getAccountTypeLabel = (typeValue) => {
    const types = {
      "Account::Savings": "Poupança",
      "Account::Broker": "Investimentos",
      "Account::Card": "Cartão de Crédito",
    };
    return types[typeValue] || typeValue;
  };

  if (loading && !account) {
    return (
      <div className="center-container">
        <Loader2 className="animate-spin" size={48} />
        <p>Carregando detalhes da conta...</p>
      </div>
    );
  }

  return (
    <div className="page-container">
      <header className="page-header">
        <div className="header-content">
          <button className="btn-secondary btn-back" onClick={() => navigate("/accounts")}>
            <ArrowLeft size={18} />
            <span>Voltar para Contas</span>
          </button>
          <button className="btn-primary btn-transactions" onClick={() => navigate(`/accounts/${id}/transactions`)}>
            <Receipt size={18} />
            <span>Ver Transações</span>
          </button>
        </div>
      </header>

      {error && <div className="error-message">{error}</div>}

      {account && (
        <div className="account-details-card">
          <div className="account-header-info">
            <div className="account-icon-large">
              <Landmark size={36} />
            </div>
            <div>
              <h1>{account.name}</h1>
              <span className="account-type-badge">{getAccountTypeLabel(account.type)}</span>
            </div>
          </div>

          <div className="account-balance-section">
            <span className="balance-label">Saldo Atual</span>
            <span className={`balance-amount ${account.balance < 0 ? 'negative' : ''}`}>
              {formatCurrency(account.balance)}
            </span>
          </div>

          <div className="expenses-section">
            <h2>
              <PieChart size={20} />
              <span>Despesas por Categoria</span>
            </h2>
            {Object.keys(expensesByCategory).length === 0 ? (
              <p className="no-expenses">Nenhuma despesa registrada nesta conta.</p>
            ) : (
              <ul className="expenses-list">
                {Object.entries(expensesByCategory).map(([category, amount]) => (
                  <li key={category} className="expense-item">
                    <span className="expense-category">{category}</span>
                    <span className="expense-amount">{formatCurrency(amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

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

        .account-balance-section {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 24px;
          background-color: var(--code-bg);
          border-radius: 12px;
          border: 1px solid var(--border);
        }

        .balance-label {
          font-size: 14px;
          color: var(--text);
        }

        .balance-amount {
          font-size: 32px;
          font-weight: 700;
          color: var(--text-h);
          font-family: var(--mono);
        }

        .balance-amount.negative {
          color: #ff3b3b;
        }

        .expenses-section {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .expenses-section h2 {
          display: flex;
          align-items: center;
          gap: 8px;
          margin: 0;
          font-size: 20px;
          color: var(--text-h);
        }

        .no-expenses {
          color: var(--text);
          font-style: italic;
          margin: 0;
        }

        .expenses-list {
          list-style: none;
          padding: 0;
          margin: 0;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .expense-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 12px 16px;
          background-color: var(--code-bg);
          border-radius: 8px;
          border: 1px solid var(--border);
        }

        .expense-category {
          font-weight: 500;
          color: var(--text-h);
        }

        .expense-amount {
          font-weight: 600;
          font-family: var(--mono);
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
