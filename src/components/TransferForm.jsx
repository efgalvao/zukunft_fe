import { useState } from "react";
import { ArrowLeftRight, Loader2 } from "lucide-react";
import { createTransference } from "../services/transferences";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";

function formatCurrency(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(value) || 0);
}

function defaultReceiverId(accounts, senderId) {
  const fallback = accounts.find((account) => String(account.id) !== String(senderId));
  return fallback ? String(fallback.id) : "";
}

/**
 * Formulário de transferência compartilhado entre a listagem de transferências
 * e o detalhe da conta. Concentra aqui as regras de validação/erro (`422`) para
 * as duas telas se comportarem de forma idêntica.
 *
 * `onSuccess(created, submitted)` recebe a transferência criada (pode vir `null`)
 * e os valores enviados, para a tela montar a mensagem de sucesso.
 * `onStaleAccounts()` é chamado quando o backend responde `404` (conta removida).
 */
export default function TransferForm({
  accounts = [],
  defaultSenderId = "",
  title = "Nova Transferência",
  onSuccess,
  onCancel,
  onStaleAccounts,
}) {
  const initialSenderId = defaultSenderId
    ? String(defaultSenderId)
    : accounts[0]
      ? String(accounts[0].id)
      : "";

  const [senderId, setSenderId] = useState(initialSenderId);
  const [receiverId, setReceiverId] = useState(() =>
    defaultReceiverId(accounts, initialSenderId)
  );
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleApiError = useApiErrorHandler(setError);

  const canTransfer = accounts.length >= 2;

  // As contas podem chegar depois do mount (buscas em paralelo na tela pai):
  // derivamos origem/destino válidos a partir da lista atual em vez de confiar
  // apenas no estado inicial do formulário. `defaultSenderId` é o fallback quando
  // o estado ainda não tem uma origem válida (ex.: conta do detalhe da conta).
  const candidateSender = [senderId, defaultSenderId ? String(defaultSenderId) : ""].find(
    (candidate) =>
      candidate && accounts.some((account) => String(account.id) === String(candidate))
  );

  const sender = candidateSender || (accounts[0] ? String(accounts[0].id) : "");

  const receiverOptions = accounts.filter(
    (account) => String(account.id) !== sender
  );

  const receiver =
    receiverId && receiverOptions.some((account) => String(account.id) === String(receiverId))
      ? String(receiverId)
      : receiverOptions[0]
        ? String(receiverOptions[0].id)
        : "";

  const handleSenderChange = (e) => {
    const { value } = e.target;

    setSenderId(value);
    setFieldErrors({});
    // Origem e destino não podem ser a mesma conta (422 "Accounts must be different").
    setReceiverId((prev) =>
      prev === value ? defaultReceiverId(accounts, value) : prev
    );
  };

  const handleReceiverChange = (e) => {
    setReceiverId(e.target.value);
    setFieldErrors({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setError(null);

    try {
      const created = await createTransference({
        senderId: sender,
        receiverId: receiver,
        amount,
        date,
      });

      setAmount("");
      setDate("");
      onSuccess?.(created, { senderId: sender, receiverId: receiver, amount, date });
    } catch (err) {
      const parsed = parseApiError(
        err,
        "Erro ao criar transferência. Tente novamente."
      );

      if (parsed.unauthorized) {
        handleApiError(err, "Erro ao criar transferência. Tente novamente.");
      } else {
        const errors = { ...parsed.fieldErrors };

        // Os 422 de transferência chegam como mensagem única, sem envelope por campo:
        // mapeamos a mensagem para o campo correspondente do formulário.
        if (Object.keys(errors).length === 0) {
          const { message } = parsed;

          if (/amount/i.test(message)) {
            errors.amount = [message];
          } else if (/accounts must be different/i.test(message)) {
            errors.sender_id = [message];
            errors.receiver_id = [message];
          } else if (/sender/i.test(message)) {
            errors.sender_id = [message];
          } else if (/receiver/i.test(message)) {
            errors.receiver_id = [message];
          }
        }

        setFieldErrors(errors);

        if (Object.keys(errors).length === 0) {
          if (parsed.status === 404) {
            setError(
              "Conta de origem ou destino não encontrada. Atualize as contas e tente novamente."
            );
            onStaleAccounts?.();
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

  return (
    <div className="create-transference-card">
      <h2>{title}</h2>

      {error && <div className="error-message">{error}</div>}

      {!canTransfer ? (
        <div className="empty-panel">
          <ArrowLeftRight size={40} opacity={0.2} />
          <p>
            Você precisa de pelo menos duas contas cadastradas para realizar uma
            transferência.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="create-form">
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="sender_id">Conta de origem</label>
              <select
                id="sender_id"
                value={sender}
                onChange={handleSenderChange}
                disabled={submitting}
                required
              >
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name} · {formatCurrency(account.balance)}
                  </option>
                ))}
              </select>
              {fieldErrors.sender_id && (
                <span className="field-error">{fieldErrors.sender_id[0]}</span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="receiver_id">Conta de destino</label>
              <select
                id="receiver_id"
                value={receiver}
                onChange={handleReceiverChange}
                disabled={submitting}
                required
              >
                {receiverOptions.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name} · {formatCurrency(account.balance)}
                  </option>
                ))}
              </select>
              {fieldErrors.receiver_id && (
                <span className="field-error">{fieldErrors.receiver_id[0]}</span>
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
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setFieldErrors({});
                }}
                disabled={submitting}
                required
              />
              {fieldErrors.amount && (
                <span className="field-error">{fieldErrors.amount[0]}</span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="date">Data</label>
              <input
                id="date"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setFieldErrors({});
                }}
                disabled={submitting}
              />
              <span className="form-hint">
                Opcional. Sem data, a transferência é registrada na data atual.
              </span>
              {fieldErrors.date && (
                <span className="field-error">{fieldErrors.date[0]}</span>
              )}
            </div>
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={onCancel}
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

      <style>{`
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

        .error-message {
          background-color: rgba(255, 59, 59, 0.1);
          color: #ff3b3b;
          padding: 16px;
          border-radius: 8px;
          margin-bottom: 24px;
          text-align: left;
        }

        .animate-spin {
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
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
