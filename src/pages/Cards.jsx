import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CreditCard,
  Loader2,
  Plus,
  X,
  Trash2,
  Receipt,
  CheckCircle2,
  Pencil,
} from "lucide-react";
import { createCard, updateCard, deleteCard, cardInvoiceTotal } from "../services/cards";
import { getCardsReference } from "../services/referenceData";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";
import { useAsyncData } from "../hooks/useAsyncData";
import { formatCurrency } from "../utils/format";

export default function Cards() {
  const navigate = useNavigate();

  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const {
    data: cards,
    setData: setCards,
    loading,
    reload: loadCards,
  } = useAsyncData(getCardsReference, {
    initialData: [],
    fallbackMessage: "Erro ao carregar cartões. Tente novamente mais tarde.",
    onError: setError,
  });

  const handleApiError = useApiErrorHandler(setError);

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

  // Exclusão (carregamento por item)
  const [deletingId, setDeletingId] = useState(null);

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
    setFormErrors({});
  };

  const handleCreateCard = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormErrors({});
    setError(null);
    setSuccess(null);

    try {
      const created = await createCard({ name: name.trim() });

      if (created) {
        setCards((prev) =>
          [...prev, created].sort((a, b) => String(a.name).localeCompare(String(b.name)))
        );
      } else {
        await loadCards();
      }

      setSuccess(`Cartão "${created?.name || name}" criado com sucesso.`);
      closeCreateForm();
    } catch (err) {
      handleFormError(err, setFormErrors, "Erro ao criar cartão. Tente novamente.");
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const startEditing = (card) => {
    setEditingId(card.id);
    setEditName(card.name);
    setEditFormErrors({});
    setError(null);
    setSuccess(null);
  };

  const handleUpdateCard = async (e, cardId) => {
    e.preventDefault();
    setEditSubmitting(true);
    setEditFormErrors({});
    setError(null);
    setSuccess(null);

    try {
      const updated = await updateCard(cardId, { name: editName.trim() });

      setCards((prev) =>
        prev.map((card) => (card.id === cardId ? { ...card, ...(updated || {}) } : card))
      );
      setEditingId(null);
      setSuccess("Cartão atualizado com sucesso.");
    } catch (err) {
      handleFormError(err, setEditFormErrors, "Erro ao atualizar cartão. Tente novamente.");
      console.error(err);
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleDeleteCard = async (card) => {
    const confirmed = window.confirm(
      `Deseja realmente excluir o cartão "${card.name}"?`
    );
    if (!confirmed) return;

    setDeletingId(card.id);
    setError(null);
    setSuccess(null);

    try {
      await deleteCard(card.id);
      setCards((prev) => prev.filter((item) => item.id !== card.id));
      setSuccess(`Cartão "${card.name}" excluído com sucesso.`);
    } catch (err) {
      handleApiError(err, "Erro ao excluir cartão. Tente novamente.");
      console.error(err);
    } finally {
      setDeletingId(null);
    }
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
            <p>Gerencie seus cartões de crédito, faturas e despesas.</p>
          </div>
          <button
            className="btn-primary"
            onClick={() => (isCreating ? closeCreateForm() : setIsCreating(true))}
          >
            {isCreating ? <X size={18} /> : <Plus size={18} />}
            <span>{isCreating ? "Cancelar" : "Criar Cartão"}</span>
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
                onClick={closeCreateForm}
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
        {cards.map((card) => {
          const isEditing = editingId === card.id;
          const balance = Number(card.balance) || 0;
          const invoiceTotal = cardInvoiceTotal(card);

          return (
            <div
              key={card.id}
              className={`card-item ${isEditing ? "" : "clickable-card"}`}
              onClick={() => {
                if (!isEditing) {
                  navigate(`/cards/${card.id}`);
                }
              }}
            >

              {isEditing ? (
                <form
                  onSubmit={(e) => handleUpdateCard(e, card.id)}
                  className="edit-form"
                  onClick={(e) => e.stopPropagation()}
                >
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
                    <div className="card-header-actions">
                      <button
                        className="btn-secondary btn-card-action btn-edit-card"
                        onClick={(e) => {
                          e.stopPropagation();
                          startEditing(card);
                        }}
                        title="Editar Cartão"
                        aria-label="Editar Cartão"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        className="btn-secondary btn-card-action btn-delete-card"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCard(card);
                        }}
                        disabled={deletingId === card.id}
                        title="Excluir Cartão"
                        aria-label="Excluir Cartão"
                      >
                        {deletingId === card.id ? (
                          <Loader2 className="animate-spin" size={16} />
                        ) : (
                          <Trash2 size={16} />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="card-balance">
                    <div className="card-balance-main">
                      <span className="balance-label">Fatura Atual</span>
                      <span className={`balance-amount ${invoiceTotal < 0 ? "negative" : ""}`}>
                        {formatCurrency(invoiceTotal)}
                      </span>
                    </div>
                    <div className="balance-subrow">
                      <span className="balance-label">Limite Utilizado</span>
                      <span className={`balance-limit ${balance < 0 ? "negative" : ""}`}>
                        {formatCurrency(balance)}
                      </span>
                    </div>
                  </div>

                  <div className="card-actions">
                    <button
                      className="btn-secondary btn-card-action"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/accounts/${card.id}/transactions`);
                      }}
                      title="Ver Transações do Cartão"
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

        .card-item.clickable-card {
          cursor: pointer;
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

        .card-header-actions {
          display: flex;
          align-items: center;
          gap: 8px;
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
          flex-shrink: 0;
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
          gap: 12px;
          padding-top: 16px;
          border-top: 1px solid var(--border);
        }

        .card-balance-main {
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

        .balance-limit {
          font-family: var(--mono);
          font-size: 16px;
          font-weight: 600;
          color: var(--text-h);
        }

        .balance-limit.negative {
          color: #ff3b3b;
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

        .card-actions {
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

        .btn-delete-card {
          color: #ff3b3b;
          border-color: rgba(255, 59, 59, 0.4);
        }

        .btn-delete-card:hover {
          background-color: rgba(255, 59, 59, 0.1);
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

