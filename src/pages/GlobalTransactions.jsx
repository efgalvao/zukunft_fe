import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Receipt,
  Loader2,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  Calendar,
  Filter,
  RotateCcw,
  Landmark,
} from "lucide-react";
import { getAccounts } from "../services/accounts";
import { getCategories } from "../services/categories";
import { getGlobalTransactions } from "../services/home";
import {
  TRANSACTION_GROUP_OPTIONS,
  transactionDirection,
  transactionGroupLabel,
  transactionTypeLabel,
} from "../services/transactions";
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

function toggleValue(list, value) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export default function GlobalTransactions() {
  const [transactions, setTransactions] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [error, setError] = useState(null);

  // Seleção em edição (só vai para a API quando "Aplicar filtros" é acionado)
  const [selectedGroups, setSelectedGroups] = useState([]);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [appliedFilters, setAppliedFilters] = useState({ groups: [], categories: [] });

  const handleApiError = useApiErrorHandler(setError);

  useEffect(() => {
    // Opções de filtro: falha aqui não impede a listagem das transações
    async function loadOptions() {
      try {
        const [accountsData, categoriesData] = await Promise.all([
          getAccounts().catch(() => []),
          getCategories().catch(() => []),
        ]);

        setAccounts(accountsData);
        setCategories(categoriesData);
      } finally {
        setLoadingOptions(false);
      }
    }

    loadOptions();
  }, []);

  const loadTransactions = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const data = await getGlobalTransactions(appliedFilters);
      setTransactions(data);
    } catch (err) {
      setTransactions([]);
      handleApiError(err, "Erro ao carregar as transações. Tente novamente mais tarde.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [appliedFilters, handleApiError]);

  useEffect(() => {
    // Mesmo padrão adotado nas demais telas: busca em função async no efeito
    async function fetchData() {
      await loadTransactions();
    }

    fetchData();
  }, [loadTransactions]);

  const accountNames = useMemo(() => {
    const map = new Map();
    accounts.forEach((account) => map.set(account.id, account.name));
    return map;
  }, [accounts]);

  const categoryNames = useMemo(() => {
    const map = new Map();
    categories.forEach((category) => map.set(category.id, category.name));
    return map;
  }, [categories]);

  const totals = useMemo(
    () =>
      transactions.reduce(
        (accumulator, transaction) => {
          const amount = Number(transaction.amount) || 0;
          if (transactionDirection(transaction) === "inflow") {
            accumulator.incomes += amount;
          } else {
            accumulator.expenses += amount;
          }
          return accumulator;
        },
        { incomes: 0, expenses: 0 }
      ),
    [transactions]
  );

  const activeFilterCount = appliedFilters.groups.length + appliedFilters.categories.length;
  const hasPendingChanges =
    selectedGroups.length !== appliedFilters.groups.length ||
    selectedCategories.length !== appliedFilters.categories.length ||
    selectedGroups.some((group) => !appliedFilters.groups.includes(group)) ||
    selectedCategories.some((id) => !appliedFilters.categories.includes(id));

  const applyFilters = () => {
    setAppliedFilters({ groups: selectedGroups, categories: selectedCategories });
  };

  const clearFilters = () => {
    setSelectedGroups([]);
    setSelectedCategories([]);
    setAppliedFilters({ groups: [], categories: [] });
  };

  return (
    <div className="page-container">
      <header className="page-header">
        <div className="header-title">
          <div className="header-icon">
            <Receipt size={26} />
          </div>
          <div>
            <h1>Transações</h1>
            <p>Todas as transações do mês corrente, de todas as contas.</p>
          </div>
        </div>
      </header>

      <section className="filters-panel">
        <div className="filters-header">
          <span className="filters-title">
            <Filter size={18} />
            <span>Filtros</span>
            {activeFilterCount > 0 && (
              <span className="filters-count">{activeFilterCount} ativo(s)</span>
            )}
          </span>

          <div className="filters-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={clearFilters}
              disabled={activeFilterCount === 0 && !hasPendingChanges}
            >
              <RotateCcw size={16} />
              <span>Limpar</span>
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={applyFilters}
              disabled={loading || !hasPendingChanges}
            >
              {loading ? <Loader2 className="animate-spin" size={18} /> : <Filter size={18} />}
              <span>Aplicar filtros</span>
            </button>
          </div>
        </div>

        <div className="filter-block">
          <span className="filter-label">Grupos</span>
          <div className="chips">
            {TRANSACTION_GROUP_OPTIONS.map((group) => (
              <button
                key={group.value}
                type="button"
                className={`btn-filter ${selectedGroups.includes(group.value) ? "active" : ""}`}
                onClick={() => setSelectedGroups((current) => toggleValue(current, group.value))}
              >
                {group.label}
              </button>
            ))}
          </div>
        </div>

        <div className="filter-block">
          <span className="filter-label">Categorias</span>
          {loadingOptions ? (
            <p className="empty-text">Carregando categorias...</p>
          ) : categories.length === 0 ? (
            <p className="empty-text">Nenhuma categoria cadastrada.</p>
          ) : (
            <div className="chips">
              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  className={`btn-filter ${
                    selectedCategories.includes(category.id) ? "active" : ""
                  }`}
                  onClick={() =>
                    setSelectedCategories((current) => toggleValue(current, category.id))
                  }
                >
                  {category.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {error && <div className="error-message">{error}</div>}

      <section className="summary-cards">
        <article className="summary-card">
          <span className="summary-label">Transações</span>
          <span className="summary-value">{transactions.length}</span>
          <span className="row-meta">
            {activeFilterCount > 0 ? `${activeFilterCount} filtro(s) aplicado(s)` : "Sem filtros"}
          </span>
        </article>

        <article className="summary-card">
          <span className="summary-label">Entradas</span>
          <span className="summary-value positive">{formatCurrency(totals.incomes)}</span>
        </article>

        <article className="summary-card">
          <span className="summary-label">Saídas</span>
          <span className="summary-value negative">{formatCurrency(totals.expenses)}</span>
        </article>

        <article className="summary-card">
          <span className="summary-label">Resultado</span>
          <span
            className={`summary-value ${
              totals.incomes - totals.expenses < 0 ? "negative" : "positive"
            }`}
          >
            {formatCurrency(totals.incomes - totals.expenses)}
          </span>
        </article>
      </section>

      <section className="transactions-section">
        {loading ? (
          <div className="no-transactions">
            <Loader2 className="animate-spin" size={32} />
            <p>Carregando transações...</p>
          </div>
        ) : transactions.length === 0 ? (
          <div className="no-transactions">
            <Receipt size={48} opacity={0.2} />
            <p>
              {activeFilterCount > 0
                ? "Nenhuma transação encontrada com os filtros selecionados."
                : "Nenhuma transação registrada no mês corrente."}
            </p>
          </div>
        ) : (
          <ul className="transactions-list">
            {transactions.map((transaction) => {
              const isTransfer = transaction.type === "Transaction::Transference";
              const isInflow = transactionDirection(transaction) === "inflow";
              const tone = isTransfer ? "transfer" : isInflow ? "income" : "expense";
              const category = categoryNames.get(transaction.category_id);
              const accountName = accountNames.get(transaction.account_id);

              return (
                <li key={transaction.id} className="transaction-item">
                  <div className="transaction-main">
                    <div className="transaction-left">
                      <div className={`transaction-icon-badge ${tone}`}>
                        {isTransfer ? (
                          <ArrowLeftRight size={20} />
                        ) : isInflow ? (
                          <ArrowDownLeft size={20} />
                        ) : (
                          <ArrowUpRight size={20} />
                        )}
                      </div>
                      <div className="transaction-info">
                        <span className="transaction-description">
                          {transaction.title || "Transação"}
                        </span>
                        <div className="transaction-meta">
                          <span className="transaction-type">
                            {transactionTypeLabel(transaction.type, transaction.kind)}
                          </span>
                          {category && <span className="transaction-category">{category}</span>}
                          {transaction.group && (
                            <span className="transaction-category">
                              {transactionGroupLabel(transaction.group)}
                            </span>
                          )}
                          {accountName && (
                            <span className="transaction-account">
                              <Landmark size={14} />
                              {accountName}
                            </span>
                          )}
                          {transaction.date && (
                            <span className="transaction-date">
                              <Calendar size={14} />
                              {formatDate(transaction.date)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span className={`transaction-amount ${tone}`}>
                      {isInflow ? "+" : "-"} {formatCurrency(transaction.amount)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <style>{pageStyles}</style>
    </div>
  );
}

const pageStyles = `
  .page-container {
    max-width: 1126px;
    margin: 0 auto;
    padding: 40px 20px;
    flex-grow: 1;
  }

  .page-header {
    margin-bottom: 24px;
  }

  .header-title {
    display: flex;
    align-items: center;
    gap: 16px;
    text-align: left;
  }

  .header-icon {
    width: 52px;
    height: 52px;
    border-radius: 14px;
    background-color: var(--accent-bg);
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .header-title h1 {
    margin: 0 0 4px 0;
    font-size: 30px;
  }

  .header-title p {
    color: var(--text);
    font-size: 16px;
  }

  .filters-panel {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 20px;
    margin-bottom: 24px;
    background-color: var(--bg);
    border: 1px solid var(--border);
    border-radius: 16px;
    box-shadow: var(--shadow);
    text-align: left;
  }

  .filters-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
  }

  .filters-title {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 15px;
    font-weight: 600;
    color: var(--text-h);
  }

  .filters-count {
    font-size: 12px;
    font-weight: 500;
    color: var(--accent);
    background-color: var(--accent-bg);
    border-radius: 999px;
    padding: 2px 8px;
  }

  .filters-actions {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    margin-left: auto;
  }

  .btn-primary {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background-color: var(--accent);
    color: white;
    border: none;
    padding: 9px 16px;
    border-radius: 8px;
    font-size: 15px;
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
    padding: 9px 14px;
    border-radius: 8px;
    font-size: 15px;
    font-weight: 500;
    cursor: pointer;
    transition: background-color 0.2s;
  }

  .btn-secondary:hover {
    background-color: var(--social-bg);
    color: var(--text-h);
  }

  .filter-block {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .filter-label {
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: var(--text);
  }

  .chips {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .btn-filter {
    padding: 6px 12px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background-color: var(--code-bg);
    color: var(--text);
    font-size: 13px;
    font-family: inherit;
    cursor: pointer;
    transition: background-color 0.2s, border-color 0.2s, color 0.2s;
  }

  .btn-filter:hover {
    border-color: var(--accent-border);
    color: var(--text-h);
  }

  .btn-filter.active {
    background-color: var(--accent-bg);
    border-color: var(--accent-border);
    color: var(--accent);
    font-weight: 600;
  }

  .summary-cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 16px;
    margin-bottom: 24px;
  }

  .summary-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 20px;
    background-color: var(--bg);
    border: 1px solid var(--border);
    border-radius: 14px;
    text-align: left;
    box-shadow: var(--shadow);
  }

  .summary-label {
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: var(--text);
  }

  .summary-value {
    font-size: 24px;
    font-weight: 600;
    font-family: var(--mono);
    color: var(--text-h);
  }

  .summary-value.positive {
    color: #22c55e;
  }

  .summary-value.negative {
    color: #ef4444;
  }

  .row-meta {
    font-size: 13px;
    color: var(--text);
  }

  .transactions-section {
    text-align: left;
  }

  .transactions-list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .transaction-item {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    background-color: var(--code-bg);
    border-radius: 12px;
    border: 1px solid var(--border);
    transition: border-color 0.2s;
  }

  .transaction-item:hover {
    border-color: var(--accent-border);
  }

  .transaction-main {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  .transaction-left {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  .transaction-icon-badge {
    width: 40px;
    height: 40px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .transaction-icon-badge.income {
    background-color: rgba(34, 197, 94, 0.15);
    color: #22c55e;
  }

  .transaction-icon-badge.expense {
    background-color: rgba(239, 68, 68, 0.15);
    color: #ef4444;
  }

  .transaction-icon-badge.transfer {
    background-color: rgba(59, 130, 246, 0.15);
    color: #60a5fa;
  }

  .transaction-info {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .transaction-description {
    font-weight: 600;
    color: var(--text-h);
    font-size: 16px;
  }

  .transaction-meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
  }

  .transaction-type,
  .transaction-category,
  .transaction-account,
  .transaction-date {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 13px;
    color: var(--text);
  }

  .transaction-category {
    background-color: var(--social-bg);
    border-radius: 999px;
    padding: 2px 8px;
  }

  .transaction-amount {
    font-family: var(--mono);
    font-weight: 600;
    font-size: 16px;
  }

  .transaction-amount.income {
    color: #22c55e;
  }

  .transaction-amount.expense {
    color: #ef4444;
  }

  .transaction-amount.transfer {
    color: #60a5fa;
  }

  .no-transactions {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 48px 24px;
    background-color: var(--code-bg);
    border-radius: 12px;
    border: 1px solid var(--border);
    color: var(--text);
    text-align: center;
  }

  .empty-text {
    font-size: 14px;
    color: var(--text);
    margin: 0;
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
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }
`;
