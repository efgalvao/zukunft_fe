import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { HandCoins, Loader2, Plus, X, Trash2, CheckCircle2, Eye } from "lucide-react";
import {
  getFinancings,
  createFinancing,
  updateFinancing,
  deleteFinancing,
  financingProgress,
} from "../services/financings";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";
import { useAsyncData } from "../hooks/useAsyncData";
import { formatCurrency, formatPercentage } from "../utils/format";

const EMPTY_FORM = { name: "", borrowed_value: "", installments: "" };

function formatInstallments(value) {
  const installments = Number(value);
  if (!Number.isFinite(installments)) return "—";
  return `${installments} ${installments === 1 ? "parcela" : "parcelas"}`;
}

/**
 * Largura da barra de progresso: `progress_percentage` pode passar de 100 e o
 * clamp é apenas visual (o percentual exibido é o do backend).
 */
function clampPercentage(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(100, Math.max(0, parsed));
}

export default function Financings() {
  const navigate = useNavigate();

  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const {
    data: financings,
    setData: setFinancings,
    loading,
    reload: loadFinancings,
  } = useAsyncData(getFinancings, {
    initialData: [],
    fallbackMessage: "Erro ao carregar financiamentos. Tente novamente mais tarde.",
    onError: setError,
  });

  const handleApiError = useApiErrorHandler(setError);

  // Estados para o formulário de criação
  const [isCreating, setIsCreating] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  // Estados para edição
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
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
    setForm(EMPTY_FORM);
    setFormErrors({});
  };

  const updateField = (setter, setFieldErrors, field) => (e) => {
    const { value } = e.target;
    setter((prev) => ({ ...prev, [field]: value }));
    setFieldErrors({});
  };

  const handleCreateFinancing = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormErrors({});
    setError(null);
    setSuccess(null);

    try {
      const created = await createFinancing({
        name: form.name.trim(),
        borrowed_value: form.borrowed_value,
        installments: form.installments,
      });

      if (created) {
        setFinancings((prev) => [...prev, created]);
      } else {
        await loadFinancings();
      }

      setSuccess(`Financiamento "${created?.name || form.name}" criado com sucesso.`);
      closeCreateForm();
    } catch (err) {
      handleFormError(err, setFormErrors, "Erro ao criar financiamento. Tente novamente.");
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const startEditing = (financing) => {
    setEditingId(financing.id);
    setEditForm({
      name: financing.name ?? "",
      borrowed_value: financing.borrowed_value ?? "",
      installments: String(financing.installments ?? ""),
    });
    setEditFormErrors({});
    setError(null);
    setSuccess(null);
  };

  const handleUpdateFinancing = async (e, financingId) => {
    e.preventDefault();
    setEditSubmitting(true);
    setEditFormErrors({});
    setError(null);
    setSuccess(null);

    try {
      const updated = await updateFinancing(financingId, {
        name: editForm.name.trim(),
        borrowed_value: editForm.borrowed_value,
        installments: editForm.installments,
      });

      setFinancings((prev) =>
        prev.map((financing) =>
          financing.id === financingId ? { ...financing, ...(updated || {}) } : financing
        )
      );
      setEditingId(null);
      setSuccess("Financiamento atualizado com sucesso.");
    } catch (err) {
      handleFormError(err, setEditFormErrors, "Erro ao atualizar financiamento. Tente novamente.");
      console.error(err);
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleDeleteFinancing = async (financing) => {
    const confirmed = window.confirm(
      `Deseja realmente excluir o financiamento "${financing.name}"? Todos os pagamentos vinculados também serão removidos.`
    );
    if (!confirmed) return;

    setDeletingId(financing.id);
    setError(null);
    setSuccess(null);

    try {
      await deleteFinancing(financing.id);
      setFinancings((prev) => prev.filter((item) => item.id !== financing.id));
      setSuccess(`Financiamento "${financing.name}" excluído com sucesso.`);
    } catch (err) {
      handleApiError(err, "Erro ao excluir financiamento. Tente novamente.");
      console.error(err);
    } finally {
      setDeletingId(null);
    }
  };

  if (loading && financings.length === 0) {
    return (
      <div className="center-container">
        <Loader2 className="animate-spin" size={48} />
        <p>Carregando financiamentos...</p>
      </div>
    );
  }

  return (
    <div className="page-container">
      <header className="page-header">
        <div className="header-content">
          <div>
            <h1>Meus Financiamentos</h1>
            <p>Acompanhe seus financiamentos e registre os pagamentos.</p>
          </div>
          <button
            className="btn-primary"
            onClick={() => (isCreating ? closeCreateForm() : setIsCreating(true))}
          >
            {isCreating ? <X size={18} /> : <Plus size={18} />}
            <span>{isCreating ? "Cancelar" : "Criar Financiamento"}</span>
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
        <div className="create-financing-card">
          <h2>Novo Financiamento</h2>
          <form onSubmit={handleCreateFinancing} className="create-form">
            <div className="form-group">
              <label htmlFor="name">Nome do Financiamento</label>
              <input
                id="name"
                type="text"
                placeholder="Ex: Financiamento da casa"
                value={form.name}
                onChange={updateField(setForm, setFormErrors, "name")}
                required
              />
              {formErrors.name && (
                <span className="field-error">Nome {formErrors.name[0]}</span>
              )}
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="borrowed_value">Valor financiado (R$)</label>
                <input
                  id="borrowed_value"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={form.borrowed_value}
                  onChange={updateField(setForm, setFormErrors, "borrowed_value")}
                />
                {formErrors.borrowed_value && (
                  <span className="field-error">{formErrors.borrowed_value[0]}</span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="installments">Parcelas</label>
                <input
                  id="installments"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Ex: 240"
                  value={form.installments}
                  onChange={updateField(setForm, setFormErrors, "installments")}
                  required
                />
                {formErrors.installments && (
                  <span className="field-error">{formErrors.installments[0]}</span>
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
                {submitting ? <Loader2 className="animate-spin" size={18} /> : "Salvar Financiamento"}
              </button>
            </div>
          </form>
        </div>
      )}

      {!loading && financings.length === 0 && !error && !isCreating && (
        <div className="empty-state">
          <HandCoins size={64} opacity={0.2} />
          <p>Você ainda não possui financiamentos cadastrados.</p>
        </div>
      )}

      <div className="financings-grid">
        {financings.map((financing) => {
          const isEditing = editingId === financing.id;
          // Agregados do § 6.1 (`paid_total`/`remaining_total`/`progress_percentage`).
          const progress = financingProgress(financing);

          return (
            <div
              key={financing.id}
              className={`financing-item ${isEditing ? "" : "clickable-card"}`}
              onClick={() => {
                if (!isEditing) {
                  navigate(`/financings/${financing.id}`);
                }
              }}
            >
              {isEditing ? (
                <form
                  onSubmit={(e) => handleUpdateFinancing(e, financing.id)}
                  className="edit-form"
                  onClick={(e) => e.stopPropagation()}
                >
                  <h3>Editar Financiamento</h3>
                  <div className="form-group">
                    <label htmlFor={`edit-name-${financing.id}`}>Nome do Financiamento</label>
                    <input
                      id={`edit-name-${financing.id}`}
                      type="text"
                      value={editForm.name}
                      onChange={updateField(setEditForm, setEditFormErrors, "name")}
                      required
                    />
                    {editFormErrors.name && (
                      <span className="field-error">Nome {editFormErrors.name[0]}</span>
                    )}
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor={`edit-borrowed-value-${financing.id}`}>
                        Valor financiado (R$)
                      </label>
                      <input
                        id={`edit-borrowed-value-${financing.id}`}
                        type="number"
                        min="0"
                        step="0.01"
                        value={editForm.borrowed_value}
                        onChange={updateField(
                          setEditForm,
                          setEditFormErrors,
                          "borrowed_value"
                        )}
                      />
                      {editFormErrors.borrowed_value && (
                        <span className="field-error">{editFormErrors.borrowed_value[0]}</span>
                      )}
                    </div>

                    <div className="form-group">
                      <label htmlFor={`edit-installments-${financing.id}`}>Parcelas</label>
                      <input
                        id={`edit-installments-${financing.id}`}
                        type="number"
                        min="0"
                        step="1"
                        value={editForm.installments}
                        onChange={updateField(setEditForm, setEditFormErrors, "installments")}
                        required
                      />
                      {editFormErrors.installments && (
                        <span className="field-error">{editFormErrors.installments[0]}</span>
                      )}
                    </div>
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
                      {editSubmitting ? (
                        <Loader2 className="animate-spin" size={18} />
                      ) : (
                        "Salvar"
                      )}
                    </button>
                  </div>
                </form>
              ) : (


                <>
                  <div className="financing-top">
                    <div className="financing-info">
                      <div className="financing-icon">
                        <HandCoins size={24} />
                      </div>
                      <div>
                        <h3 className="financing-name">{financing.name}</h3>
                        <span className="financing-type">Financiamento</span>
                      </div>
                    </div>
                    <button
                      className="btn-secondary btn-edit-financing"
                      onClick={(e) => {
                        e.stopPropagation();
                        startEditing(financing);
                      }}
                      title="Editar Financiamento"
                    >
                      Editar
                    </button>
                  </div>

                  <div className="financing-balance">
                    <span className="balance-label">Valor financiado</span>
                    <span className="balance-amount">
                      {formatCurrency(financing.borrowed_value)}
                    </span>
                    <span className="balance-detail">
                      {formatInstallments(financing.installments)}
                    </span>
                  </div>

                  {progress && (
                    <div className="financing-progress">
                      <div className="financing-progress-values">
                        <div className="financing-progress-value">
                          <span className="financing-progress-caption">Pago</span>
                          <span className="financing-progress-amount">
                            {formatCurrency(progress.paidTotal)}
                          </span>
                        </div>
                        <div className="financing-progress-value">
                          <span className="financing-progress-caption">Restante</span>
                          <span className="financing-progress-amount">
                            {formatCurrency(progress.remainingTotal)}
                          </span>
                        </div>
                      </div>

                      <div className="progress-label">
                        <span>Progresso</span>
                        <span>
                          {progress.progress === null
                            ? "—"
                            : formatPercentage(progress.progress)}
                        </span>
                      </div>

                      <div className="progress-track">
                        <div
                          className="progress-bar"
                          style={{ width: `${clampPercentage(progress.progress)}%` }}
                          role="progressbar"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={Math.round(clampPercentage(progress.progress))}
                        />
                      </div>
                    </div>
                  )}

                  <div className="financing-actions">
                    <button
                      className="btn-secondary btn-financing-action"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/financings/${financing.id}`);
                      }}
                      title="Ver detalhes do financiamento"
                    >
                      <Eye size={16} />
                      <span>Ver detalhes</span>
                    </button>

                    <button
                      className="btn-secondary btn-financing-action btn-delete-financing"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteFinancing(financing);
                      }}
                      disabled={deletingId === financing.id}
                      title="Excluir Financiamento"
                    >
                      {deletingId === financing.id ? (
                        <Loader2 className="animate-spin" size={16} />
                      ) : (
                        <Trash2 size={16} />
                      )}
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

        .create-financing-card {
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

        .create-financing-card h2 {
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

        .financings-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
          gap: 24px;
        }

        .financing-item {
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

        .financing-item.clickable-card {
          cursor: pointer;
        }

        .financing-item:hover {
          transform: translateY(-4px);
          box-shadow: var(--shadow);
          border-color: var(--accent-border);
        }

        .financing-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
        }

        .btn-edit-financing {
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

        .financing-info {
          display: flex;
          align-items: center;
          gap: 16px;
        }

        .financing-icon {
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

        .financing-name {
          margin: 0;
          font-size: 20px;
          color: var(--text-h);
        }

        .financing-type {
          font-size: 14px;
          color: var(--text);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .financing-balance {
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

        .balance-detail {
          font-size: 14px;
          color: var(--text);
        }

        .financing-progress {
          display: flex;
          flex-direction: column;
          gap: 8px;
          margin-top: 16px;
        }

        .financing-progress-values {
          display: flex;
          gap: 16px;
        }

        .financing-progress-value {
          display: flex;
          flex-direction: column;
          gap: 2px;
          flex: 1;
        }

        .financing-progress-caption {
          font-size: 12px;
          color: var(--text);
        }

        .financing-progress-amount {
          font-size: 15px;
          color: var(--text-h);
          font-family: var(--mono);
        }

        .progress-label {
          display: flex;
          justify-content: space-between;
          font-size: 13px;
          color: var(--text);
        }

        .progress-track {
          height: 8px;
          border-radius: 999px;
          background-color: var(--code-bg);
          overflow: hidden;
        }

        .progress-bar {
          height: 100%;
          border-radius: 999px;
          background-color: var(--accent);
          transition: width 0.3s ease;
        }

        .financing-actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
          margin-top: auto;
        }

        .btn-financing-action {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 8px 12px;
          font-size: 14px;
        }

        .btn-delete-financing {
          margin-left: auto;
          color: #ff3b3b;
          border-color: rgba(255, 59, 59, 0.4);
        }

        .btn-delete-financing:hover {
          background-color: rgba(255, 59, 59, 0.1);
          color: #ff3b3b;
        }

        @media (max-width: 768px) {
          .financings-grid {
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


