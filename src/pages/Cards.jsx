import { useState, useEffect } from "react";
import api from "../services/api";
import { CreditCard, Loader2, Plus, X } from "lucide-react";

export default function Cards() {
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Estados para o formulário de criação
  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  // Estados para edição
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editFormErrors, setEditFormErrors] = useState({});

  useEffect(() => {
    fetchCards();
  }, []);

  async function fetchCards() {
    try {
      setLoading(true);
      setError(null);
      const response = await api.get("/api/v1/cards");
      const data = response.data;
      
      let rawCards = [];
      if (Array.isArray(data)) {
        rawCards = data;
      } else if (data.cards) {
        rawCards = data.cards;
      }

      const formattedCards = rawCards.map((item) => {
        if (item.attributes) {
          return {
            id: item.attributes.id || item.id,
            ...item.attributes,
          };
        }
        return item;
      });

      setCards(formattedCards);
    } catch (err) {
      setError("Erro ao carregar cartões. Tente novamente mais tarde.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  const handleCreateCard = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormErrors({});
    setError(null);

    try {
      const response = await api.post("/api/v1/cards", {
        card: {
          name,
          type: "Account::Card",
        },
      });

      const resData = response.data;
      let newCard = null;
      if (resData.card) {
        newCard = resData.card;
      } else if (resData.attributes) {
        newCard = {
          id: resData.attributes.id || resData.id,
          ...resData.attributes,
        };
      } else {
        newCard = resData;
      }

      if (newCard.attributes) {
        newCard = {
          id: newCard.attributes.id || newCard.id,
          ...newCard.attributes,
        };
      }

      setCards((prev) => [newCard, ...prev]);
      setName("");
      setIsCreating(false);
    } catch (err) {
      if (err.response && err.response.status === 422) {
        const errData = err.response.data.errors;
        if (Array.isArray(errData)) {
          setError(errData.join(", "));
        } else if (typeof errData === "object" && errData !== null) {
          setFormErrors(errData);
          if (errData.base) {
            setError(Array.isArray(errData.base) ? errData.base.join(", ") : errData.base);
          } else {
            setError("Erro de validação ao salvar cartão.");
          }
        } else {
          setError("Erro ao salvar cartão.");
        }
      } else {
        setError("Erro ao criar cartão. Tente novamente.");
      }
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateCard = async (e, cardId) => {
    e.preventDefault();
    setEditSubmitting(true);
    setEditFormErrors({});
    setError(null);

    try {
      const response = await api.put(`/api/v1/cards/${cardId}`, {
        id: cardId,
        name: editName,
        type: "Account::Card",
        card: {
          id: cardId,
          name: editName,
          type: "Account::Card",
        },
      });

      const resData = response.data;
      let updatedCard = null;
      if (resData.card) {
        updatedCard = resData.card;
      } else if (resData.attributes) {
        updatedCard = {
          id: resData.attributes.id || resData.id,
          ...resData.attributes,
        };
      } else {
        updatedCard = resData;
      }

      if (updatedCard.attributes) {
        updatedCard = {
          id: updatedCard.attributes.id || updatedCard.id,
          ...updatedCard.attributes,
        };
      }

      setCards((prev) =>
        prev.map((card) => (card.id === cardId ? { ...card, ...updatedCard } : card))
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
            setError("Erro de validação ao atualizar cartão.");
          }
        } else {
          setError("Erro ao atualizar cartão.");
        }
      } else {
        setError("Erro ao atualizar cartão. Tente novamente.");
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

  if (loading && cards.length === 0) {
    return (
      <div className="center-container">
        <Loader2 className="animate-spin" size={48} />
        <p>Carregando cartões...</p>
      </div>
    );
  }

  return (
    <div className="page-container">
      <header className="page-header">
        <div className="header-content">
          <div>
            <h1>Meus Cartões</h1>
            <p>Gerencie seus cartões de crédito e limites.</p>
          </div>
          <button
            className="btn-primary"
            onClick={() => setIsCreating(!isCreating)}
          >
            {isCreating ? <X size={18} /> : <Plus size={18} />}
            <span>{isCreating ? "Cancelar" : "Criar Cartão"}</span>
          </button>
        </div>
      </header>

      {error && <div className="error-message">{error}</div>}

      {isCreating && (
        <div className="create-card-card">
          <h2>Novo Cartão</h2>
          <form onSubmit={handleCreateCard} className="create-form">
            <div className="form-group">
              <label htmlFor="name">Nome do Cartão</label>
              <input
                id="name"
                type="text"
                placeholder="Ex: Nubank Ultravioleta, Visa Infinite"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              {formErrors.name && (
                <span className="field-error">Nome {formErrors.name[0]}</span>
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
                {submitting ? <Loader2 className="animate-spin" size={18} /> : "Salvar Cartão"}
              </button>
            </div>
          </form>
        </div>
      )}

      {!loading && cards.length === 0 && !error && !isCreating && (
        <div className="empty-state">
          <CreditCard size={64} opacity={0.2} />
          <p>Você ainda não possui cartões cadastrados.</p>
        </div>
      )}

      <div className="cards-grid">
        {cards.map((card) => (
          <div key={card.id} className="card-item">
            {editingId === card.id ? (
              <form onSubmit={(e) => handleUpdateCard(e, card.id)} className="edit-form">
                <h3>Editar Cartão</h3>
                <div className="form-group">
                  <label htmlFor={`edit-name-${card.id}`}>Nome do Cartão</label>
                  <input
                    id={`edit-name-${card.id}`}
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
                <div className="card-top">
                  <div className="card-info">
                    <div className="card-icon">
                      <CreditCard size={24} />
                    </div>
                    <div>
                      <h3 className="card-name">{card.name}</h3>
                      <span className="card-type">Cartão de Crédito</span>
                    </div>
                  </div>
                  <button
                    className="btn-secondary btn-edit-card"
                    onClick={() => {
                      setEditingId(card.id);
                      setEditName(card.name);
                      setEditFormErrors({});
                    }}
                    title="Editar Cartão"
                  >
                    Editar
                  </button>
                </div>
                {card.balance !== undefined && (
                  <div className="card-balance">
                    <span className="balance-label">Fatura Atual</span>
                    <span className={`balance-amount ${card.balance < 0 ? 'negative' : ''}`}>
                      {formatCurrency(card.balance)}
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

        .create-card-card {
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

        .create-card-card h2 {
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

        .cards-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
          gap: 24px;
        }

        .card-item {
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

        .card-item:hover {
          transform: translateY(-4px);
          box-shadow: var(--shadow);
          border-color: var(--accent-border);
        }

        .card-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
        }

        .btn-edit-card {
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

        .card-info {
          display: flex;
          align-items: center;
          gap: 16px;
        }

        .card-icon {
          width: 48px;
          height: 48px;
          border-radius: 12px;
          background-color: var(--accent-bg);
          color: var(--accent);
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .card-name {
          margin: 0;
          font-size: 20px;
          color: var(--text-h);
        }

        .card-type {
          font-size: 14px;
          color: var(--text);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .card-balance {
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
          .cards-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
