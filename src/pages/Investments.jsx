import { useState, useEffect } from "react";
import api from "../services/api";
import { TrendingUp, Loader2 } from "lucide-react";

export default function Investments() {
  const [investments, setInvestments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Estados para edição
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editFormErrors, setEditFormErrors] = useState({});

  useEffect(() => {
    async function fetchInvestments() {
      try {
        setLoading(true);
        setError(null);
        const response = await api.get("/api/v1/investments");
        const data = response.data;
        
        let rawInvestments = [];
        if (Array.isArray(data)) {
          rawInvestments = data;
        } else if (data.investments) {
          rawInvestments = data.investments;
        }

        const formattedInvestments = rawInvestments.map((item) => {
          if (item.attributes) {
            return {
              id: item.attributes.id || item.id,
              ...item.attributes,
            };
          }
          return item;
        });

        setInvestments(formattedInvestments);
      } catch (err) {
        setError("Erro ao carregar investimentos. Tente novamente mais tarde.");
        console.error(err);
      } finally {
        setLoading(false);
      }
    }

    fetchInvestments();
  }, []);

  const handleUpdateInvestment = async (e, investmentId) => {
    e.preventDefault();
    setEditSubmitting(true);
    setEditFormErrors({});
    setError(null);

    try {
      const response = await api.put(`/api/v1/investments/${investmentId}`, {
        id: investmentId,
        name: editName,
        investment: {
          id: investmentId,
          name: editName,
        },
      });

      const resData = response.data;
      let updatedInvestment = null;
      if (resData.investment) {
        updatedInvestment = resData.investment;
      } else if (resData.attributes) {
        updatedInvestment = {
          id: resData.attributes.id || resData.id,
          ...resData.attributes,
        };
      } else {
        updatedInvestment = resData;
      }

      if (updatedInvestment.attributes) {
        updatedInvestment = {
          id: updatedInvestment.attributes.id || updatedInvestment.id,
          ...updatedInvestment.attributes,
        };
      }

      setInvestments((prev) =>
        prev.map((inv) => (inv.id === investmentId ? { ...inv, ...updatedInvestment } : inv))
      );
      setEditingId(null);
    } catch (err) {
      if (err.response && err.response.status === 422) {
        const errData = err.response.data.errors;
        if (Array.isArray(errData)) {
          setError(errData.join(", "));
        } else if (typeof errData === "object" && errData !== null) {
          setEditFormErrors(errData);
          if (errData.base) {
            setError(Array.isArray(errData.base) ? errData.base.join(", ") : errData.base);
          } else {
            setError("Erro de validação ao atualizar investimento.");
          }
        } else {
          setError("Erro ao atualizar investimento.");
        }
      } else {
        setError("Erro ao atualizar investimento. Tente novamente.");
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
    }).format(value || 0);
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
            <p>Acompanhe sua carteira e rendimentos.</p>
          </div>
        </div>
      </header>

      {error && <div className="error-message">{error}</div>}

      {!loading && investments.length === 0 && !error && (
        <div className="empty-state">
          <TrendingUp size={64} opacity={0.2} />
          <p>Você ainda não possui investimentos cadastrados.</p>
        </div>
      )}

      <div className="investments-grid">
        {investments.map((investment) => (
          <div key={investment.id} className="investment-item">
            {editingId === investment.id ? (
              <form onSubmit={(e) => handleUpdateInvestment(e, investment.id)} className="edit-form">
                <h3>Editar Investimento</h3>
                <div className="form-group">
                  <label htmlFor={`edit-name-${investment.id}`}>Nome do Investimento</label>
                  <input
                    id={`edit-name-${investment.id}`}
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                  />
                  {editFormErrors.name && (
                    <span className="field-error">Nome {editFormErrors.name[0]}</span>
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
                <div className="investment-top">
                  <div className="investment-info">
                    <div className="investment-icon">
                      <TrendingUp size={24} />
                    </div>
                    <div>
                      <h3 className="investment-name">{investment.name}</h3>
                      <span className="investment-type">{investment.bucket || investment.type || "Investimento"}</span>
                    </div>
                  </div>
                  <button
                    className="btn-secondary btn-edit-investment"
                    onClick={() => {
                      setEditingId(investment.id);
                      setEditName(investment.name);
                      setEditFormErrors({});
                    }}
                    title="Editar Investimento"
                  >
                    Editar
                  </button>
                </div>
                {(investment.current_amount !== undefined || investment.balance !== undefined) && (
                  <div className="investment-balance">
                    <span className="balance-label">Valor Atual</span>
                    <span className={`balance-amount ${(investment.current_amount || investment.balance) < 0 ? 'negative' : ''}`}>
                      {formatCurrency(investment.current_amount !== undefined ? investment.current_amount : investment.balance)}
                    </span>
                  </div>
                )}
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

        .form-group input {
          padding: 12px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background-color: var(--code-bg);
          color: var(--text-h);
          font-size: 16px;
          outline: none;
          transition: border-color 0.2s;
        }

        .form-group input:focus {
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

        .btn-edit-investment {
          padding: 6px 12px;
          font-size: 14px;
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
          gap: 24px;
          transition: transform 0.2s, box-shadow 0.2s;
          text-align: left;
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
        }

        .investment-name {
          margin: 0;
          font-size: 20px;
          color: var(--text-h);
        }

        .investment-type {
          font-size: 14px;
          color: var(--text);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .investment-balance {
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
          .investments-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
