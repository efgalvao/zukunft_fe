import { useCallback, useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  CreditCard,
  Loader2,
  ArrowLeft,
  Receipt,
  Wallet,
  CheckCircle2,
} from "lucide-react";
import { getCard, payInvoice, invoiceTotal } from "../services/cards";
import { getAccounts } from "../services/accounts";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";

function today() {
  return new Date().toISOString().split("T")[0];
}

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

export default function CardDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [card, setCard] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Formulário de pagamento da fatura
  const [invoice, setInvoice] = useState({ senderId: "", amount: "", date: today() });
  const [invoiceErrors, setInvoiceErrors] = useState({});
  const [paying, setPaying] = useState(false);

  const handleApiError = useApiErrorHandler(setError);

  const loadCard = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        setError(null);
        const data = await getCard(id);
        setCard(data);

        // Sugere o valor da fatura atual apenas quando o campo ainda está vazio.
        const total = invoiceTotal(data?.expenses_by_category);
        if (total > 0) {
          setInvoice((prev) =>
            prev.amount === "" ? { ...prev, amount: total.toFixed(2) } : prev
          );
        }
      } catch (err) {
        const parsed = parseApiError(
          err,
          "Erro ao carregar detalhes do cartão. Tente novamente mais tarde."
        );

        if (parsed.status === 404) {
          setCard(null);
          setError("Cartão não encontrado. Ele pode ter sido removido ou pertence a outro usuário.");
        } else {
          handleApiError(err, "Erro ao carregar detalhes do cartão. Tente novamente mais tarde.");
        }

        console.error(err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [id, handleApiError]
  );

  const loadAccounts = useCallback(async () => {
    try {
      const data = await getAccounts();
      // Cartões também são contas (`Account::Card`): não faz sentido pagar uma fatura com outro cartão.
      const senders = data.filter(
        (account) => (account.account_type ?? account.type) !== "Account::Card"
      );

      setAccounts(senders);
      setInvoice((prev) =>
        prev.senderId || senders.length === 0
          ? prev
          : { ...prev, senderId: String(senders[0].id) }
      );
    } catch (err) {
      handleApiError(err, "Erro ao carregar as contas disponíveis para pagamento.");
      console.error(err);
    }
  }, [handleApiError]);

  useEffect(() => {
    // Mesmo padrão adotado em AccountTransactions.jsx: buscas iniciais em função async no efeito
    async function fetchData() {
      await Promise.all([loadCard(), loadAccounts()]);
    }

    fetchData();
  }, [loadCard, loadAccounts]);

  const total = invoiceTotal(card?.expenses_by_category);

  const updateInvoiceField = (field) => (e) => {
    const { value } = e.target;
    setInvoice((prev) => ({ ...prev, [field]: value }));
    setInvoiceErrors({});
  };

  const handlePayInvoice = async (e) => {
    e.preventDefault();
    setPaying(true);
    setInvoiceErrors({});
    setError(null);
    setSuccess(null);

    try {
      const transaction = await payInvoice(id, {
        senderId: invoice.senderId,
        amount: invoice.amount,
        date: invoice.date,
      });

      setSuccess(
        `Fatura de ${formatCurrency(transaction?.amount ?? invoice.amount)} paga em ${formatDate(
          transaction?.date ?? invoice.date
        )}.`
      );
      setInvoice((prev) => ({ ...prev, amount: "" }));
      await loadCard(true);
    } catch (err) {
      const parsed = parseApiError(err, "Erro ao pagar a fatura. Tente novamente.");

      if (parsed.unauthorized) {
        handleApiError(err, "Erro ao pagar a fatura. Tente novamente.");
      } else {
        const fieldErrors = { ...parsed.fieldErrors };

        // 422 da fatura vem como `{ "error": "Amount must be greater than 0" }`
        // (mensagem única, sem envelope por campo): mapeamos para o campo correspondente.
        if (Object.keys(fieldErrors).length === 0) {
          if (/amount/i.test(parsed.message)) {
            fieldErrors.amount = [parsed.message];
          } else if (/sender/i.test(parsed.message)) {
            fieldErrors.sender_id = [parsed.message];
          }
        }

        setInvoiceErrors(fieldErrors);

        if (Object.keys(fieldErrors).length === 0) {
          setError(
            parsed.status === 404
              ? "Cartão ou conta pagadora não encontrada. Atualize a página e tente novamente."
              : parsed.message
          );
        }
      }

      console.error(err);
    } finally {
      setPaying(false);
    }
  };

  const expenseEntries = card?.expenses_by_category
    ? Object.entries(card.expenses_by_category).sort((a, b) => Number(b[1]) - Number(a[1]))
    : [];

  if (loading && !card) {
    return (
      <div className="center-container">
        <Loader2 className="animate-spin" size={48} />
        <p>Carregando detalhes do cartão...</p>
      </div>
    );
  }

  return (
    <div className="page-container">
      <header className="page-header">
        <div className="header-content">
          <button className="btn-secondary btn-back" onClick={() => navigate("/cards")}>
            <ArrowLeft size={18} />
            <span>Voltar para Cartões</span>
          </button>
          <button
            className="btn-primary btn-transactions"
            onClick={() => navigate(`/accounts/${id}/transactions`)}
          >
            <Receipt size={18} />
            <span>Ver Transações</span>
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

      {!card && !loading && (
        <div className="empty-panel">
          <CreditCard size={48} opacity={0.2} />
          <p>Não foi possível exibir os dados deste cartão.</p>
          <button className="btn-secondary btn-back" onClick={() => navigate("/cards")}>
            <ArrowLeft size={18} />
            <span>Voltar para Cartões</span>
          </button>
        </div>
      )}

      {card && (
        <div className="card-details-card">
          <div className="card-header-info">
            <div className="card-icon-large">
              <CreditCard size={36} />
            </div>
            <div>
              <h1>{card.name}</h1>
              <span className="account-type-badge">Cartão de Crédito</span>
            </div>
          </div>

          <div className="card-balance-section">
            <span className="balance-label">Fatura Atual</span>
            <span
              className={`balance-amount ${Number(total) < 0 ? "negative" : ""}`}
            >
              {formatCurrency(total)}
            </span>
          </div>

                    <div className="card-balance-section">
            <span className="balance-label">Saldo do cartão</span>
            <span
              className={`balance-amount ${Number(card.balance) < 0 ? "negative" : ""}`}
            >
              {formatCurrency(card.balance)}
            </span>
          </div>

          <section className="expenses-section">
            <h2>
              <Wallet size={20} />
              <span>Despesas por categoria (mês corrente)</span>
            </h2>

            {expenseEntries.length === 0 ? (
              <div className="empty-panel">
                <Wallet size={40} opacity={0.2} />
                <p>Nenhuma despesa registrada neste cartão no mês corrente.</p>
              </div>
            ) : (
              <>
                <ul className="expenses-list">
                  {expenseEntries.map(([category, amount]) => (
                    <li key={category} className="expense-row">
                      <span className="expense-category">{category}</span>
                      <span className="expense-amount">{formatCurrency(amount)}</span>
                    </li>
                  ))}
                </ul>
                <div className="expense-row expense-total">
                  <span>Total</span>
                  <span>{formatCurrency(total)}</span>
                </div>
              </>
            )}
          </section>


          <section className="invoice-section">
            <h2>
              <Receipt size={20} />
              <span>Pagar Fatura</span>
            </h2>

            {accounts.length === 0 ? (
              <div className="empty-panel">
                <Wallet size={40} opacity={0.2} />
                <p>
                  Nenhuma conta disponível para pagar a fatura. Cadastre uma conta para continuar.
                </p>
              </div>
            ) : (
              <form onSubmit={handlePayInvoice} className="invoice-form">
                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="sender_id">Conta pagadora</label>
                    <select
                      id="sender_id"
                      value={invoice.senderId}
                      onChange={updateInvoiceField("senderId")}
                      required
                    >
                      {accounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.name} · {formatCurrency(account.balance)}
                        </option>
                      ))}
                    </select>
                    {invoiceErrors.sender_id && (
                      <span className="field-error">{invoiceErrors.sender_id[0]}</span>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="amount">Valor (R$)</label>
                    <input
                      id="amount"
                      type="number"
                      min="0.01"
                      step="0.01"
                      placeholder="0.00"
                      value={invoice.amount}
                      onChange={updateInvoiceField("amount")}
                      required
                    />
                    {invoiceErrors.amount && (
                      <span className="field-error">{invoiceErrors.amount[0]}</span>
                    )}
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="date">Data</label>
                    <input
                      id="date"
                      type="date"
                      value={invoice.date}
                      onChange={updateInvoiceField("date")}
                    />
                    <span className="form-hint">
                      Opcional. Sem data, o pagamento é registrado na data atual.
                    </span>
                    {invoiceErrors.date && (
                      <span className="field-error">{invoiceErrors.date[0]}</span>
                    )}
                  </div>
                </div>

                <div className="form-actions">
                  <button type="submit" className="btn-primary" disabled={paying}>
                    {paying ? (
                      <Loader2 className="animate-spin" size={18} />
                    ) : (
                      <Receipt size={18} />
                    )}
                    <span>Pagar Fatura</span>
                  </button>
                </div>
              </form>
            )}
          </section>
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

        .card-details-card {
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

        .card-header-info {
          display: flex;
          align-items: center;
          gap: 20px;
        }

        .card-icon-large {
          width: 64px;
          height: 64px;
          border-radius: 16px;
          background-color: var(--accent-bg);
          color: var(--accent);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .card-header-info h1 {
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

        .card-balance-section {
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


        .expenses-section,
        .invoice-section {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .expenses-section h2,
        .invoice-section h2 {
          display: flex;
          align-items: center;
          gap: 8px;
          margin: 0;
          font-size: 20px;
          color: var(--text-h);
        }

        .expenses-list {
          list-style: none;
          padding: 0;
          margin: 0;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .expense-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          padding: 16px;
          border-radius: 8px;
          background-color: var(--code-bg);
          border: 1px solid var(--border);
          font-size: 14px;
          color: var(--text);
        }

        .expense-category {
          font-weight: 500;
          color: var(--text-h);
        }

        .expense-amount {
          font-family: var(--mono);
          font-weight: 600;
          color: var(--text-h);
        }

        .expense-total {
          border-color: var(--accent-border);
          font-weight: 600;
        }

        .expense-total span:last-child {
          font-family: var(--mono);
          color: var(--text-h);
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

        .invoice-form {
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

        .error-message {
          background-color: rgba(255, 59, 59, 0.1);
          color: #ff3b3b;
          padding: 16px;
          border-radius: 8px;
          margin-bottom: 24px;
          text-align: left;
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

        @media (max-width: 768px) {
          .form-row {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}

