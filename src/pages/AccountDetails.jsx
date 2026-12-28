import { useCallback, useMemo, useState } from "react";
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
  RefreshCw,
  RefreshCcw,
  History,
  TrendingUp,
  Plus,
  Eye,
} from "lucide-react";
import {
  getAccount,
  consolidateReport,
  getCurrentAccountReport,
  getAccountReports,
  updateAccountInvestments,
  accountTypeLabel,
} from "../services/accounts";
import {
  getInvestments,
  investmentKindLabel,
  investmentTypeLabel,
  assetClassLabel,
} from "../services/investments";
import { getAccountsReference } from "../services/referenceData";
import TransferForm from "../components/TransferForm";
import InvestmentForm from "../components/InvestmentForm";
import LineChart from "../components/LineChart";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";
import { useAsyncData } from "../hooks/useAsyncData";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatReference,
  formatShares,
  today,
} from "../utils/format";

const MONTH_LABELS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

// Meses exibidos na tabela/gráfico de histórico — mesmo recorte do organizer_v2
// (`AccountReportRepository.past_reports(id, 6)`).
const PAST_MONTHS_LIMIT = 6;

function parseReportDate(dateString) {
  if (!dateString) return null;
  const date = new Date(`${dateString}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatMonthLabel(dateString) {
  const date = parseReportDate(dateString);
  if (!date) return "—";

  return `${MONTH_LABELS[date.getMonth()]}/${String(date.getFullYear()).slice(2)}`;
}

// Lista vazia estável: evita recriar o array a cada render (e reexecutar `useMemo`).
const EMPTY_LIST = [];

export default function AccountDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [error, setError] = useState(null);
  const [accountsError, setAccountsError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [isTransferring, setIsTransferring] = useState(false);

  const [reportDate, setReportDate] = useState(today);
  const [consolidating, setConsolidating] = useState(false);
  const [reportError, setReportError] = useState(null);

  const [investmentsError, setInvestmentsError] = useState(null);
  const [isCreatingInvestment, setIsCreatingInvestment] = useState(false);
  const [updatingQuotes, setUpdatingQuotes] = useState(false);
  const [quoteErrors, setQuoteErrors] = useState([]);
  // Limite do "mês corrente" calculado uma única vez (evita chamada impura no render).
  const [currentMonthStart] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const handleApiError = useApiErrorHandler(setError);

  const fetchAccount = useCallback(() => getAccount(id), [id]);

  const {
    data: account,
    loading,
    reload: loadAccount,
  } = useAsyncData(fetchAccount, {
    deps: [id],
    initialData: null,
    fallbackMessage: "Erro ao carregar detalhes da conta. Tente novamente mais tarde.",
    onError: setError,
  });

  const isBrokerAccount = (account?.account_type || account?.type) === "Account::Broker";

  /**
   * Contas para o formulário de transferência. Carregadas sob demanda (ao abrir
   * o formulário) para que o mount da tela fique em 2 requests: detalhe da
   * conta + histórico.
   */
  const fetchAccounts = useCallback(
    (options) => (isTransferring ? getAccountsReference(options) : Promise.resolve([])),
    [isTransferring]
  );

  const { data: accounts, reload: loadAccounts } = useAsyncData(fetchAccounts, {
    deps: [isTransferring],
    initialData: [],
    fallbackMessage: "Erro ao carregar as contas disponíveis para transferência.",
    onError: setAccountsError,
  });

  // Depois de um 404 de conta removida o cache de referência pode estar
  // desatualizado: `force` refaz a consulta e regrava o cache, sem piscar o loading.
  const refreshAccounts = useCallback(async () => {
    await loadAccounts({ silent: true, force: true });
  }, [loadAccounts]);

  /**
   * O detalhe da conta já traz `current_report` e `investments` (§ 2.3 do
   * `api-backend-changes.md`). A **ausência da chave** indica backend antigo:
   * só nesse caso caímos nos endpoints próprios (`current_account_report` e
   * `GET /api/v1/investments`). `current_report: null` é um valor válido
   * ("sem relatório no mês") e não dispara fallback.
   */
  const hasAggregatedReport = account ? "current_report" in account : false;
  const needsCurrentReportFallback = Boolean(account) && !hasAggregatedReport;

  const fetchCurrentReport = useCallback(
    () => (needsCurrentReportFallback ? getCurrentAccountReport(id) : Promise.resolve(null)),
    [id, needsCurrentReportFallback]
  );

  const {
    data: currentReportData,
    loading: currentReportLoading,
    reload: loadCurrentReport,
  } = useAsyncData(fetchCurrentReport, {
    deps: [id, needsCurrentReportFallback],
    initialData: null,
    fallbackMessage: "Erro ao carregar o relatório da conta. Tente novamente mais tarde.",
    onError: setReportError,
  });

  const report = hasAggregatedReport ? account.current_report : currentReportData;

  /** Histórico da conta (últimos 12 meses) — continua vindo do endpoint próprio. */
  const fetchHistory = useCallback(() => getAccountReports(id), [id]);

  const {
    data: pastReports,
    loading: historyLoading,
    reload: loadHistory,
  } = useAsyncData(fetchHistory, {
    deps: [id],
    initialData: EMPTY_LIST,
    fallbackMessage: "Erro ao carregar o relatório da conta. Tente novamente mais tarde.",
    onError: setReportError,
  });

  // Com o agregado disponível o relatório vem do próprio detalhe da conta, então
  // não há estado de loading próprio a exibir.
  const reportLoading = hasAggregatedReport ? false : currentReportLoading;
  const reportRefreshing = currentReportLoading || historyLoading;

  /**
   * Investimentos da conta: vêm no detalhe agregado (`account.investments`).
   * Sem o agregado (backend antigo), a API `GET /api/v1/investments` não aceita
   * filtro por conta, então filtramos no cliente pelo `account_id`.
   *
   * Fora de contas corretoras nada é carregado (`null`), o que também mantém o
   * estado de carregamento até a conta chegar e o tipo ser conhecido.
   */
  const hasAggregatedInvestments = account ? Array.isArray(account.investments) : false;

  const fetchInvestments = useCallback(async () => {
    if (!isBrokerAccount || hasAggregatedInvestments) return null;

    const data = await getInvestments();
    return data.filter((investment) => String(investment.account_id) === String(id));
  }, [id, isBrokerAccount, hasAggregatedInvestments]);

  const {
    data: investmentsFromList,
    loading: investmentsRequestLoading,
    reload: loadInvestments,
  } = useAsyncData(fetchInvestments, {
    deps: [id, isBrokerAccount, hasAggregatedInvestments],
    initialData: null,
    fallbackMessage: "Erro ao carregar os investimentos da conta. Tente novamente mais tarde.",
    onError: setInvestmentsError,
  });

  const investments = hasAggregatedInvestments
    ? account.investments
    : (investmentsFromList ?? EMPTY_LIST);
  const investmentsLoading =
    isBrokerAccount &&
    !hasAggregatedInvestments &&
    (investmentsRequestLoading || investmentsFromList === null);

  /**
   * Recarrega o detalhe (saldo + agregados) e o histórico sem piscar o loading.
   * Com o agregado disponível, é o único refresh necessário após mutações.
   */
  const refreshAccountData = useCallback(async () => {
    await Promise.all([
      loadAccount({ silent: true }),
      loadHistory({ silent: true }),
      needsCurrentReportFallback
        ? loadCurrentReport({ silent: true })
        : Promise.resolve(null),
    ]);
  }, [loadAccount, loadHistory, loadCurrentReport, needsCurrentReportFallback]);

  /**
   * Botão "Atualizar" da seção de investimentos: com o agregado disponível basta
   * recarregar o detalhe da conta; sem ele, refazemos a listagem antiga.
   */
  const refreshInvestments = useCallback(
    () =>
      hasAggregatedInvestments
        ? loadAccount({ silent: true })
        : loadInvestments({ silent: true, force: true }),
    [hasAggregatedInvestments, loadAccount, loadInvestments]
  );

  const handleInvestmentCreated = async (created) => {
    setSuccess(`Investimento "${created?.name || "novo"}" criado com sucesso.`);
    setIsCreatingInvestment(false);

    // O detalhe agregado já traz `investments`; sem ele, refazemos a listagem.
    await Promise.all([
      loadAccount({ silent: true }),
      hasAggregatedInvestments ? Promise.resolve(null) : loadInvestments({ silent: true }),
    ]);
  };

  /**
   * Atualiza a cotação de todos os investimentos de renda variável ativos da
   * conta (`GET /api/v1/accounts/:id/update_investments`). A API responde 200
   * mesmo com falhas parciais: os sucessos vêm em `updated` e os tickers que
   * falharam em `errors`, exibidos na lista de erros da seção.
   */
  const handleUpdateQuotes = async () => {
    setUpdatingQuotes(true);
    setError(null);
    setSuccess(null);
    setQuoteErrors([]);

    try {
      const { updated, errors } = await updateAccountInvestments(id);

      setQuoteErrors(errors);

      if (updated.length === 0 && errors.length === 0) {
        setSuccess("Nenhum investimento de renda variável ativo para atualizar as cotações.");
      } else if (errors.length > 0) {
        setSuccess(
          `Cotações de ${updated.length} investimento(s) atualizadas; ${errors.length} falha(s) encontrada(s).`
        );
      } else {
        setSuccess(`Cotações de ${updated.length} investimento(s) atualizadas com sucesso.`);
      }

      // O endpoint consolida o relatório mensal de cada investimento: saldo,
      // investimentos e relatórios da conta podem mudar junto. Recarregamos o
      // detalhe agregado (e o histórico) em vez de remendar o estado local.
      await Promise.all([
        refreshAccountData(),
        hasAggregatedInvestments ? Promise.resolve(null) : loadInvestments({ silent: true }),
      ]);
    } catch (err) {
      handleApiError(
        err,
        "Erro ao atualizar as cotações dos investimentos. Tente novamente."
      );
      console.error(err);
    } finally {
      setUpdatingQuotes(false);
    }
  };

  /**
   * Investimentos ordenados por tipo (classe) e depois por nome, como pedido
   * para a seção de investimentos da conta.
   */
  const sortedInvestments = useMemo(() => {
    if (!isBrokerAccount) return [];

    return investments
      .filter((investment) => String(investment.account_id) === String(id))
      .sort((a, b) => {
        const typeCompare = investmentTypeLabel(a.investment_type).localeCompare(
          investmentTypeLabel(b.investment_type),
          "pt-BR"
        );
        if (typeCompare !== 0) return typeCompare;

        return String(a.name || "").localeCompare(String(b.name || ""), "pt-BR");
      });
  }, [investments, isBrokerAccount, id]);

  const handleTransferSuccess = async (created, submitted) => {
    const transferenceDate = created?.date ?? submitted.date;

    setSuccess(
      `Transferência de ${formatCurrency(created?.amount ?? submitted.amount)} realizada${transferenceDate ? ` em ${formatDate(transferenceDate)}` : ""
      }.`
    );

    setIsTransferring(false);

    // Recarrega o detalhe (saldo/agregados + histórico) e as demais contas
    // usadas no formulário.
    await Promise.all([refreshAccountData(), loadAccounts()]);
  };

  const handleConsolidate = async (e) => {
    e.preventDefault();
    setConsolidating(true);
    setError(null);
    setSuccess(null);

    try {
      await consolidateReport(id, reportDate);
      setSuccess("Relatório consolidado com sucesso.");

      // O saldo da conta, o relatório do mês e o histórico mudam junto.
      await refreshAccountData();
    } catch (err) {
      handleApiError(err, "Erro ao consolidar o relatório. Tente novamente.");
      console.error(err);
    } finally {
      setConsolidating(false);
    }
  };

  /**
   * Histórico exibido na tela: meses anteriores ao corrente, do mais recente para
   * o mais antigo (mesmo recorte do `_past_month_reports.html.erb` do legado).
   */
  const previousMonths = useMemo(() => {
    return pastReports
      .filter((item) => {
        const date = parseReportDate(item.date);
        return date ? date < currentMonthStart : false;
      })
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, PAST_MONTHS_LIMIT);
  }, [pastReports, currentMonthStart]);

  /**
   * Séries do gráfico (ordem cronológica, mesmos 6 meses da tabela). Usa as
   * métricas do legado — `incomes`, `expenses`, `invested` e `balances`
   * (plural, como `Reports::CreatePastReportsChartData` retorna).
   */
  const chartSeries = useMemo(() => {
    const chronological = [...previousMonths].reverse();

    return [
      {
        key: "income",
        label: "Receitas",
        color: "#22c55e",
        points: chronological.map((item) => ({
          label: formatMonthLabel(item.date),
          value: item.month_income,
        })),
      },
      {
        key: "expense",
        label: "Despesas",
        color: "#ff3b3b",
        points: chronological.map((item) => ({
          label: formatMonthLabel(item.date),
          value: item.month_expense,
        })),
      },
      {
        key: "invested",
        label: "Aportado",
        color: "#f59e0b",
        points: chronological.map((item) => ({
          label: formatMonthLabel(item.date),
          value: item.month_invested,
        })),
      },
      {
        key: "balance",
        label: "Saldo",
        color: "var(--accent)",
        points: chronological.map((item) => ({
          label: formatMonthLabel(item.date),
          value: item.month_balance,
        })),
      },
    ];
  }, [previousMonths]);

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

      {(error || accountsError) && (
        <div className="error-message">{error || accountsError}</div>
      )}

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
          onStaleAccounts={refreshAccounts}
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
            <div className="report-section-header">
              <h2>
                <FileBarChart size={20} />
                <span>Relatório do mês</span>
              </h2>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => refreshAccountData()}
                disabled={reportRefreshing}
              >
                {reportRefreshing ? (
                  <Loader2 className="animate-spin" size={18} />
                ) : (
                  <RefreshCw size={18} />
                )}
                <span>Atualizar</span>
              </button>
            </div>

            <form
              onSubmit={handleConsolidate}
              className="report-form report-form-consolidate"
            >
              <div className="form-group">
                <label htmlFor="report-date">Consolidar a partir de</label>
                <input
                  id="report-date"
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn-secondary" disabled={consolidating}>
                {consolidating ? (
                  <Loader2 className="animate-spin" size={18} />
                ) : (
                  <FileBarChart size={18} />
                )}
                <span>Consolidar relatório</span>
              </button>
            </form>

            {reportError && (
              <div className="error-message">
                <span>{reportError}</span>
                <button type="button" className="btn-link" onClick={() => refreshAccountData()}>
                  Tentar novamente
                </button>
              </div>
            )}

            {reportLoading && !report ? (
              <div className="report-loading">
                <Loader2 className="animate-spin" size={20} />
                <span>Carregando relatório...</span>
              </div>
            ) : report ? (
              <>
                <span className="report-reference">
                  Referência {formatReference(report.reference)}
                  {report.updated_at
                    ? ` · Última atualização: ${formatDateTime(report.updated_at)}`
                    : ""}
                </span>

                <dl className="report-grid">
                  <div className="report-item">
                    <dt>Saldo inicial</dt>
                    <dd>{formatCurrency(report.initial_account_balance)}</dd>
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
                    <dt>Pagamento de fatura</dt>
                    <dd>{formatCurrency(report.invoice_payment)}</dd>
                  </div>
                  <div className="report-item">
                    <dt>Aportado</dt>
                    <dd>{formatCurrency(report.month_invested)}</dd>
                  </div>
                  <div className="report-item">
                    <dt>Saldo do mês</dt>
                    <dd className={Number(report.month_balance) < 0 ? "negative" : "positive"}>
                      {formatCurrency(report.month_balance)}
                    </dd>
                  </div>
                  <div className="report-item">
                    <dt>Saldo da conta</dt>
                    <dd>{formatCurrency(report.final_account_balance)}</dd>
                  </div>
                  {Number(report.month_earnings) !== 0 && (
                    <div className="report-item">
                      <dt>Rendimentos</dt>
                      <dd>{formatCurrency(report.month_earnings)}</dd>
                    </div>
                  )}
                </dl>
              </>
            ) : (
              <p className="no-report">
                Nenhum relatório consolidado ainda. Use &quot;Consolidar relatório&quot; para gerar
                o mês de referência.
              </p>
            )}
          </div>

          {isBrokerAccount && (
            <div className="report-section investments-section">
              <div className="report-section-header">
                <h2>
                  <TrendingUp size={20} />
                  <span>Investimentos</span>
                </h2>
                <div className="section-actions">
                  <button
                    type="button"
                    className="btn-secondary btn-section-action"
                    onClick={handleUpdateQuotes}
                    disabled={updatingQuotes || investmentsLoading}
                    title="Atualizar a cotação dos investimentos de renda variável ativos"
                  >
                    {updatingQuotes ? (
                      <Loader2 className="animate-spin" size={18} />
                    ) : (
                      <RefreshCcw size={18} />
                    )}
                    <span>{updatingQuotes ? "Atualizando cotações..." : "Atualizar cotações"}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-section-action"
                    onClick={() => refreshInvestments()}
                    disabled={investmentsLoading}
                  >
                    {investmentsLoading ? (
                      <Loader2 className="animate-spin" size={18} />
                    ) : (
                      <RefreshCw size={18} />
                    )}
                    <span>Atualizar</span>
                  </button>
                  <button
                    type="button"
                    className="btn-primary btn-section-action"
                    onClick={() => setIsCreatingInvestment((prev) => !prev)}
                  >
                    {isCreatingInvestment ? <X size={18} /> : <Plus size={18} />}
                    <span>{isCreatingInvestment ? "Cancelar" : "Novo Investimento"}</span>
                  </button>
                </div>
              </div>

              <span className="report-section-hint">
                Investimentos desta conta, ordenados por tipo e nome.
              </span>

              {quoteErrors.length > 0 && (
                <div className="error-message quote-errors-message">
                  <div>
                    <strong>Algumas cotações não foram atualizadas:</strong>
                    <ul className="quote-errors-list">
                      {quoteErrors.map((item) => (
                        <li key={item.investment_id ?? `${item.name}-${item.error}`}>
                          {item.name || `Investimento ${item.investment_id ?? "—"}`}: {item.error}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {isCreatingInvestment && (
                <InvestmentForm
                  accounts={account ? [account] : []}
                  defaultAccountId={account?.id}
                  lockAccount
                  onCancel={() => setIsCreatingInvestment(false)}
                  onSuccess={handleInvestmentCreated}
                />
              )}

              {investmentsError && (
                <div className="error-message">
                  <span>{investmentsError}</span>
                  <button type="button" className="btn-link" onClick={() => loadInvestments()}>
                    Tentar novamente
                  </button>
                </div>
              )}

              {investmentsLoading && sortedInvestments.length === 0 ? (
                <div className="report-loading">
                  <Loader2 className="animate-spin" size={20} />
                  <span>Carregando investimentos...</span>
                </div>
              ) : sortedInvestments.length === 0 ? (
                <p className="no-report">
                  Nenhum investimento ativo nesta conta.
                  {!investmentsError ? ' Use "Novo Investimento" para cadastrar.' : ""}
                </p>
              ) : (
                <div className="report-table-wrapper">
                  <table className="report-table">
                    <thead>
                      <tr>
                        <th scope="col">Ativo</th>
                        <th scope="col">Tipo</th>
                        <th scope="col">Cotas</th>
                        <th scope="col">Investido</th>
                        <th scope="col">Valor atual</th>
                        <th scope="col" aria-label="Ações" />
                      </tr>
                    </thead>
                    <tbody>
                      {sortedInvestments.map((investment) => {
                        const goToDetails = () =>
                          navigate(`/investments/${investment.id}`, {
                            state: { fromAccountId: id },
                          });

                        return (
                          <tr
                            key={investment.id}
                            className="investment-row"
                            onClick={goToDetails}
                          >
                            <td>
                              <div className="investment-row-main">
                                <span className="investment-row-name">
                                  {investment.display_name || investment.name}
                                </span>
                                {investment.released && (
                                  <span className="badge badge-released">Liquidado</span>
                                )}
                              </div>
                              <span className="investment-row-meta">
                                {investmentTypeLabel(investment.investment_type)}
                                {investment.asset_class
                                  ? ` · ${assetClassLabel(investment.asset_class)}`
                                  : ""}
                              </span>
                            </td>
                            <td>{investmentKindLabel(investment.kind)}</td>
                            <td>{formatShares(investment.shares_total)}</td>
                            <td>{formatCurrency(investment.invested_amount)}</td>
                            <td>{formatCurrency(investment.current_amount)}</td>
                            <td className="investment-row-actions">
                              <button
                                type="button"
                                className="btn-secondary btn-investment-details"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  goToDetails();
                                }}
                                title="Ver detalhes do investimento"
                              >
                                <Eye size={16} />
                                <span>Ver detalhes</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="report-section">
            <div className="report-section-header">
              <h2>
                <History size={20} />
                <span>Meses anteriores</span>
              </h2>
              <span className="report-section-hint">
                Últimos {PAST_MONTHS_LIMIT} meses consolidados
              </span>
            </div>

            {historyLoading && previousMonths.length === 0 ? (
              <div className="report-loading">
                <Loader2 className="animate-spin" size={20} />
                <span>Carregando histórico...</span>
              </div>
            ) : previousMonths.length === 0 ? (
              <p className="no-report">Sem histórico de meses anteriores para esta conta.</p>
            ) : (
              <div className="report-table-wrapper">
                <table className="report-table">
                  <thead>
                    <tr>
                      <th scope="col">Data</th>
                      <th scope="col">Receitas</th>
                      <th scope="col">Despesas</th>
                      <th scope="col">Pagamento de fatura</th>
                      <th scope="col">Aportado</th>
                      <th scope="col">Saldo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previousMonths.map((item) => (
                      <tr key={item.id ?? `${item.reference}-${item.date}`}>
                        <td title={formatDate(item.date)}>{formatMonthLabel(item.date)}</td>
                        <td className="positive">{formatCurrency(item.month_income)}</td>
                        <td className="negative">{formatCurrency(item.month_expense)}</td>
                        <td>{formatCurrency(item.invoice_payment)}</td>
                        <td>{formatCurrency(item.month_invested)}</td>
                        <td className={Number(item.month_balance) < 0 ? "negative" : ""}>
                          {formatCurrency(item.month_balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="report-section">
            <div className="report-section-header">
              <h2>
                <TrendingUp size={20} />
                <span>Evolução mensal</span>
              </h2>
            </div>

            {historyLoading && previousMonths.length === 0 ? (
              <div className="report-loading">
                <Loader2 className="animate-spin" size={20} />
                <span>Carregando gráfico...</span>
              </div>
            ) : (
              <>
                <LineChart
                  series={chartSeries}
                  emptyMessage="Sem histórico de meses anteriores para montar o gráfico."
                />
                {previousMonths.length === 1 && (
                  <p className="report-section-hint">
                    Histórico disponível a partir de {formatMonthLabel(previousMonths[0].date)}.
                  </p>
                )}
              </>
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

        .report-section-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
        }

        .report-section-hint {
          font-size: 13px;
          color: var(--text);
        }

        .report-loading {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 16px;
          border-radius: 8px;
          background-color: var(--code-bg);
          border: 1px solid var(--border);
          color: var(--text);
        }

        .report-table-wrapper {
          overflow-x: auto;
          border: 1px solid var(--border);
          border-radius: 8px;
        }

        .report-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 14px;
        }

        .report-table th,
        .report-table td {
          padding: 12px 16px;
          text-align: right;
          white-space: nowrap;
          border-bottom: 1px solid var(--border);
        }

        .report-table th:first-child,
        .report-table td:first-child {
          text-align: left;
        }

        .report-table thead th {
          font-size: 12px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: var(--text);
          background-color: var(--social-bg);
        }

        .report-table tbody td {
          color: var(--text-h);
          font-family: var(--mono);
        }

        .report-table tbody tr:last-child td {
          border-bottom: none;
        }

        .report-table td.positive {
          color: #22c55e;
        }

        .report-table td.negative {
          color: #ff3b3b;
        }

        .report-form-consolidate {
          border-bottom: 1px solid var(--border);
          padding-bottom: 16px;
        }

        .btn-link {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          margin-left: 12px;
          padding: 0;
          border: none;
          background: none;
          color: inherit;
          font-size: 14px;
          font-weight: 600;
          text-decoration: underline;
          cursor: pointer;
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

        /* Especificidade maior que a regra base de .report-item dd. */
        .report-item dd.positive {
          color: #22c55e;
        }

        .report-item dd.negative {
          color: #ff3b3b;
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

        .section-actions {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
        }

        .btn-section-action {
          padding: 9px 16px;
          font-size: 14px;
        }

        .investments-section .report-section-hint {
          display: block;
        }

        .quote-errors-message {
          margin-bottom: 0;
        }

        .quote-errors-list {
          margin: 8px 0 0 0;
          padding-left: 20px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .investments-section .investment-row {
          cursor: pointer;
        }

        .investments-section .report-table tbody tr.investment-row:hover td {
          background-color: var(--social-bg);
        }

        .investments-section .investment-row td {
          font-family: inherit;
          vertical-align: middle;
        }

        .investment-row-main {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
        }

        .investment-row-name {
          font-weight: 600;
          color: var(--text-h);
        }

        .investment-row-meta {
          display: block;
          margin-top: 2px;
          font-size: 12px;
          letter-spacing: 0.5px;
          text-transform: uppercase;
          color: var(--text);
        }

        .investment-row-actions {
          text-align: right;
        }

        .btn-investment-details {
          padding: 6px 10px;
          font-size: 13px;
          white-space: nowrap;
        }

        .investment-row .badge {
          display: inline-flex;
          align-items: center;
          padding: 2px 8px;
          border-radius: 999px;
          border: 1px solid var(--accent-border);
          background-color: var(--accent-bg);
          color: var(--accent);
          font-size: 11px;
          font-weight: 500;
        }

        .investment-row .badge-released {
          border-color: var(--border);
          background-color: var(--social-bg);
          color: var(--text);
        }

        @media (max-width: 768px) {
          .report-form {
            flex-direction: column;
            align-items: stretch;
          }

          .section-actions {
            width: 100%;
          }

          .btn-section-action {
            flex: 1 1 auto;
            justify-content: center;
          }
        }
      `}</style>
    </div>
  );
}
