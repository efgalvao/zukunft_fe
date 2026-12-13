import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Target, Loader2, ArrowLeft, CheckCircle2, Save, PieChart } from "lucide-react";
import {
  getPortfolioTargets,
  createPortfolioTargets,
  updatePortfolioTargets,
} from "../services/portfolio";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";

function formatCurrency(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(value) || 0);
}

function formatPercentage(value) {
  return `${(Number(value) || 0).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

// Mantém as barras dentro do track quando a API devolve percentuais fora de 0–100.
function clampPercentage(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(100, Math.max(0, parsed));
}

/**
 * O formulário parte das metas persistidas (`targets`) — as classes sem meta
 * começam vazias para não sugerirem um valor que não existe no back-end.
 */
function buildFormValues(report) {
  if (!report) return {};

  const persisted = new Map(
    (report.targets ?? []).map((target) => [target.kind, target.target_percentage])
  );

  return (report.classes ?? []).reduce((values, assetClass) => {
    const persistedValue = persisted.get(assetClass.kind);
    values[assetClass.kind] =
      persistedValue === undefined ? "" : String(Number(persistedValue));
    return values;
  }, {});
}

export default function PortfolioTargets() {
  const navigate = useNavigate();

  const [report, setReport] = useState(null);
  const [form, setForm] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleApiError = useApiErrorHandler(setError);

  const loadTargets = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        setError(null);
        const data = await getPortfolioTargets();
        setReport(data);
        setForm(buildFormValues(data));
      } catch (err) {
        handleApiError(err, "Erro ao carregar as metas do portfólio. Tente novamente mais tarde.");
        console.error(err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    async function fetchData() {
      await loadTargets();
    }

    fetchData();
  }, [loadTargets]);

  const hasTargets = (report?.targets?.length ?? 0) > 0;

  const totalPercentage = useMemo(
    () =>
      Object.values(form).reduce((total, value) => {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? total + parsed : total;
      }, 0),
    [form]
  );

  const totalIsValid = Math.abs(totalPercentage - 100) < 0.005;

  const handleChange = (kind) => (e) => {
    const { value } = e.target;
    setForm((prev) => ({ ...prev, [kind]: value }));
    setError(null);
    setSuccess(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const saved = hasTargets
        ? await updatePortfolioTargets(form)
        : await createPortfolioTargets(form);

      if (saved) {
        setReport(saved);
        setForm(buildFormValues(saved));
      } else {
        await loadTargets(true);
      }

      setSuccess(hasTargets ? "Metas atualizadas com sucesso." : "Metas criadas com sucesso.");
    } catch (err) {
      const parsed = parseApiError(err, "Erro ao salvar as metas do portfólio. Tente novamente.");

      if (parsed.unauthorized) {
        handleApiError(err, "Erro ao salvar as metas do portfólio. Tente novamente.");
      } else {
        // `422` (soma ≠ 100 / classe inválida) vem em `error`, sem `fieldErrors`.
        setError(parsed.message);
      }

      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !report) {
    return (
      <div className="center-container">
        <Loader2 className="animate-spin" size={48} />
        <p>Carregando metas do portfólio...</p>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="page-container">
        <style>{`
          .page-container {
            max-width: 1126px;
            margin: 0 auto;
            padding: 40px 20px;
            flex-grow: 1;
          }

          .btn-secondary {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            background-color: transparent;
            color: var(--text);
            border: 1px solid var(--border);
            padding: 8px 14px;
            border-radius: 8px;
            font-size: 15px;
            font-weight: 500;
            cursor: pointer;
          }

          .btn-secondary:hover {
            background-color: var(--social-bg);
            color: var(--text-h);
          }

          .btn-back {
            margin-bottom: 24px;
          }

          .error-message {
            background-color: rgba(255, 59, 59, 0.1);
            color: #ff3b3b;
            padding: 16px;
            border-radius: 8px;
            text-align: left;
          }
        `}</style>
        <button className="btn-secondary btn-back" onClick={() => navigate("/investments")}>
          <ArrowLeft size={18} />
          <span>Voltar para investimentos</span>
        </button>
        <div className="error-message">{error || "Não foi possível carregar as metas."}</div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <button className="btn-secondary btn-back" onClick={() => navigate("/investments")}>
        <ArrowLeft size={18} />
        <span>Voltar para investimentos</span>
      </button>

      <header className="page-header">
        <div className="header-content">
          <div className="header-title">
            <div className="header-icon">
              <Target size={26} />
            </div>
            <div>
              <h1>Metas de Portfólio</h1>
              <p>Defina o percentual alvo de cada classe de ativo.</p>
            </div>
          </div>
          <div className="summary-item">
            <span className="summary-label">Patrimônio atual</span>
            <span className="summary-value">{formatCurrency(report.total_patrimony)}</span>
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

      <div className="classes-grid">
        {report.classes.map((assetClass) => (
          <div className="class-card" key={assetClass.kind}>
            <div className="class-head">
              <h3>{assetClass.kind_human}</h3>
              <span
                className={`deviation ${Number(assetClass.deviation) < 0 ? "negative" : "positive"}`}
                title="Desvio entre o percentual real e a meta"
              >
                {Number(assetClass.deviation) > 0 ? "+" : ""}
                {formatPercentage(assetClass.deviation)}
              </span>
            </div>

            <div className="class-values">
              <div className="class-value class-value-wide">
                <span className="summary-label">Valor alocado</span>
                <span className="class-value-number">
                  {formatCurrency(assetClass.total_value)}
                </span>
              </div>
              <div className="class-value">
                <span className="summary-label">% real</span>
                <span className="class-value-number">
                  {formatPercentage(assetClass.real_percentage)}
                </span>
              </div>
              <div className="class-value">
                <span className="summary-label">% meta atual</span>
                <span className="class-value-number">
                  {formatPercentage(assetClass.target_percentage)}
                </span>
              </div>
            </div>

            <div className="progress-track">
              <div
                className="progress-bar"
                style={{ width: `${clampPercentage(assetClass.real_percentage)}%` }}
              />
              <div
                className="progress-marker"
                style={{ left: `${clampPercentage(assetClass.target_percentage)}%` }}
              />
            </div>

            <div className="form-group">
              <label htmlFor={`target-${assetClass.kind}`}>Nova meta (%)</label>
              <input
                id={`target-${assetClass.kind}`}
                type="number"
                min="0"
                max="100"
                step="0.01"
                placeholder="0.00"
                value={form[assetClass.kind] ?? ""}
                onChange={handleChange(assetClass.kind)}
                disabled={submitting}
              />
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="targets-form">
        <div className="total-row">
          <div className="total-info">
            <PieChart size={20} />
            <span>Total das metas</span>
          </div>
          <span className={`total-value ${totalIsValid ? "valid" : "invalid"}`}>
            {formatPercentage(totalPercentage)}
          </span>
        </div>

        <span className={`form-hint ${totalIsValid ? "" : "warning"}`}>
          {totalIsValid
            ? "Soma válida: exatamente 100%."
            : "A soma das metas precisa ser exatamente 100%. As classes não enviadas mantêm a meta atual."}
        </span>

        <div className="form-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setForm(buildFormValues(report))}
            disabled={submitting}
          >
            Restaurar
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
            <span>{hasTargets ? "Atualizar metas" : "Criar metas"}</span>
          </button>
        </div>
      </form>

      <style>{`
        .page-container {
          max-width: 1126px;
          margin: 0 auto;
          padding: 40px 20px;
          flex-grow: 1;
        }

        .btn-back {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 15px;
          padding: 8px 14px;
          margin-bottom: 24px;
        }

        .page-header {
          margin-bottom: 24px;
        }

        .header-content {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 16px;
        }

        .header-title {
          display: flex;
          align-items: center;
          gap: 16px;
        }

        .header-icon {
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

        .page-header h1 {
          margin: 0 0 6px;
        }

        .page-header p {
          margin: 0;
          color: var(--text);
          font-size: 16px;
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
          display: flex;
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

        .btn-primary:disabled,
        .btn-secondary:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .summary-item {
          display: flex;
          flex-direction: column;
          gap: 4px;
          padding: 12px 16px;
          border: 1px solid var(--border);
          border-radius: 12px;
          background-color: var(--code-bg);
        }

        .summary-label {
          font-size: 13px;
          color: var(--text);
        }

        .summary-value {
          font-size: 20px;
          font-weight: 600;
          color: var(--text-h);
          font-family: var(--mono);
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

        .classes-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          gap: 20px;
          margin-bottom: 24px;
        }

        .class-card {
          display: flex;
          flex-direction: column;
          gap: 16px;
          padding: 20px;
          border: 1px solid var(--border);
          border-radius: 16px;
          background-color: var(--bg);
          text-align: left;
        }

        .class-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
        }

        .class-head h3 {
          margin: 0;
          font-size: 17px;
          color: var(--text-h);
        }

        .deviation {
          font-size: 13px;
          font-weight: 600;
          font-family: var(--mono);
          border-radius: 999px;
          padding: 4px 10px;
        }

        .deviation.positive {
          color: #22c55e;
          background-color: rgba(34, 197, 94, 0.12);
        }

        .deviation.negative {
          color: #ff3b3b;
          background-color: rgba(255, 59, 59, 0.1);
        }

        .class-values {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px 20px;
        }

        .class-value {
          display: flex;
          flex-direction: column;
          gap: 4px;
          min-width: 0; /* impede que o conteúdo force overflow da coluna */
        }

        .class-value-wide {
          grid-column: 1 / -1; /* valor monetário ocupa a linha inteira */
        }

        .class-value-number {
          font-size: 15px;
          font-weight: 600;
          color: var(--text-h);
          font-family: var(--mono);
          white-space: nowrap; /* valor em R$ não quebra nem encosta no adjacente */
        }

        .progress-track {
          position: relative;
          height: 8px;
          border-radius: 999px;
          background-color: var(--code-bg);
          border: 1px solid var(--border);
          overflow: hidden;
        }

        .progress-bar {
          height: 100%;
          background-color: var(--accent);
          border-radius: 999px;
          transition: width 0.3s;
        }

        .progress-marker {
          position: absolute;
          top: -2px;
          bottom: -2px;
          width: 2px;
          background-color: var(--text-h);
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

        .targets-form {
          display: flex;
          flex-direction: column;
          gap: 16px;
          padding: 24px;
          border: 1px solid var(--accent-border);
          border-radius: 16px;
          background-color: var(--bg);
          box-shadow: var(--shadow);
          text-align: left;
        }

        .total-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
        }

        .total-info {
          display: flex;
          align-items: center;
          gap: 8px;
          color: var(--text-h);
          font-size: 16px;
          font-weight: 500;
        }

        .total-value {
          font-size: 24px;
          font-weight: 700;
          font-family: var(--mono);
        }

        .total-value.valid {
          color: #22c55e;
        }

        .total-value.invalid {
          color: #ff3b3b;
        }

        .form-hint {
          font-size: 13px;
          color: var(--text);
        }

        .form-hint.warning {
          color: #f59e0b;
        }

        .form-actions {
          display: flex;
          justify-content: flex-end;
          gap: 12px;
        }

        @media (max-width: 768px) {
          .classes-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
