import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import {
  createInvestment,
  INVESTMENT_KIND_OPTIONS,
  INVESTMENT_BUCKET_OPTIONS,
  INVESTMENT_TYPE_OPTIONS,
} from "../services/investments";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";

function buildEmptyForm(defaultAccountId) {
  return {
    name: "",
    account_id: defaultAccountId ? String(defaultAccountId) : "",
    type: "VariableInvestment",
    invested_amount: "",
    current_amount: "",
    shares_total: "",
    kind: "stock",
    bucket: "freedom",
  };
}

/**
 * Formulário de criação de investimento compartilhado entre a listagem de
 * investimentos e o detalhe da conta (onde a conta já vem fixa).
 *
 * Concentra aqui as regras de validação/erro (`422` por campo, `404` de conta
 * inválida e `401` via `useApiErrorHandler`), no mesmo padrão do `TransferForm`.
 *
 * `onSuccess(created)` recebe o investimento criado (pode vir `null`, quando a
 * API responde sem corpo e a tela precisa recarregar a listagem).
 */
export default function InvestmentForm({
  accounts = [],
  defaultAccountId = "",
  lockAccount = false,
  title = "Novo Investimento",
  onSuccess,
  onCancel,
}) {
  const [form, setForm] = useState(() => buildEmptyForm(defaultAccountId));
  const [formErrors, setFormErrors] = useState({});
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleApiError = useApiErrorHandler(setError);

  const lockedAccountId = defaultAccountId ? String(defaultAccountId) : "";

  const updateField = (field) => (e) => {
    const { value } = e.target;
    setForm((prev) => ({ ...prev, [field]: value }));
    setFormErrors({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormErrors({});
    setError(null);

    try {
      const payload = lockAccount
        ? { ...form, account_id: lockedAccountId }
        : form;
      const created = await createInvestment(payload);
      onSuccess?.(created);
    } catch (err) {
      const parsed = parseApiError(err, "Erro ao criar investimento. Tente novamente.");

      if (parsed.unauthorized) {
        handleApiError(err, "Erro ao criar investimento. Tente novamente.");
      } else {
        setFormErrors(parsed.fieldErrors);
        setError(
          parsed.status === 404
            ? "Conta não encontrada ou pertence a outro usuário. Atualize as contas e tente novamente."
            : parsed.message
        );
      }

      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="create-investment-card">
      <h3>{title}</h3>

      {error && <div className="error-message">{error}</div>}

      <form onSubmit={handleSubmit} className="create-form">
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="name">Nome / Ticker</label>
            <input
              id="name"
              type="text"
              placeholder="Ex: PETR4"
              value={form.name}
              onChange={updateField("name")}
              disabled={submitting}
              required
            />
            {formErrors.name && (
              <span className="field-error">Nome {formErrors.name[0]}</span>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="account_id">Conta</label>
            <select
              id="account_id"
              value={lockAccount ? lockedAccountId : form.account_id}
              onChange={updateField("account_id")}
              disabled={submitting || lockAccount}
              required
            >
              {!lockAccount && <option value="">Selecione uma conta</option>}
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
            {!lockAccount && accounts.length === 0 && (
              <span className="form-hint">
                Nenhuma conta encontrada. Cadastre uma conta antes de criar um investimento.
              </span>
            )}
            {formErrors.account_id && (
              <span className="field-error">{formErrors.account_id[0]}</span>
            )}
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="type">Classe</label>
            <select
              id="type"
              value={form.type}
              onChange={updateField("type")}
              disabled={submitting}
            >
              {INVESTMENT_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <span className="form-hint">
              A classe (renda fixa/variável) não pode ser alterada depois da criação.
            </span>
          </div>

          <div className="form-group">
            <label htmlFor="kind">Tipo do ativo</label>
            <select
              id="kind"
              value={form.kind}
              onChange={updateField("kind")}
              disabled={submitting}
            >
              {INVESTMENT_KIND_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {formErrors.kind && (
              <span className="field-error">{formErrors.kind[0]}</span>
            )}
          </div>
        </div>


        <div className="form-row">
          <div className="form-group">
            <label htmlFor="bucket">Bucket</label>
            <select
              id="bucket"
              value={form.bucket}
              onChange={updateField("bucket")}
              disabled={submitting}
            >
              {INVESTMENT_BUCKET_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="shares_total">Cotas</label>
            <input
              id="shares_total"
              type="number"
              min="0"
              step="1"
              placeholder="Ex: 10"
              value={form.shares_total}
              onChange={updateField("shares_total")}
              disabled={submitting}
            />
            {formErrors.shares_total && (
              <span className="field-error">{formErrors.shares_total[0]}</span>
            )}
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="invested_amount">Valor investido (R$)</label>
            <input
              id="invested_amount"
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={form.invested_amount}
              onChange={updateField("invested_amount")}
              disabled={submitting}
            />
            {formErrors.invested_amount && (
              <span className="field-error">{formErrors.invested_amount[0]}</span>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="current_amount">Valor atual (R$)</label>
            <input
              id="current_amount"
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={form.current_amount}
              onChange={updateField("current_amount")}
              disabled={submitting}
            />
            {formErrors.current_amount && (
              <span className="field-error">{formErrors.current_amount[0]}</span>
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
            {submitting ? <Loader2 className="animate-spin" size={18} /> : <Plus size={18} />}
            <span>Salvar Investimento</span>
          </button>
        </div>
      </form>

      <style>{`
        .create-investment-card {
          background-color: var(--bg);
          border: 1px solid var(--accent-border);
          border-radius: 16px;
          padding: 24px;
          margin-bottom: 24px;
          box-shadow: var(--shadow);
          text-align: left;
          animation: investmentFormSlideDown 0.3s ease-out;
        }

        @keyframes investmentFormSlideDown {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .create-investment-card h3 {
          margin-top: 0;
          margin-bottom: 20px;
          font-size: 18px;
          color: var(--text-h);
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

        .form-group input:disabled,
        .form-group select:disabled {
          opacity: 0.7;
          cursor: not-allowed;
        }

        .field-error {
          font-size: 14px;
          color: #ff3b3b;
        }

        .form-hint {
          font-size: 13px;
          color: var(--text);
        }

        .form-actions {
          display: flex;
          justify-content: flex-end;
          gap: 12px;
          margin-top: 8px;
        }

        .btn-primary {
          display: inline-flex;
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

        .error-message {
          background-color: rgba(255, 59, 59, 0.1);
          color: #ff3b3b;
          padding: 16px;
          border-radius: 8px;
          margin-bottom: 20px;
          text-align: left;
        }

        .animate-spin {
          animation: investmentFormSpin 1s linear infinite;
        }

        @keyframes investmentFormSpin {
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

