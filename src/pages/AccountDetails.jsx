import { useCallback, useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Landmark,
  Loader2,
  ArrowLeft,
  ArrowLeftRight,
  X,
  Receipt,
  FileBarChart,
  CheckCircle2,
} from "lucide-react";
import {
  getAccount,
  getAccounts,
  consolidateReport,
  accountTypeLabel,
} from "../services/accounts";
import TransferForm from "../components/TransferForm";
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

function formatReference(reference) {
  const value = reference ? String(reference) : "";
  if (value.length !== 4) return value;
  return `${value.slice(0, 2)}/${value.slice(2)}`;
}

export default function AccountDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [account, setAccount] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [isTransferring, setIsTransferring] = useState(false);

  const [report, setReport] = useState(null);
  const [reportDate, setReportDate] = useState(today);
  const [consolidating, setConsolidating] = useState(false);

  const handleApiError = useApiErrorHandler(setError);

  const loadAccount = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await getAccount(id);
      setAccount(data);
    } catch (err) {
      handleApiError(err, "Erro ao carregar detalhes da conta. Tente novamente mais tarde.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [id, handleApiError]);

  const loadAccounts = useCallback(async () => {
    try {
      const data = await getAccounts();
      setAccounts(data);
    } catch (err) {
      handleApiError(err, "Erro ao carregar as contas disponíveis para transferência.");
      console.error(err);
    }
  }, [handleApiError]);

  useEffect(() => {
    // Mesmo padrão adotado em Categories.jsx: busca inicial em função async no efeito
    async function fetchData() {
      await Promise.all([loadAccount(), loadAccounts()]);
    }

    fetchData();
  }, [loadAccount, loadAccounts]);

  const handleTransferSuccess = async (created, submitted) => {
    const transferenceDate = created?.date ?? submitted.date;

    setSuccess(
      `Transferência de ${formatCurrency(created?.amount ?? submitted.amount)} realizada${
        transferenceDate ? ` em ${formatDate(transferenceDate)}` : ""
      }.`
    );

    setIsTransferring(false);

    // Recarrega a conta (saldo atualizado) e as demais contas usadas no formulário.
    await Promise.all([loadAccount(), loadAccounts()]);
  };

  const handleConsolidate = async (e) => {
    e.preventDefault();
    setConsolidating(true);
    setError(null);
    setSuccess(null);

    try {
      const data = await consolidateReport(id, reportDate);
      setReport(data);
      setSuccess("Relatório consolidado com sucesso.");
      loadAccount();
    } catch (err) {
      handleApiError(err, "Erro ao consolidar o relatório. Tente novamente.");
      console.error(err);
    } finally {
      setConsolidating(false);
    }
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
          <div className="header-actions">
            <button
              className="btn-secondary btn-transfer"
              onClick={() => setIsTransferring((prev) => !prev)}
            >
              {isTransferring ? <X size={18} /> : <ArrowLeftRight size={18} />}
              <span>{isTransferring ? "Cancelar" : "Transferir"}</span>
            </button>
            <button
              className="btn-primary btn-transactions"
              onClick={() => navigate(`/accounts/${id}/transactions`)}
            >
              <Receipt size={18} />
              <span>Ver Transações</span>
            </button>
          </div>
        </div>
      </header>

      {error && <div className="error-message">{error}</div>}

      {success && (
        <div className="success-message">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      {isTransferring && (
        <TransferForm
          accounts={accounts}
          defaultSenderId={account?.id}
          onCancel={() => setIsTransferring(false)}
          onSuccess={handleTransferSuccess}
          onStaleAccounts={loadAccounts}
        />
      )}

      {account && (
        <div className="account-details-card">
          <div className="account-header-info">
            <div className="account-icon-large">
              <Landmark size={36} />
            </div>
            <div>
              <h1>{account.name}</h1>
              <span className="account-type-badge">
                {accountTypeLabel(account.account_type || account.type)}
              </span>
            </div>
          </div>

          <div className="account-balance-section">
            <span className="balance-label">Saldo Atual</span>
            <span
              className={`balance-amount ${Number(account.balance) < 0 ? "negative" : ""}`}
            >
              {formatCurrency(account.balance)}
            </span>
          </div>

          <div className="report-section">
            <h2>
              <FileBarChart size={20} />
              <span>Relatório do mês</span>
            </h2>

            <form onSubmit={handleConsolidate} className="report-form">
              <div className="form-group">
                <label htmlFor="report-date">Data de referência</label>
                <input
                  id="report-date"
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn-primary" disabled={consolidating}>
                {consolidating ? (
                  <Loader2 className="animate-spin" size={18} />
                ) : (
                  <FileBarChart size={18} />
                )}
                <span>Consolidar Relatório</span>
              </button>
            </form>

            {report ? (
              <>
                <span className="report-reference">
                  Referência {formatReference(report.reference)}
                  {report.date ? ` · ${formatDate(report.date)}` : ""}
                </span>
                <dl className="report-grid">
                  <div className="report-item">
                    <dt>Saldo inicial</dt>
                    <dd>{formatCurrency(report.initial_account_balance)}</dd>
                  </div>
                  <div className="report-item">
                    <dt>Saldo final</dt>
                    <dd>{formatCurrency(report.final_account_balance)}</dd>
                  </div>
                  <div className="report-item">
                    <dt>Saldo do mês</dt>
                    <dd>{formatCurrency(report.month_balance)}</dd>
                  </div>
                  <div className="report-item">
                    <dt>Receitas</dt>
                    <dd className="positive">{formatCurrency(report.month_income)}</dd>
                  </div>
                  <div className="report-item">
                    <dt>Despesas</dt>
                    <dd className="negative">{formatCurrency(report.month_expense)}</dd>
                  </div>
                  <div className="report-item">
                    <dt>Investido</dt>
                    <dd>{formatCurrency(report.month_invested)}</dd>
                  </div>
                  <div className="report-item">
                    <dt>Rendimentos</dt>
                    <dd>{formatCurrency(report.month_earnings)}</dd>
                  </div>
                  <div className="report-item">
                    <dt>Pagamento de fatura</dt>
                    <dd>{formatCurrency(report.invoice_payment)}</dd>
                  </div>
                </dl>
              </>
            ) : (
              <p className="no-report">
                Nenhum relatório consolidado ainda. Escolha a data de referência e clique em
                &quot;Consolidar Relatório&quot;.
              </p>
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

        .header-actions {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
        }

        .btn-transfer {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 8px 16px;
          font-size: 14px;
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
          flex-shrink: 0;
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

        .balance-amount.negative,
        .negative {
          color: #ff3b3b;
        }

        .positive {
          color: #22c55e;
        }

        .report-section {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .report-section h2 {
          display: flex;
          align-items: center;
          gap: 8px;
          margin: 0;
          font-size: 20px;
          color: var(--text-h);
        }

        .report-form {
          display: flex;
          align-items: flex-end;
          flex-wrap: wrap;
          gap: 16px;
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

        .report-reference {
          font-size: 13px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: var(--text);
        }

        .report-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
          gap: 12px;
          margin: 0;
        }

        .report-item {
          display: flex;
          flex-direction: column;
          gap: 4px;
          padding: 16px;
          border-radius: 8px;
          background-color: var(--code-bg);
          border: 1px solid var(--border);
        }

        .report-item dt {
          font-size: 13px;
          color: var(--text);
        }

        .report-item dd {
          margin: 0;
          font-weight: 600;
          font-family: var(--mono);
          color: var(--text-h);
        }

        .no-report {
          color: var(--text);
          font-style: italic;
          margin: 0;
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

        @media (max-width: 768px) {
          .report-form {
            flex-direction: column;
            align-items: stretch;
          }
        }
      `}</style>
    </div>
  );
}
