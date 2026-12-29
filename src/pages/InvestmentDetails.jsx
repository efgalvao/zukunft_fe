import { useCallback, useMemo, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import {
  TrendingUp,
  Loader2,
  ArrowLeft,
  Plus,
  Pencil,
  RefreshCw,
  CheckCircle2,
  Layers,
  Coins,
  Banknote,
  CircleDollarSign,
  Landmark,
} from "lucide-react";
import {
  getInvestment,
  updateInvestment,
  updateQuote,
  liquidateInvestment,
  createNegotiation,
  createPosition,
  createDividend,
  createInterestOnEquity,
  INVESTMENT_KIND_OPTIONS,
  INVESTMENT_BUCKET_OPTIONS,
  NEGOTIATION_KIND_OPTIONS,
  NEGOTIATION_GROUP_OPTIONS,
  investmentKindLabel,
  investmentBucketLabel,
  investmentTypeLabel,
  negotiationKindLabel,
} from "../services/investments";
import { getAccountsReference } from "../services/referenceData";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";
import { useAsyncData } from "../hooks/useAsyncData";
import { formatCurrency, formatDate, formatShares, today } from "../utils/format";

const TABS = [
  { key: "negotiations", label: "Negociações", icon: Layers },
  { key: "positions", label: "Posições", icon: TrendingUp },
  { key: "dividends", label: "Dividendos", icon: Coins },
  { key: "interests", label: "JCP", icon: Banknote },
];

// Cada aba lê uma coleção diferente do `show`; `interests` é o único nome divergente.
const COLLECTION_KEYS = {
  negotiations: "negotiations",
  positions: "positions",
  dividends: "dividends",
  interests: "interests_on_equities",
};

const EMPTY_MESSAGES = {
  negotiations: "Nenhuma negociação registrada para este investimento.",
  positions: "Nenhuma posição registrada para este investimento.",
  dividends: "Nenhum dividendo registrado para este investimento.",
  interests: "Nenhum lançamento de JCP registrado para este investimento.",
};

const SUBMIT_LABELS = {
  negotiations: "Registrar negociação",
  positions: "Registrar posição",
  dividends: "Registrar dividendo",
  interests: "Registrar JCP",
};

const SUCCESS_MESSAGES = {
  negotiations: "Negociação registrada com sucesso.",
  positions: "Posição registrada com sucesso.",
  dividends: "Dividendo registrado com sucesso.",
  interests: "JCP registrado com sucesso.",
};

const SUB_FORM_FIELDS = {
  negotiations: [
    { name: "kind", label: "Tipo", type: "select", options: NEGOTIATION_KIND_OPTIONS },
    { name: "group", label: "Grupo (opcional)", type: "select", options: NEGOTIATION_GROUP_OPTIONS, optional: true },
    { name: "date", label: "Data", type: "date" },
    { name: "amount", label: "Valor por cota (R$)", type: "number" },
    { name: "shares", label: "Cotas", type: "number", integer: true },
  ],
  positions: [
    { name: "date", label: "Data", type: "date" },
    { name: "amount", label: "Valor por cota (R$)", type: "number" },
    { name: "shares", label: "Cotas", type: "number", integer: true },
  ],
  dividends: [
    { name: "date", label: "Data", type: "date" },
    { name: "amount", label: "Valor por cota (R$)", type: "number" },
    { name: "shares", label: "Cotas", type: "number", integer: true },
  ],
  interests: [
    { name: "date", label: "Data", type: "date" },
    { name: "amount", label: "Valor total (R$)", type: "number" },
  ],
};

const SUB_FORM_HINTS = {
  negotiations:
    "Em renda variável o valor da transação é valor por cota × cotas. \"Resgate total\" também marca o investimento como liquidado.",
  positions: "A posição atualiza o valor atual e a quantidade de cotas do investimento.",
  dividends: "O valor creditado é valor por cota × cotas e gera uma entrada na conta do investimento.",
  interests: "O JCP gera uma entrada (Transaction::Income) na conta do investimento.",
};

function isFixedInvestment(investment) {
  if (!investment) return false;
  // A API envia o STI completo (`Investments::FixedInvestment`); `asset_class` já é derivado dele.
  const type = String(investment.investment_type ?? "").replace("Investments::", "");
  return investment.asset_class === "fixed" || type === "FixedInvestment";
}

function subFormFields(tab, investment) {
  const fields = SUB_FORM_FIELDS[tab] ?? [];

  // Em renda fixa o `amount` da negociação já é o valor total investido, não o valor por cota.
  if (tab !== "negotiations" || !isFixedInvestment(investment)) return fields;

  return fields.map((field) =>
    field.name === "amount" ? { ...field, label: "Valor investido (R$)" } : field
  );
}

function subFormHint(tab, investment) {
  if (tab === "negotiations" && isFixedInvestment(investment)) {
    return "Em renda fixa o valor da transação é o valor investido. \"Resgate total\" também marca o investimento como liquidado.";
  }

  return SUB_FORM_HINTS[tab];
}

function emptySubForm(tab) {
  if (tab === "negotiations") {
    return { kind: "buy", group: "", date: today(), amount: "", shares: "" };
  }

  if (tab === "interests") {
    return { date: today(), amount: "" };
  }

  return { date: today(), amount: "", shares: "" };
}

function emptySubForms() {
  return {
    negotiations: emptySubForm("negotiations"),
    positions: emptySubForm("positions"),
    dividends: emptySubForm("dividends"),
    interests: emptySubForm("interests"),
  };
}

function emptyEditForm() {
  return {
    name: "",
    account_id: "",
    kind: "",
    bucket: "",
    invested_amount: "",
    current_amount: "",
    shares_total: "",
  };
}

function recordTotal(tab, record, isFixed = false) {
  const amount = Number(record.amount);
  const unitAmount = Number.isFinite(amount) ? amount : 0;
  const shares = Number(record.shares);

  // Em JCP e em negociações/posições de renda fixa o `amount` já é o valor total;
  // nas demais coleções é o valor unitário.
  if (tab === "interests") return unitAmount;
  if ((tab === "negotiations" || tab === "positions") && isFixed) return unitAmount;
  if (!Number.isFinite(shares)) return unitAmount;
  return unitAmount * shares;
}

export default function InvestmentDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  // Quando a navegação vem da seção de investimentos de uma conta, o botão
  // "Voltar" retorna para o detalhe dessa conta em vez da listagem geral.
  const fromAccountId = location.state?.fromAccountId;
  const backTarget = fromAccountId ? `/accounts/${fromAccountId}` : "/investments";
  const backLabel = fromAccountId ? "Voltar para a conta" : "Voltar para investimentos";

  const [error, setError] = useState(null);
  const [accountsError, setAccountsError] = useState(null);
  const [success, setSuccess] = useState(null);

  const handleApiError = useApiErrorHandler(setError);

  const [activeTab, setActiveTab] = useState("negotiations");

  // Formulários dos sub-recursos (um por aba)
  const [subForms, setSubForms] = useState(emptySubForms);
  const [subErrors, setSubErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // Ações do cabeçalho (cotação e liquidação)
  const [actionLoading, setActionLoading] = useState(null);

  // Edição do investimento
  const [showEditForm, setShowEditForm] = useState(false);
  const [editForm, setEditForm] = useState(emptyEditForm);
  const [editErrors, setEditErrors] = useState({});
  const [editSubmitting, setEditSubmitting] = useState(false);

  const NOT_FOUND_MESSAGE =
    "Investimento não encontrado. Ele pode ter sido removido ou pertence a outro usuário.";

  /**
   * `404` vira `null` (não é erro de carregamento): a tela mostra o estado
   * "não encontrado" com essa mensagem, como antes da migração.
   */
  const fetchInvestment = useCallback(async () => {
    try {
      return await getInvestment(id);
    } catch (err) {
      const parsed = parseApiError(
        err,
        "Erro ao carregar detalhes do investimento. Tente novamente mais tarde."
      );

      if (parsed.status === 404) return null;

      throw err;
    }
  }, [id]);

  const {
    data: investment,
    loading,
    reload: loadInvestment,
  } = useAsyncData(fetchInvestment, {
    deps: [id],
    initialData: null,
    fallbackMessage: "Erro ao carregar detalhes do investimento. Tente novamente mais tarde.",
    onError: setError,
  });

  const fetchAccounts = useCallback(() => getAccountsReference(), []);

  const { data: accounts } = useAsyncData(fetchAccounts, {
    initialData: [],
    fallbackMessage: "Erro ao carregar as contas disponíveis para o investimento.",
    onError: setAccountsError,
  });

  /**
   * O `show` do investimento só traz `account_id` (api-contract § 7.2), sem o
   * nome do banco/corretora. O nome vem das contas já carregadas para o
   * formulário (cache de referência, sem request extra). As chaves são
   * normalizadas com `String(...)` porque o `id` do JSON:API é string e
   * `account_id` é número — mesmo padrão de `Investments.jsx`.
   */
  const accountId = investment?.account_id ?? null;

  const accountName = useMemo(() => {
    if (accountId == null) return null;

    const account = accounts.find((item) => String(item.id) === String(accountId));
    return account?.name ?? null;
  }, [accounts, accountId]);

  const handleActionError = useCallback(
    (err, fallbackMessage) => {
      const parsed = parseApiError(err, fallbackMessage);

      if (parsed.unauthorized) {
        handleApiError(err, fallbackMessage);
        return;
      }

      setError(
        parsed.status === 404
          ? "Investimento não encontrado. Ele pode ter sido removido ou pertence a outro usuário."
          : parsed.message
      );
    },
    [handleApiError]
  );

  const handleUpdateQuote = async () => {
    setActionLoading("quote");
    setError(null);
    setSuccess(null);

    try {
      await updateQuote(id);
      await loadInvestment({ silent: true });
      setSuccess("Cotação atualizada com sucesso.");
    } catch (err) {
      handleActionError(err, "Erro ao atualizar a cotação do investimento. Tente novamente.");
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleLiquidate = async () => {
    const confirmed = window.confirm(
      `Deseja realmente liquidar o investimento "${investment?.name}"? Ele deixará de aparecer na listagem, mas continuará acessível aqui.`
    );

    if (!confirmed) return;

    setActionLoading("liquidate");
    setError(null);
    setSuccess(null);

    try {
      await liquidateInvestment(id);
      await loadInvestment({ silent: true });
      setSuccess("Investimento liquidado com sucesso.");
    } catch (err) {
      handleActionError(err, "Erro ao liquidar o investimento. Tente novamente.");
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const openEditForm = () => {
    setEditForm({
      name: investment?.name ?? "",
      account_id: investment?.account_id ? String(investment.account_id) : "",
      kind: investment?.kind ?? "",
      bucket: investment?.bucket ?? "",
      invested_amount: investment?.invested_amount ?? "",
      current_amount: investment?.current_amount ?? "",
      shares_total: investment?.shares_total ? String(investment.shares_total) : "",
    });
    setEditErrors({});
    setShowEditForm(true);
  };

  const closeEditForm = () => {
    setShowEditForm(false);
    setEditErrors({});
  };

  const updateEditField = (field) => (e) => {
    const { value } = e.target;
    setEditForm((prev) => ({ ...prev, [field]: value }));
    setEditErrors({});
  };

  const handleUpdateInvestment = async (e) => {
    e.preventDefault();
    setEditSubmitting(true);
    setEditErrors({});
    setError(null);
    setSuccess(null);

    try {
      await updateInvestment(id, editForm);
      await loadInvestment({ silent: true });
      setSuccess("Investimento atualizado com sucesso.");
      closeEditForm();
    } catch (err) {
      const parsed = parseApiError(err, "Erro ao atualizar o investimento. Tente novamente.");

      if (parsed.unauthorized) {
        handleApiError(err, "Erro ao atualizar o investimento. Tente novamente.");
      } else {
        setEditErrors(parsed.fieldErrors);
        setError(
          parsed.status === 404
            ? "Investimento ou conta não encontrados. Atualize os dados e tente novamente."
            : parsed.message
        );
      }

      console.error(err);
    } finally {
      setEditSubmitting(false);
    }
  };

  const updateSubField = (tab, field) => (e) => {
    const { value } = e.target;
    setSubForms((prev) => ({ ...prev, [tab]: { ...prev[tab], [field]: value } }));
    setSubErrors({});
  };

  const handleCreateSubResource = async (e) => {
    e.preventDefault();
    const tab = activeTab;
    setSubmitting(true);
    setSubErrors({});
    setError(null);
    setSuccess(null);

    try {
      if (tab === "negotiations") {
        await createNegotiation(id, subForms.negotiations);
      } else if (tab === "positions") {
        await createPosition(id, subForms.positions);
      } else if (tab === "dividends") {
        await createDividend(id, subForms.dividends);
      } else {
        await createInterestOnEquity(id, subForms.interests);
      }

      // As ações alteram saldo/cotas do investimento: recarrega o detalhe inteiro.
      await loadInvestment({ silent: true });
      setSubForms((prev) => ({ ...prev, [tab]: emptySubForm(tab) }));
      setSuccess(SUCCESS_MESSAGES[tab]);
    } catch (err) {
      const parsed = parseApiError(err, "Erro ao registrar o lançamento. Tente novamente.");

      if (parsed.unauthorized) {
        handleApiError(err, "Erro ao registrar o lançamento. Tente novamente.");
      } else {
        setSubErrors(parsed.fieldErrors);
        setError(
          parsed.status === 404
            ? "Investimento não encontrado. Ele pode ter sido removido ou pertence a outro usuário."
            : parsed.message
        );
      }

      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !investment) {
    return (
      <div className="center-container">
        <Loader2 className="animate-spin" size={48} />
        <p>Carregando investimento...</p>
      </div>
    );
  }

  if (!investment) {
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
        <button className="btn-secondary btn-back" onClick={() => navigate(backTarget)}>
          <ArrowLeft size={18} />
          <span>{backLabel}</span>
        </button>
        <div className="error-message">{error || NOT_FOUND_MESSAGE}</div>
      </div>
    );
  }

  const records = investment[COLLECTION_KEYS[activeTab]] ?? [];
  const subForm = subForms[activeTab];
  const fixedInvestment = isFixedInvestment(investment);
  // Em renda fixa, negociações e posições usam `amount` como valor total, não por cota.
  const isFixedTotalRecord =
    fixedInvestment && (activeTab === "negotiations" || activeTab === "positions");
  const fields = subFormFields(activeTab, investment);

  const summaryItems = [
    { label: "Valor investido", value: formatCurrency(investment.invested_amount) },
    { label: "Valor atual", value: formatCurrency(investment.current_amount) },
    { label: "Preço por cota", value: formatCurrency(investment.current_price_per_share) },
    { label: "Preço médio", value: formatCurrency(investment.average_price) },
    { label: "Cotas", value: formatShares(investment.shares_total) },
  ];

  return (
    <div className="page-container">
      <button className="btn-secondary btn-back" onClick={() => navigate(backTarget)}>
        <ArrowLeft size={18} />
        <span>{backLabel}</span>
      </button>

      <header className="details-header">
        <div className="details-title">
          <div className="investment-icon">
            <TrendingUp size={26} />
          </div>
          <div className="details-title-text">
            <h1>{investment.display_name || investment.name}</h1>
            <p className="details-subtitle">
              <span>{investmentTypeLabel(investment.investment_type)}</span>
              {accountName && (
                <button
                  type="button"
                  className="details-account-link"
                  title="Ver conta · banco / corretora"
                  onClick={() => navigate(`/accounts/${investment.account_id}`)}
                >
                  <Landmark size={16} />
                  <span>{accountName}</span>
                </button>
              )}
            </p>
            <div className="investment-badges">
              <span className="badge">{investmentKindLabel(investment.kind)}</span>
              <span className="badge">{investmentBucketLabel(investment.bucket)}</span>
              {investment.released && <span className="badge badge-released">Liquidado</span>}
            </div>
          </div>
        </div>

        <div className="details-actions">
          <button
            className="btn-secondary"
            onClick={showEditForm ? closeEditForm : openEditForm}
            disabled={actionLoading !== null || submitting}
          >
            <Pencil size={18} />
            <span>{showEditForm ? "Fechar edição" : "Editar"}</span>
          </button>
          {/* `update_quote` busca o ticker na BrAPI (api-contract § 7.5): renda fixa não tem ticker. */}
          {!fixedInvestment && (
            <button
              className="btn-secondary"
              onClick={handleUpdateQuote}
              disabled={actionLoading !== null || submitting}
              title="Busca a cotação atual do ticker e grava uma nova posição"
            >
              {actionLoading === "quote" ? (
                <Loader2 className="animate-spin" size={18} />
              ) : (
                <RefreshCw size={18} />
              )}
              <span>Atualizar cotação</span>
            </button>
          )}
          {!investment.released && (
            <button
              className="btn-danger"
              onClick={handleLiquidate}
              disabled={actionLoading !== null || submitting}
              title="Marca o investimento como liquidado: sai da listagem, mas continua acessível aqui"
            >
              {actionLoading === "liquidate" ? (
                <Loader2 className="animate-spin" size={18} />
              ) : (
                <CircleDollarSign size={18} />
              )}
              <span>Liquidar</span>
            </button>
          )}
        </div>
      </header>

      {(error || accountsError) && (
        <div className="error-message" role="alert">
          {error || accountsError}
        </div>
      )}

      {success && (
        <div className="success-message" role="status">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      <div className="investment-details-card">
        <div className="summary-grid">
          {summaryItems.map((item) => (
            <div className="summary-item" key={item.label}>
              <span className="summary-label">{item.label}</span>
              <span className="summary-value">{item.value}</span>
            </div>
          ))}
        </div>
      </div>

      {showEditForm && (
        <div className="edit-card">
          <h2>Editar investimento</h2>
          <form onSubmit={handleUpdateInvestment} className="edit-form">
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="edit-name">Nome / Ticker</label>
                <input
                  id="edit-name"
                  type="text"
                  value={editForm.name}
                  onChange={updateEditField("name")}
                  disabled={editSubmitting}
                />
                {editErrors.name && (
                  <span className="field-error">Nome {editErrors.name[0]}</span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="edit-account">Conta</label>
                <select
                  id="edit-account"
                  value={editForm.account_id}
                  onChange={updateEditField("account_id")}
                  disabled={editSubmitting}
                >
                  <option value="">Manter a conta atual</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </select>
                {editErrors.account_id && (
                  <span className="field-error">{editErrors.account_id[0]}</span>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="edit-kind">Tipo do ativo</label>
                <select
                  id="edit-kind"
                  value={editForm.kind}
                  onChange={updateEditField("kind")}
                  disabled={editSubmitting}
                >
                  <option value="">Manter o tipo atual</option>
                  {INVESTMENT_KIND_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="edit-bucket">Bucket</label>
                <select
                  id="edit-bucket"
                  value={editForm.bucket}
                  onChange={updateEditField("bucket")}
                  disabled={editSubmitting}
                >
                  <option value="">Manter o bucket atual</option>
                  {INVESTMENT_BUCKET_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="edit-invested">Valor investido (R$)</label>
                <input
                  id="edit-invested"
                  type="number"
                  min="0"
                  step="0.01"
                  value={editForm.invested_amount}
                  onChange={updateEditField("invested_amount")}
                  disabled={editSubmitting}
                />
                {editErrors.invested_amount && (
                  <span className="field-error">{editErrors.invested_amount[0]}</span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="edit-current">Valor atual (R$)</label>
                <input
                  id="edit-current"
                  type="number"
                  min="0"
                  step="0.01"
                  value={editForm.current_amount}
                  onChange={updateEditField("current_amount")}
                  disabled={editSubmitting}
                />
                {editErrors.current_amount && (
                  <span className="field-error">{editErrors.current_amount[0]}</span>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="edit-shares">Cotas</label>
                <input
                  id="edit-shares"
                  type="number"
                  min="0"
                  step="1"
                  value={editForm.shares_total}
                  onChange={updateEditField("shares_total")}
                  disabled={editSubmitting}
                />
                {editErrors.shares_total && (
                  <span className="field-error">{editErrors.shares_total[0]}</span>
                )}
              </div>

              <div className="form-group">
                <span className="form-hint">
                  A classe (renda fixa/variável) não é editável. Campos em branco são ignorados pela API.
                </span>
              </div>
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={closeEditForm}
                disabled={editSubmitting}
              >
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={editSubmitting}>
                {editSubmitting ? (
                  <Loader2 className="animate-spin" size={18} />
                ) : (
                  <Pencil size={18} />
                )}
                <span>Salvar alterações</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <section className="details-section">
        <div className="tabs" role="tablist">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.key}
                className={`tab ${activeTab === tab.key ? "active" : ""}`}
                onClick={() => setActiveTab(tab.key)}
              >
                <Icon size={16} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="tab-panel" role="tabpanel">
          <h3>{TABS.find((tab) => tab.key === activeTab)?.label}</h3>

          {records.length === 0 ? (
            <div className="records-empty">{EMPTY_MESSAGES[activeTab]}</div>
          ) : (
            <div className="records-list">
              {records.map((record) => (
                <div className="record-item" key={`${activeTab}-${record.id}`}>
                  <div className="record-main">
                    <span className="record-date">{formatDate(record.date, "—")}</span>
                    {record.kind && (
                      <span
                        className={`badge ${record.kind === "buy" ? "badge-buy" : "badge-sell"}`}
                      >
                        {negotiationKindLabel(record.kind)}
                      </span>
                    )}
                  </div>
                  <div className="record-values">
                    {activeTab !== "interests" && (
                      <span className="record-detail">
                        {isFixedTotalRecord
                          ? formatShares(record.shares)
                          : `${formatShares(record.shares)} × ${formatCurrency(record.amount)}`}
                      </span>
                    )}
                    <strong className="record-total">
                      {formatCurrency(recordTotal(activeTab, record, fixedInvestment))}
                    </strong>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleCreateSubResource} className="sub-resource-form">
            <h4>Novo lançamento · {TABS.find((tab) => tab.key === activeTab)?.label}</h4>

            <div className="form-row">
              {fields.map((field) => (
                <div className="form-group" key={`${activeTab}-${field.name}`}>
                  <label htmlFor={`${activeTab}-${field.name}`}>{field.label}</label>

                  {field.type === "select" ? (
                    <select
                      id={`${activeTab}-${field.name}`}
                      value={subForm[field.name] ?? ""}
                      onChange={updateSubField(activeTab, field.name)}
                      disabled={submitting}
                      required={!field.optional}
                    >
                      {field.optional && <option value="">Sem grupo</option>}
                      {field.options.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`${activeTab}-${field.name}`}
                      type={field.type}
                      min={field.type === "number" ? "0" : undefined}
                      step={field.type === "number" ? (field.integer ? "1" : "0.01") : undefined}
                      value={subForm[field.name] ?? ""}
                      onChange={updateSubField(activeTab, field.name)}
                      disabled={submitting}
                      required
                    />
                  )}

                  {subErrors[field.name] && (
                    <span className="field-error">{subErrors[field.name][0]}</span>
                  )}
                </div>
              ))}
            </div>

            <span className="form-hint">{subFormHint(activeTab, investment)}</span>

            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? (
                  <Loader2 className="animate-spin" size={18} />
                ) : (
                  <Plus size={18} />
                )}
                <span>{SUBMIT_LABELS[activeTab]}</span>
              </button>
            </div>
          </form>
        </div>
      </section>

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

        .details-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          flex-wrap: wrap;
          gap: 16px;
          margin-bottom: 24px;
        }

        .details-title {
          display: flex;
          align-items: flex-start;
          flex: 1 1 260px;
          gap: 16px;
          min-width: 0;
        }

        .details-title-text {
          display: flex;
          flex: 1;
          flex-direction: column;
          gap: 12px;
          min-width: 0;
        }

        /* O h1 global (index.css) é 56px; aqui o título é de página de detalhe. */
        .details-title h1 {
          margin: 0;
          font-size: 32px;
          line-height: 1.2;
        }

        /* Tipo à esquerda, banco/corretora à direita, na largura da coluna de título. */
        .details-subtitle {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 14px;
          margin: 0;
          color: var(--text);
          font-size: 17px;
          line-height: 1.4;
        }

        .details-account-link {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          margin-left: auto;
          padding: 2px 0;
          border: none;
          background: none;
          color: var(--text);
          font-family: inherit;
          font-size: 17px;
          cursor: pointer;
          transition: color 0.2s;
        }

        .details-account-link:hover {
          color: var(--text-h);
          text-decoration: underline;
        }

        .details-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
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

        .btn-danger {
          display: flex;
          align-items: center;
          gap: 8px;
          background-color: transparent;
          color: #ff3b3b;
          border: 1px solid rgba(255, 59, 59, 0.4);
          padding: 10px 20px;
          border-radius: 8px;
          font-size: 16px;
          font-weight: 500;
          cursor: pointer;
          transition: background-color 0.2s;
        }

        .btn-danger:hover {
          background-color: rgba(255, 59, 59, 0.1);
        }

        .btn-primary:disabled,
        .btn-secondary:disabled,
        .btn-danger:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .investment-icon {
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

        .investment-details-card,
        .edit-card,
        .details-section {
          background-color: var(--bg);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 24px;
          margin-bottom: 24px;
          text-align: left;
        }

        .edit-card {
          border-color: var(--accent-border);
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

        .edit-card h2 {
          margin-top: 0;
          margin-bottom: 20px;
        }

        .investment-badges {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .badge {
          display: inline-flex;
          align-items: center;
          font-size: 12px;
          font-weight: 500;
          color: var(--accent);
          background-color: var(--accent-bg);
          border: 1px solid var(--accent-border);
          border-radius: 999px;
          padding: 4px 10px;
        }

        .badge-released {
          color: var(--text);
          background-color: var(--social-bg);
          border-color: var(--border);
        }

        .badge-buy {
          color: #22c55e;
          background-color: rgba(34, 197, 94, 0.12);
          border-color: rgba(34, 197, 94, 0.4);
        }

        .badge-sell {
          color: #f59e0b;
          background-color: rgba(245, 158, 11, 0.12);
          border-color: rgba(245, 158, 11, 0.4);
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
          padding: 12px;
          border: 1px solid var(--border);
          border-radius: 12px;
          background-color: var(--code-bg);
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

        .edit-form,
        .sub-resource-form {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .sub-resource-form {
          margin-top: 24px;
          padding-top: 24px;
          border-top: 1px solid var(--border);
        }

        .sub-resource-form h4 {
          margin: 0;
          font-size: 16px;
          color: var(--text-h);
        }

        .form-row {
          display: grid;
          grid-template-columns: 1fr 1fr;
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

        .tabs {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-bottom: 20px;
        }

        .tab {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 8px 16px;
          border-radius: 999px;
          border: 1px solid var(--border);
          background-color: transparent;
          color: var(--text);
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          transition: background-color 0.2s, color 0.2s, border-color 0.2s;
        }

        .tab:hover {
          background-color: var(--social-bg);
          color: var(--text-h);
        }

        .tab.active {
          background-color: var(--accent-bg);
          border-color: var(--accent-border);
          color: var(--accent);
        }

        .tab-panel h3 {
          margin: 0 0 16px;
          font-size: 18px;
          color: var(--text-h);
        }

        .records-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .record-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
          padding: 12px 16px;
          border: 1px solid var(--border);
          border-radius: 12px;
          background-color: var(--code-bg);
        }

        .record-main {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .record-date {
          font-size: 14px;
          color: var(--text-h);
          font-family: var(--mono);
        }

        .record-values {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .record-detail {
          font-size: 13px;
          color: var(--text);
        }

        .record-total {
          font-size: 16px;
          color: var(--text-h);
          font-family: var(--mono);
        }

        .records-empty {
          padding: 24px;
          border: 1px dashed var(--border);
          border-radius: 12px;
          color: var(--text);
          font-size: 14px;
          text-align: center;
        }

        @media (max-width: 768px) {
          .form-row {
            grid-template-columns: 1fr;
          }

          .details-title h1 {
            font-size: 26px;
          }

          .details-subtitle,
          .details-account-link {
            font-size: 15px;
          }
        }
      `}</style>
    </div>
  );
}
