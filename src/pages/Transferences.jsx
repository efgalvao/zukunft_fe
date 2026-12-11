import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  Loader2,
  Plus,
  X,
} from "lucide-react";
import { getTransferences } from "../services/transferences";
import { getAccounts } from "../services/accounts";
import TransferForm from "../components/TransferForm";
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

export default function Transferences() {
  const [transferences, setTransferences] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Formulário de nova transferência
  const [isCreating, setIsCreating] = useState(false);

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
      setAccounts(sortAccountsByName(data));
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

  const closeCreateForm = () => setIsCreating(false);

  const handleTransferSuccess = async (created, submitted) => {
    const transferenceDate = created?.date ?? submitted.date;

    setSuccess(
      `Transferência de ${formatCurrency(created?.amount ?? submitted.amount)} realizada${
        transferenceDate ? ` em ${formatDate(transferenceDate)}` : ""
      }.`
    );

    setIsCreating(false);

    // Recarrega a lista e os saldos das contas (origem/destino mudaram).
    await Promise.all([loadTransferences(true), loadAccounts()]);
  };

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
        <TransferForm
          accounts={accounts}
          onCancel={closeCreateForm}
          onSuccess={handleTransferSuccess}
          onStaleAccounts={loadAccounts}
        />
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

      `}</style>
    </div>
  );
}
