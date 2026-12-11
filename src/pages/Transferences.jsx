import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  Loader2,
  Plus,
  X,
} from "lucide-react";
import { getTransferences, createTransference } from "../services/transferences";
import { getAccounts } from "../services/accounts";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";

function formatCurrency(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(value) || 0);
}

function formatDate(dateString) {
  if (!dateString) return "";
  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateString;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function sortAccountsByName(accounts) {
  return [...accounts].sort((a, b) =>
    String(a.name).localeCompare(String(b.name), "pt-BR")
  );
}

function emptyForm() {
  return { senderId: "", receiverId: "", amount: "", date: "" };
}

export default function Transferences() {
  const [transferences, setTransferences] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Formulário de nova transferência
  const [isCreating, setIsCreating] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const handleApiError = useApiErrorHandler(setError);

  const loadTransferences = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        setError(null);
        const data = await getTransferences();
        setTransferences(data);
      } catch (err) {
        handleApiError(err, "Erro ao carregar transferências. Tente novamente mais tarde.");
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
      // O contrato (e o legado) permitem qualquer conta do usuário como origem/destino:
      // o backend valida apenas a posse das contas e que elas sejam diferentes.
      const sorted = sortAccountsByName(data);
      setAccounts(sorted);

      setForm((prev) => {
        const senderId = prev.senderId || (sorted[0] ? String(sorted[0].id) : "");
        const fallbackReceiver = sorted.find(
          (account) => String(account.id) !== senderId
        );

        return {
          ...prev,
          senderId,
          receiverId:
            prev.receiverId || (fallbackReceiver ? String(fallbackReceiver.id) : ""),
        };
      });
    } catch (err) {
      handleApiError(err, "Erro ao carregar as contas disponíveis para transferência.");
      console.error(err);
    }
  }, [handleApiError]);

  useEffect(() => {
    // Mesmo padrão adotado em CardDetails.jsx: buscas iniciais em função async no efeito
    async function fetchData() {
      await Promise.all([loadTransferences(), loadAccounts()]);
    }

    fetchData();
  }, [loadTransferences, loadAccounts]);

  const updateField = (field) => (e) => {
    const { value } = e.target;

    setForm((prev) => {
      const next = { ...prev, [field]: value };

      // Origem e destino não podem ser a mesma conta (422 "Accounts must be different").
      if (field === "senderId" && value && String(prev.receiverId) === value) {
        const fallback = accounts.find((account) => String(account.id) !== value);
        next.receiverId = fallback ? String(fallback.id) : "";
      }

      return next;
    });
    setFormErrors({});
  };

  const closeCreateForm = () => {
    setIsCreating(false);
    setForm((prev) => ({ ...prev, amount: "", date: "" }));
    setFormErrors({});
  };

  const handleCreateTransference = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormErrors({});
    setError(null);
    setSuccess(null);

    try {
      const created = await createTransference({
        senderId: form.senderId,
        receiverId: form.receiverId,
        amount: form.amount,
        date: form.date,
      });

      const transferenceDate = created?.date ?? form.date;

      setSuccess(
        `Transferência de ${formatCurrency(created?.amount ?? form.amount)} realizada${
          transferenceDate ? ` em ${formatDate(transferenceDate)}` : ""
        }.`
      );

      setIsCreating(false);
      setForm((prev) => ({ ...prev, amount: "", date: "" }));

      // Recarrega a lista para refletir a transferência recém-criada.
      await loadTransferences(true);
    } catch (err) {
      const parsed = parseApiError(err, "Erro ao criar transferência. Tente novamente.");

      if (parsed.unauthorized) {
        handleApiError(err, "Erro ao criar transferência. Tente novamente.");
      } else {
        const fieldErrors = { ...parsed.fieldErrors };

        // Os 422 de transferência chegam como mensagem única, sem envelope por campo:
        // mapeamos a mensagem para o campo correspondente do formulário.
        if (Object.keys(fieldErrors).length === 0) {
          const { message } = parsed;

          if (/amount/i.test(message)) {
            fieldErrors.amount = [message];
          } else if (/accounts must be different/i.test(message)) {
            fieldErrors.sender_id = [message];
            fieldErrors.receiver_id = [message];
          } else if (/sender/i.test(message)) {
            fieldErrors.sender_id = [message];
          } else if (/receiver/i.test(message)) {
            fieldErrors.receiver_id = [message];
          }
        }

        setFormErrors(fieldErrors);

        if (Object.keys(fieldErrors).length === 0) {
          if (parsed.status === 404) {
            setError(
              "Conta de origem ou destino não encontrada. Atualize as contas e tente novamente."
            );
            await loadAccounts();
          } else {
            setError(parsed.message);
          }
        }
      }

      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const receiverOptions = accounts.filter(
    (account) => String(account.id) !== form.senderId
  );
  const canTransfer = accounts.length >= 2;

  if (loading && transferences.length === 0) {
    return (
      <div className="center-container">
        <Loader2 className="animate-spin" size={48} />
        <p>Carregando transferências...</p>
      </div>
    );
  }

  return (
    <div className="page-container">
      <header className="page-header">
        <div className="header-content">
          <div>
            <h1>Transferências</h1>
            <p>Movimente valores entre suas contas e acompanhe o histórico.</p>
          </div>
          <button
            className="btn-primary"
            onClick={() => (isCreating ? closeCreateForm() : setIsCreating(true))}
          >
            {isCreating ? <X size={18} /> : <Plus size={18} />}
            <span>{isCreating ? "Cancelar" : "Nova Transferência"}</span>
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

      {isCreating && (
        <div className="create-transference-card">
          <h2>Nova Transferência</h2>

          {!canTransfer ? (
            <div className="empty-panel">
              <ArrowLeftRight size={40} opacity={0.2} />
              <p>
                Você precisa de pelo menos duas contas cadastradas para realizar uma
                transferência.
              </p>
            </div>
          ) : (
            <form onSubmit={handleCreateTransference} className="create-form">
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="sender_id">Conta de origem</label>
                  <select
                    id="sender_id"
                    value={form.senderId}
                    onChange={updateField("senderId")}
                    disabled={submitting}
                    required
                  >
                    {accounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name} · {formatCurrency(account.balance)}
                      </option>
                    ))}
                  </select>
                  {formErrors.sender_id && (
                    <span className="field-error">{formErrors.sender_id[0]}</span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="receiver_id">Conta de destino</label>
                  <select
                    id="receiver_id"
                    value={form.receiverId}
                    onChange={updateField("receiverId")}
                    disabled={submitting}
                    required
                  >
                    {receiverOptions.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name} · {formatCurrency(account.balance)}
                      </option>
                    ))}
                  </select>
                  {formErrors.receiver_id && (
                    <span className="field-error">{formErrors.receiver_id[0]}</span>
                  )}
                </div>
              </div>

              <div className="form-row">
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
                    disabled={submitting}
                    required
                  />
                  {formErrors.amount && (
                    <span className="field-error">{formErrors.amount[0]}</span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="date">Data</label>
                  <input
                    id="date"
                    type="date"
                    value={form.date}
                    onChange={updateField("date")}
                    disabled={submitting}
                  />
                  <span className="form-hint">
                    Opcional. Sem data, a transferência é registrada na data atual.
                  </span>
                  {formErrors.date && (
                    <span className="field-error">{formErrors.date[0]}</span>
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
                  {submitting ? (
                    <Loader2 className="animate-spin" size={18} />
                  ) : (
                    <ArrowLeftRight size={18} />
                  )}
                  <span>Transferir</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {!loading && transferences.length === 0 && !error && !isCreating && (
        <div className="empty-state">
          <ArrowLeftRight size={64} opacity={0.2} />
          <p>Você ainda não realizou transferências.</p>
        </div>
      )}

      {transferences.length > 0 && (
        <ul className="transferences-list">
          {transferences.map((transference) => (
            <li key={transference.id} className="transference-item">
              <div className="transference-main">
                <div className="transference-left">
                  <div className="transference-icon-badge">
                    <ArrowLeftRight size={20} />
                  </div>
                  <div className="transference-info">
                    <span className="transference-route">
                      <span className="transference-account">
                        {transference.sender_name || "—"}
                      </span>
                      <ArrowLeftRight size={14} className="transference-arrow" />
                      <span className="transference-account">
                        {transference.receiver_name || "—"}
                      </span>
                    </span>
                    {transference.date && (
                      <div className="transference-meta">
                        <span className="transference-date">
                          <Calendar size={14} />
                          {formatDate(transference.date)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <span className="transference-amount">
                  {formatCurrency(transference.amount)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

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

        .create-transference-card {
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

        .create-transference-card h2 {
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

        .empty-panel {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 40px 24px;
          background-color: var(--code-bg);
          border-radius: 12px;
          border: 1px solid var(--border);
          color: var(--text);
          gap: 12px;
          text-align: center;
        }

        .transferences-list {
          list-style: none;
          padding: 0;
          margin: 0;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .transference-item {
          padding: 16px;
          background-color: var(--bg);
          border-radius: 12px;
          border: 1px solid var(--border);
          transition: border-color 0.2s;
          text-align: left;
        }

        .transference-item:hover {
          border-color: var(--accent-border);
        }

        .transference-main {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
        }

        .transference-left {
          display: flex;
          align-items: center;
          gap: 16px;
        }

        .transference-icon-badge {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          background-color: var(--accent-bg);
          color: var(--accent);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .transference-info {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .transference-route {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
          font-weight: 600;
          color: var(--text-h);
          font-size: 16px;
        }

        .transference-arrow {
          color: var(--accent);
          flex-shrink: 0;
        }

        .transference-meta {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
          font-size: 13px;
          color: var(--text);
        }

        .transference-date {
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .transference-amount {
          font-weight: 600;
          font-size: 18px;
          font-family: var(--mono);
          color: var(--text-h);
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
