import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  HandCoins,
  Loader2,
  ArrowLeft,
  Plus,
  X,
  Trash2,
  CheckCircle2,
  CalendarDays,
  PiggyBank,
} from "lucide-react";
import {
  getFinancing,
  createPayment,
  updatePayment,
  deletePayment,
  paymentsSummary,
  sortPaymentsByDateDesc,
  paymentTotal,
  PAYMENT_MONEY_FIELDS,
  PAYMENT_MONEY_FIELD_LABELS,
} from "../services/financings";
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

function emptyPayment() {
  return {
    ordinary: true,
    payment_date: today(),
    paid_parcels: "1",
    amortization: "0.00",
    interest: "0.00",
    insurance: "0.00",
    fees: "0.00",
    adjustment: "0.00",
    monetary_correction: "0.00",
  };
}

export default function FinancingDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [financing, setFinancing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const handleApiError = useApiErrorHandler(setError);

  // Formulário de pagamento (criação e edição usam o mesmo painel)
  const [showForm, setShowForm] = useState(false);
  const [editingPaymentId, setEditingPaymentId] = useState(null);
  const [form, setForm] = useState(emptyPayment);
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // Mantém o formulário visível ao abrir (a lista pode ter muitos pagamentos)
  const formRef = useRef(null);

  // Exclusão (carregamento por item)
  const [deletingId, setDeletingId] = useState(null);

  const loadFinancing = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        setError(null);
        const data = await getFinancing(id);
        setFinancing(data);
      } catch (err) {
        const parsed = parseApiError(
          err,
          "Erro ao carregar detalhes do financiamento. Tente novamente mais tarde."
        );

        if (parsed.status === 404) {
          setFinancing(null);
          setError(
            "Financiamento não encontrado. Ele pode ter sido removido ou pertence a outro usuário."
          );
        } else {
          handleApiError(
            err,
            "Erro ao carregar detalhes do financiamento. Tente novamente mais tarde."
          );
        }

        console.error(err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [id, handleApiError]
  );

  useEffect(() => {
    // Mesmo padrão adotado em CardDetails.jsx: busca inicial em função async no efeito
    async function fetchFinancing() {
      await loadFinancing();
    }

    fetchFinancing();
  }, [loadFinancing]);

  useEffect(() => {
    if (showForm) {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [showForm, editingPaymentId]);

  const payments = sortPaymentsByDateDesc(financing?.payments ?? []);
  const summary = paymentsSummary(payments, financing?.installments);

  const nextParcel =
    payments
      .filter((payment) => payment.ordinary)
      .reduce((last, payment) => Math.max(last, Number(payment.parcel) || 0), 0) + 1;

  const currentPayment = editingPaymentId
    ? payments.find((payment) => payment.id === editingPaymentId)
    : null;

  // `parcel` nunca é enviado: a API calcula (próxima parcela em ordinary, 0 caso contrário).
  const parcelPreview = currentPayment
    ? currentPayment.parcel
    : form.ordinary
      ? nextParcel
      : 0;

  const updateField = (field) => (e) => {
    const { value } = e.target;
    setForm((prev) => ({ ...prev, [field]: value }));
    setFormErrors({});
  };

  const toggleOrdinary = (e) => {
    const { checked } = e.target;
    setForm((prev) => ({ ...prev, ordinary: checked }));
    setFormErrors({});
  };

  const openCreateForm = () => {
    setEditingPaymentId(null);
    setForm(emptyPayment());
    setFormErrors({});
    setError(null);
    setSuccess(null);
    setShowForm(true);
  };

  const openEditForm = (payment) => {
    setEditingPaymentId(payment.id);
    setForm({
      ordinary: Boolean(payment.ordinary),
      payment_date: payment.payment_date ?? "",
      paid_parcels: String(payment.paid_parcels ?? 0),
      amortization: payment.amortization ?? "0.00",
      interest: payment.interest ?? "0.00",
      insurance: payment.insurance ?? "0.00",
      fees: payment.fees ?? "0.00",
      adjustment: payment.adjustment ?? "0.00",
      monetary_correction: payment.monetary_correction ?? "0.00",
    });
    setFormErrors({});
    setError(null);
    setSuccess(null);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingPaymentId(null);
    setForm(emptyPayment());
    setFormErrors({});
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormErrors({});
    setError(null);
    setSuccess(null);

    const payload = {
      ordinary: form.ordinary,
      payment_date: form.payment_date,
      paid_parcels: form.paid_parcels,
      amortization: form.amortization,
      interest: form.interest,
      insurance: form.insurance,
      fees: form.fees,
      adjustment: form.adjustment,
      monetary_correction: form.monetary_correction,
    };

    try {
      if (editingPaymentId) {
        await updatePayment(id, editingPaymentId, payload);
        setSuccess("Pagamento atualizado com sucesso.");
      } else {
        const created = await createPayment(id, payload);
        setSuccess(
          `Pagamento de ${formatCurrency(paymentTotal(created ?? payload))} registrado em ${formatDate(
            created?.payment_date ?? form.payment_date
          )}.`
        );
      }

      closeForm();
      await loadFinancing(true);
    } catch (err) {
      const parsed = parseApiError(err, "Erro ao salvar o pagamento. Tente novamente.");

      if (parsed.unauthorized) {
        handleApiError(err, "Erro ao salvar o pagamento. Tente novamente.");
      } else {
        setFormErrors(parsed.fieldErrors);

        if (Object.keys(parsed.fieldErrors).length === 0) {
          setError(
            parsed.status === 404
              ? "Financiamento ou pagamento não encontrado. Atualize a página e tente novamente."
              : parsed.message
          );
        }
      }

      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePayment = async (payment) => {
    const confirmed = window.confirm(
      `Deseja realmente excluir o pagamento de ${formatDate(payment.payment_date)}?`
    );
    if (!confirmed) return;

    setDeletingId(payment.id);
    setError(null);
    setSuccess(null);

    try {
      await deletePayment(id, payment.id);
      setSuccess(`Pagamento de ${formatDate(payment.payment_date)} excluído com sucesso.`);
      await loadFinancing(true);
    } catch (err) {
      const parsed = parseApiError(err, "Erro ao excluir pagamento. Tente novamente.");

      if (parsed.unauthorized) {
        handleApiError(err, "Erro ao excluir pagamento. Tente novamente.");
      } else {
        setError(
          parsed.status === 404
            ? "Pagamento não encontrado. Ele pode ter sido removido. Atualize a página."
            : parsed.message
        );
      }

      console.error(err);
    } finally {
      setDeletingId(null);
    }
  };

  if (loading && !financing) {
    return (
      <div className="center-container">
        <Loader2 className="animate-spin" size={48} />
        <p>Carregando detalhes do financiamento...</p>
      </div>
    );
  }

  return (
    <div className="page-container">
      <header className="page-header">
        <div className="header-content">
          <button className="btn-secondary btn-back" onClick={() => navigate("/financings")}>
            <ArrowLeft size={18} />
            <span>Voltar para Financiamentos</span>
          </button>
          <button
            className="btn-primary"
            onClick={() => (showForm && !editingPaymentId ? closeForm() : openCreateForm())}
          >
            {showForm && !editingPaymentId ? <X size={18} /> : <Plus size={18} />}
            <span>{showForm && !editingPaymentId ? "Cancelar" : "Novo Pagamento"}</span>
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

      {!financing && !loading && (
        <div className="empty-panel">
          <HandCoins size={48} opacity={0.2} />
          <p>Não foi possível exibir os dados deste financiamento.</p>
          <button className="btn-secondary btn-back" onClick={() => navigate("/financings")}>
            <ArrowLeft size={18} />
            <span>Voltar para Financiamentos</span>
          </button>
        </div>
      )}

      {financing && (
        <div className="financing-details-card">
          <div className="financing-header-info">
            <div className="financing-icon-large">
              <HandCoins size={36} />
            </div>
            <div>
              <h1>{financing.name}</h1>
              <span className="financing-type-badge">Financiamento</span>
            </div>
          </div>

          <div className="financing-values">
            <div className="value-block">
              <span className="value-label">Valor financiado</span>
              <span className="value-amount">{formatCurrency(financing.borrowed_value)}</span>
            </div>
            <div className="value-block">
              <span className="value-label">Parcelas</span>
              <span className="value-amount">{financing.installments}</span>
            </div>
          </div>

          <section className="summary-section">
            <h2>
              <PiggyBank size={20} />
              <span>Resumo</span>
            </h2>

            <div className="summary-grid">
              <div className="summary-item">
                <span className="summary-label">Total amortizado</span>
                <span className="summary-value">{formatCurrency(summary.totalAmortized)}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Total pago</span>
                <span className="summary-value">{formatCurrency(summary.totalPaid)}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Parcelas pagas</span>
                <span className="summary-value">
                  {summary.paidParcels} de {financing.installments}
                </span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Parcelas restantes</span>
                <span className="summary-value">{summary.remainingParcels}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Pagamentos registrados</span>
                <span className="summary-value">{summary.count}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Último pagamento</span>
                <span className="summary-value">
                  {summary.lastPaymentDate ? formatDate(summary.lastPaymentDate) : "—"}
                </span>
              </div>
            </div>

            <p className="summary-hint">
              O total pago não inclui a correção monetária ({formatCurrency(summary.totalMonetaryCorrection)}),
              que é somada ao saldo devedor pelo banco.
            </p>

            <div className="progress-block">
              <div className="progress-label">
                <span>Progresso do financiamento</span>
                <span>{summary.progress.toFixed(1)}%</span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-bar"
                  style={{ width: `${summary.progress}%` }}
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(summary.progress)}
                />
              </div>
            </div>
          </section>

          <section className="payments-section">
            <h2>
              <CalendarDays size={20} />
              <span>Pagamentos</span>
            </h2>

            {showForm && (
              <section className="payment-form-section" ref={formRef}>
                <h2>
                  <Plus size={20} />
                  <span>{editingPaymentId ? "Editar Pagamento" : "Registrar Pagamento"}</span>
                </h2>

                <form onSubmit={handleSubmitPayment} className="payment-form">
                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="payment_date">Data do pagamento</label>
                      <input
                        id="payment_date"
                        type="date"
                        value={form.payment_date}
                        onChange={updateField("payment_date")}
                        required
                      />
                      {formErrors.payment_date && (
                        <span className="field-error">{formErrors.payment_date[0]}</span>
                      )}
                    </div>

                    <div className="form-group">
                      <label htmlFor="paid_parcels">Parcelas pagas</label>
                      <input
                        id="paid_parcels"
                        type="number"
                        min="0"
                        step="1"
                        value={form.paid_parcels}
                        onChange={updateField("paid_parcels")}
                      />
                      {formErrors.paid_parcels && (
                        <span className="field-error">{formErrors.paid_parcels[0]}</span>
                      )}
                    </div>
                  </div>

                  <div className="payment-ordinary-row">
                    <label className="checkbox-field" htmlFor="ordinary">
                      <input
                        id="ordinary"
                        type="checkbox"
                        checked={form.ordinary}
                        onChange={toggleOrdinary}
                      />
                      <span>Pagamento ordinário (parcela regular)</span>
                    </label>
                    <span className="form-hint">
                      Parcela calculada pela API: <strong>{parcelPreview}</strong>. Em pagamentos
                      ordinários é a próxima parcela; em não ordinários é 0.
                    </span>
                  </div>

                  <div className="money-grid">
                    {PAYMENT_MONEY_FIELDS.map((field) => (
                      <div className="form-group" key={field}>
                        <label htmlFor={field}>{PAYMENT_MONEY_FIELD_LABELS[field]} (R$)</label>
                        <input
                          id={field}
                          type="number"
                          min="0"
                          step="0.01"
                          value={form[field]}
                          onChange={updateField(field)}
                        />
                        {formErrors[field] && (
                          <span className="field-error">{formErrors[field][0]}</span>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="form-actions">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={closeForm}
                      disabled={submitting}
                    >
                      Cancelar
                    </button>
                    <button type="submit" className="btn-primary" disabled={submitting}>
                      {submitting ? (
                        <Loader2 className="animate-spin" size={18} />
                      ) : (
                        <Plus size={18} />
                      )}
                      <span>{editingPaymentId ? "Salvar Pagamento" : "Registrar Pagamento"}</span>
                    </button>
                  </div>
                </form>
              </section>
            )}

            {payments.length === 0 ? (
              <div className="empty-panel">
                <CalendarDays size={40} opacity={0.2} />
                <p>Nenhum pagamento registrado neste financiamento.</p>
              </div>
            ) : (
              <ul className="payments-list">
                {payments.map((payment) => (
                  <li key={payment.id} className="payment-row">
                    <div className="payment-head">
                      <div className="payment-title">
                        <CalendarDays size={16} />
                        <span className="payment-date">{formatDate(payment.payment_date)}</span>
                        <span
                          className={`payment-badge ${payment.ordinary ? "ordinary" : "extra"}`}
                        >
                          {payment.ordinary ? "Ordinário" : "Extraordinário"}
                        </span>
                        <span className="payment-parcel">
                          Parcela {payment.parcel} · {payment.paid_parcels} paga(s)
                        </span>
                      </div>

                      <div className="payment-actions">
                        <button
                          type="button"
                          className="btn-secondary btn-row"
                          onClick={() => openEditForm(payment)}
                          disabled={submitting || deletingId === payment.id}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="btn-secondary btn-row btn-delete-payment"
                          onClick={() => handleDeletePayment(payment)}
                          disabled={deletingId === payment.id}
                          title="Excluir pagamento"
                        >
                          {deletingId === payment.id ? (
                            <Loader2 className="animate-spin" size={16} />
                          ) : (
                            <Trash2 size={16} />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="payment-amounts">
                      {PAYMENT_MONEY_FIELDS.map((field) => (
                        <div key={field} className="payment-amount">
                          <span className="payment-amount-label">
                            {PAYMENT_MONEY_FIELD_LABELS[field]}
                          </span>
                          <span className="payment-amount-value">
                            {formatCurrency(payment[field])}
                          </span>
                        </div>
                      ))}
                      <div className="payment-amount payment-amount-total">
                        <span className="payment-amount-label">Total do pagamento</span>
                        <span className="payment-amount-value">
                          {formatCurrency(paymentTotal(payment))}
                        </span>
                      </div>
                      {Number(payment.monetary_correction) > 0 && (
                        <p className="payment-total-hint">
                          A correção monetária não entra no total: o banco soma esse valor ao saldo
                          devedor.
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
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
          display: inline-flex;
          align-items: center;
          gap: 8px;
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

        .btn-back {
          padding: 8px 14px;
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

        .empty-panel {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 16px;
          padding: 48px 0;
          color: var(--text);
          text-align: center;
        }

        .financing-details-card {
          background-color: var(--bg);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 32px;
          text-align: left;
          display: flex;
          flex-direction: column;
          gap: 32px;
        }

        .financing-header-info {
          display: flex;
          align-items: center;
          gap: 20px;
        }

        .financing-icon-large {
          width: 72px;
          height: 72px;
          border-radius: 16px;
          background-color: var(--accent-bg);
          color: var(--accent);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .financing-header-info h1 {
          margin: 0 0 8px;
          font-size: 28px;
        }

        .financing-type-badge {
          font-size: 12px;
          font-weight: 600;
          letter-spacing: 0.5px;
          text-transform: uppercase;
          color: var(--accent);
          background-color: var(--accent-bg);
          border-radius: 999px;
          padding: 4px 10px;
        }

        .financing-values {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 16px;
          padding: 20px;
          border-radius: 12px;
          background-color: var(--code-bg);
        }

        .value-block {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .value-label {
          font-size: 14px;
          color: var(--text);
        }

        .value-amount {
          font-size: 22px;
          font-weight: 600;
          color: var(--text-h);
          font-family: var(--mono);
        }

        .summary-section h2,
        .payments-section h2,
        .payment-form-section h2 {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 20px;
          margin: 0 0 16px;
        }

        .summary-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
          gap: 16px;
        }

        .summary-item {
          display: flex;
          flex-direction: column;
          gap: 4px;
          padding: 16px;
          border: 1px solid var(--border);
          border-radius: 12px;
          background-color: var(--bg);
        }

        .summary-label {
          font-size: 13px;
          color: var(--text);
        }

        .summary-value {
          font-size: 18px;
          font-weight: 600;
          color: var(--text-h);
          font-family: var(--mono);
        }

        .summary-hint {
          margin: 12px 0 0;
          font-size: 13px;
          color: var(--text);
        }

        .progress-block {
          display: flex;
          flex-direction: column;
          gap: 8px;
          margin-top: 20px;
        }

        .progress-label {
          display: flex;
          justify-content: space-between;
          font-size: 14px;
          color: var(--text);
        }

        .progress-track {
          height: 10px;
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

        .payments-list {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .payment-row {
          border: 1px solid var(--border);
          border-radius: 12px;
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .payment-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
        }

        .payment-title {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
          color: var(--text-h);
        }

        .payment-date {
          font-weight: 600;
        }

        .payment-badge {
          font-size: 12px;
          font-weight: 600;
          border-radius: 999px;
          padding: 2px 10px;
        }

        .payment-badge.ordinary {
          color: #22c55e;
          background-color: rgba(34, 197, 94, 0.12);
        }

        .payment-badge.extra {
          color: #f59e0b;
          background-color: rgba(245, 158, 11, 0.12);
        }

        .payment-parcel {
          font-size: 13px;
          color: var(--text);
        }

        .payment-actions {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .btn-row {
          padding: 6px 12px;
          font-size: 14px;
        }

        .btn-delete-payment {
          color: #ff3b3b;
          border-color: rgba(255, 59, 59, 0.4);
        }

        .btn-delete-payment:hover {
          background-color: rgba(255, 59, 59, 0.1);
          color: #ff3b3b;
        }

        .payment-amounts {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
          gap: 12px;
          padding-top: 12px;
          border-top: 1px solid var(--border);
        }

        .payment-amount {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .payment-amount-label {
          font-size: 12px;
          color: var(--text);
        }

        .payment-amount-value {
          font-size: 15px;
          color: var(--text-h);
          font-family: var(--mono);
        }

        .payment-amount-total .payment-amount-value {
          font-weight: 700;
          color: var(--accent);
        }

        .payment-total-hint {
          grid-column: 1 / -1;
          margin: 0;
          font-size: 12px;
          color: var(--text);
        }

        .payment-form-section {
          border: 1px solid var(--accent-border);
          border-radius: 12px;
          padding: 24px;
          background-color: var(--bg);
          margin-bottom: 24px;
        }

        .payment-form {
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

        .payment-ordinary-row {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .checkbox-field {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 14px;
          color: var(--text-h);
          cursor: pointer;
        }

        .checkbox-field input {
          width: 18px;
          height: 18px;
          accent-color: var(--accent);
        }

        .form-hint {
          font-size: 13px;
          color: var(--text);
        }

        .money-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 16px;
        }

        .form-actions {
          display: flex;
          justify-content: flex-end;
          gap: 12px;
        }

        @media (max-width: 768px) {
          .form-row {
            grid-template-columns: 1fr;
          }

          .financing-details-card {
            padding: 20px;
          }

          .payment-head {
            flex-direction: column;
            align-items: flex-start;
          }

          .header-content {
            flex-direction: column;
            align-items: flex-start;
          }
        }
      `}</style>
    </div>
  );
}
