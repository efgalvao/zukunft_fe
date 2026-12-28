import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  FileUp,
  Landmark,
  Loader2,
  X,
} from "lucide-react";
import { accountTypeLabel } from "../services/accounts";
import { CARD_ACCOUNT_TYPE } from "../services/cards";
import {
  getAccountsReference,
  getCardsReference,
  invalidateReferenceData,
  peekReferenceData,
} from "../services/referenceData";
import {
  FILE_ORIGIN_OPTIONS,
  getUploadOptions,
  originRequiresAccount,
  originTarget,
  uploadFile,
} from "../services/files";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";
import { useAsyncData } from "../hooks/useAsyncData";
import { formatCurrency } from "../utils/format";

function sortByName(items) {
  return [...items].sort((a, b) =>
    String(a.name).localeCompare(String(b.name), "pt-BR")
  );
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";

  const inKb = bytes / 1024;

  if (inKb < 1024) {
    return `${inKb.toFixed(1).replace(".", ",")} KB`;
  }

  return `${(inKb / 1024).toFixed(1).replace(".", ",")} MB`;
}

function isCsvFile(file) {
  if (!file) return false;
  if (/\.csv$/i.test(file.name)) return true;

  // Alguns sistemas enviam CSV como `application/vnd.ms-excel`.
  return ["text/csv", "application/csv", "application/vnd.ms-excel"].includes(
    file.type
  );
}

/**
 * Os `422` de upload chegam como mensagem única (`{ "error": "..." }`, sem
 * envelope por campo). Mapeamos a mensagem para o campo correspondente, no mesmo
 * espírito do que é feito em `TransferForm.jsx`.
 */
function mapUploadFieldErrors({ fieldErrors, message }) {
  if (fieldErrors && Object.keys(fieldErrors).length > 0) return fieldErrors;

  const text = String(message ?? "");

  if (/origem/i.test(text)) return { origin: [text] };
  if (/conta/i.test(text)) return { account_id: [text] };
  // "Ocorreu um erro ao processar o arquivo." não é um problema do arquivo em si.
  if (/arquivo/i.test(text) && !/processar/i.test(text)) return { file: [text] };

  return {};
}

function describeSuccess({ message, processed_count: processedCount }) {
  const base = message || "Arquivo enviado com sucesso.";

  if (!processedCount) {
    return `${base} Nenhum registro novo importado: linhas de saldo/cabeçalho e registros já existentes são ignorados.`;
  }

  return `${base} ${processedCount} ${
    processedCount === 1 ? "registro processado" : "registros processados"
  }.`;
}

/**
 * `GET /api/v1/upload/options` devolve só `id`/`name`. Saldo e tipo de conta já
 * estão no cache de referência quando outra tela passou por aqui: aproveitamos
 * sem request extra (`peekReferenceData`), mantendo `/upload` em 1 request.
 */
function enrichWithCachedAccounts(accounts) {
  const cached = peekReferenceData("accounts");
  if (!Array.isArray(cached) || cached.length === 0) return accounts;

  const byId = new Map(cached.map((account) => [String(account.id), account]));

  return accounts.map((account) => {
    const full = byId.get(String(account.id));
    if (!full) return account;

    return { ...account, balance: full.balance, account_type: full.account_type };
  });
}

/** `GET /api/v1/upload/options` devolve só `id`/`name`: saldo pode não vir. */
function hasBalance(option) {
  return option.balance !== undefined && option.balance !== null;
}

// Lista vazia estável: evita recriar o array a cada render (e reexecutar `useMemo`).
const EMPTY_LIST = [];

export default function FileUpload() {
  const [origin, setOrigin] = useState("");
  const [accountId, setAccountId] = useState("");
  const [file, setFile] = useState(null);
  // A `key` do input é alterada para limpar o arquivo selecionado após o envio.
  const [fileInputKey, setFileInputKey] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [optionsError, setOptionsError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  const handleApiError = useApiErrorHandler(setError);

  /**
   * Opções do formulário em 1 request: `GET /api/v1/upload/options` (§ 8.2)
   * devolve as origens (com `target`/`requires_account`), as contas já sem os
   * cartões e os cartões, tudo ordenado por nome no backend.
   *
   * Fallback (endpoint indisponível): cache de referência de contas e cartões.
   * Contas do tipo cartão têm tela própria (Cartões): nos extratos o alvo é
   * sempre uma conta bancária (`Account::Savings`/`Account::Broker`).
   */
  const fetchOptions = useCallback(async () => {
    try {
      const options = await getUploadOptions();

      // Resposta sem origens = endpoint fora do contrato: cai no fallback.
      if (options.origins.length > 0) {
        return { ...options, accounts: enrichWithCachedAccounts(options.accounts) };
      }
    } catch (err) {
      // Só o 401 sobe para o `useAsyncData` (encerra a sessão pelo hook de erro).
      if (parseApiError(err).unauthorized) throw err;
    }

    const [accountsData, cardsData] = await Promise.all([
      getAccountsReference(),
      getCardsReference(),
    ]);

    return {
      origins: null,
      accounts: sortByName(
        accountsData.filter((account) => account.account_type !== CARD_ACCOUNT_TYPE)
      ),
      cards: sortByName(cardsData),
    };
  }, []);

  const {
    data: options,
    loading: loadingOptions,
    reload: loadOptions,
  } = useAsyncData(fetchOptions, {
    initialData: null,
    fallbackMessage: "Erro ao carregar contas e cartões. Tente novamente mais tarde.",
    onError: setOptionsError,
  });

  const accounts = options?.accounts ?? EMPTY_LIST;
  const cards = options?.cards ?? EMPTY_LIST;
  // Origens do backend (§ 8.2) mandam no `label`/`target`/`requires_account`;
  // a lista local é o fallback.
  const origins = options?.origins?.length ? options.origins : FILE_ORIGIN_OPTIONS;

  const target = origin ? originTarget(origin, origins) : null;
  const requiresAccount = Boolean(origin) && originRequiresAccount(origin, origins);

  const targetOptions = useMemo(() => {
    if (target === "card") return cards;
    if (target === "account") return accounts;
    return [];
  }, [target, accounts, cards]);

  const targetMissing = requiresAccount && targetOptions.length === 0;

  // As listas podem chegar depois do mount: derivamos a seleção válida a partir
  // da lista atual em vez de confiar apenas no estado (igual a TransferForm.jsx).
  const selectedAccountId = targetOptions.some(
    (option) => String(option.id) === String(accountId)
  )
    ? String(accountId)
    : targetOptions[0]
      ? String(targetOptions[0].id)
      : "";

  const handleOriginChange = (e) => {
    setOrigin(e.target.value);
    setAccountId("");
    setFieldErrors({});
    setError(null);
    setSuccess(null);
  };

  const handleAccountChange = (e) => {
    setAccountId(e.target.value);
    setFieldErrors({});
  };

  const handleFileChange = (e) => {
    setFile(e.target.files?.[0] ?? null);
    setFieldErrors({});
    setSuccess(null);
  };

  const clearFile = () => {
    setFile(null);
    setFileInputKey((key) => key + 1);
    setFieldErrors({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (submitting) return;

    const clientErrors = {};

    if (!origin) {
      clientErrors.origin = ["Selecione a origem do arquivo."];
    }

    if (requiresAccount && !selectedAccountId) {
      clientErrors.account_id = [
        target === "card"
          ? "Selecione o cartão da fatura."
          : "Selecione a conta do extrato.",
      ];
    }

    if (!file) {
      clientErrors.file = ["Selecione um arquivo CSV para enviar."];
    } else if (!isCsvFile(file)) {
      clientErrors.file = ["O arquivo precisa ser um CSV (.csv)."];
    }

    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setError(null);
      setSuccess(null);
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    setError(null);
    setSuccess(null);

    try {
      const result = await uploadFile({
        file,
        origin,
        accountId: requiresAccount ? selectedAccountId : null,
      });

      setSuccess(describeSuccess(result));
      setFile(null);
      setFileInputKey((key) => key + 1);

      // Saldos e faturas mudaram: `uploadFile` já invalidou o cache de referência
      // (usado pelo fallback), então basta recarregar as opções sem piscar a tela.
      await loadOptions({ silent: true });
    } catch (err) {
      const parsed = parseApiError(
        err,
        "Erro ao enviar o arquivo. Tente novamente."
      );

      if (parsed.unauthorized) {
        handleApiError(err, "Erro ao enviar o arquivo. Tente novamente.");
      } else if (parsed.status === 404) {
        // Conta/cartão removido desde o carregamento: descarta o cache e recarrega
        // as opções.
        setError(`${parsed.message} A lista de contas e cartões foi atualizada.`);
        invalidateReferenceData(["accounts", "cards"]);
        await loadOptions({ silent: true });
      } else {
        const mappedErrors = mapUploadFieldErrors(parsed);
        setFieldErrors(mappedErrors);
        // Se a mensagem já está destacada em um campo, não repete no topo da tela.
        setError(
          Object.keys(mappedErrors).length > 0 ? null : parsed.message
        );
      }

      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingOptions) {
    return (
      <div className="center-container">
        <Loader2 className="animate-spin" size={48} />
        <p>Carregando contas e cartões...</p>
      </div>
    );
  }

  const fileSizeLabel = file ? formatFileSize(file.size) : "";

  const accountHint = !origin
    ? "Escolha a origem para selecionar a conta ou o cartão de destino."
    : requiresAccount
      ? "O arquivo importado será lançado neste registro."
      : "Opcional: em transferências, as contas são identificadas pelo nome dentro do CSV.";

  return (
    <div className="page-container">
      <header className="page-header">
        <h1>Importar Arquivo</h1>
        <p>
          Envie o CSV do extrato, da fatura ou das transferências para importar
          as transações automaticamente.
        </p>
      </header>

      {(error || optionsError) && (
        <div className="error-message">{error || optionsError}</div>
      )}

      {success && (
        <div className="success-message">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      <section className="upload-card">
        <h2>Dados do arquivo</h2>

        <form onSubmit={handleSubmit} className="upload-form">
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="origin">Origem</label>
              <select
                id="origin"
                value={origin}
                onChange={handleOriginChange}
                disabled={submitting}
              >
                <option value="">Selecione a origem</option>
                {origins.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <span className="form-hint">
                Define qual leitor de CSV o servidor vai usar.
              </span>
              {fieldErrors.origin && (
                <span className="field-error">{fieldErrors.origin[0]}</span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="account_id">
                {target === "card" ? "Cartão" : "Conta"}
              </label>
              <select
                id="account_id"
                value={requiresAccount ? selectedAccountId : ""}
                onChange={handleAccountChange}
                disabled={submitting || !requiresAccount || targetMissing}
              >
                {!requiresAccount ? (
                  <option value="">
                    {origin ? "Não se aplica" : "Selecione a origem primeiro"}
                  </option>
                ) : targetOptions.length === 0 ? (
                  <option value="">Nenhum registro disponível</option>
                ) : (
                  targetOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                      {hasBalance(option) ? ` · ${formatCurrency(option.balance)}` : ""}
                      {target === "account" && option.account_type
                        ? ` · ${accountTypeLabel(option.account_type)}`
                        : ""}
                    </option>
                  ))
                )}
              </select>
              <span className="form-hint">{accountHint}</span>
              {fieldErrors.account_id && (
                <span className="field-error">{fieldErrors.account_id[0]}</span>
              )}
            </div>
          </div>

          {targetMissing && (
            <div className="empty-panel">
              {target === "card" ? (
                <CreditCard size={40} opacity={0.2} />
              ) : (
                <Landmark size={40} opacity={0.2} />
              )}
              <p>
                {target === "card"
                  ? "Você ainda não cadastrou nenhum cartão para receber esta fatura."
                  : "Você ainda não cadastrou nenhuma conta para receber este extrato."}
              </p>
              <Link
                to={target === "card" ? "/cards" : "/accounts"}
                className="btn-secondary"
              >
                {target === "card" ? "Ir para Cartões" : "Ir para Contas"}
              </Link>
            </div>
          )}

          <div className="form-group">
            <label htmlFor="file">Arquivo CSV</label>
            <input
              key={fileInputKey}
              id="file"
              name="upload[file]"
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              disabled={submitting}
            />
            {file ? (
              <div className="selected-file">
                <FileSpreadsheet size={16} />
                <span className="selected-file-name">{file.name}</span>
                {fileSizeLabel && (
                  <span className="selected-file-size">{fileSizeLabel}</span>
                )}
                <button
                  type="button"
                  className="file-clear"
                  onClick={clearFile}
                  disabled={submitting}
                  aria-label="Remover arquivo selecionado"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <span className="form-hint">
                Formato aceito: .csv (extrato, fatura ou transferências).
              </span>
            )}
            {fieldErrors.file && (
              <span className="field-error">{fieldErrors.file[0]}</span>
            )}
          </div>

          <div className="form-actions">
            <button
              type="submit"
              className="btn-primary"
              disabled={submitting || targetMissing}
            >
              {submitting ? (
                <Loader2 className="animate-spin" size={18} />
              ) : (
                <FileUp size={18} />
              )}
              <span>{submitting ? "Enviando..." : "Enviar arquivo"}</span>
            </button>
          </div>

          {submitting && (
            <span className="upload-status" role="status">
              <Loader2 className="animate-spin" size={16} />
              Processando o arquivo no servidor. Isso pode levar alguns segundos.
            </span>
          )}
        </form>
      </section>

      <style>{`
        .page-container {
          max-width: 1126px;
          margin: 0 auto;
          padding: 40px 20px;
          flex-grow: 1;
        }

        .page-header {
          margin-bottom: 32px;
          text-align: left;
        }

        .page-header h1 {
          margin: 0 0 8px;
        }

        .page-header p {
          color: var(--text);
          font-size: 18px;
          margin: 0;
        }

        .upload-card {
          background-color: var(--bg);
          border: 1px solid var(--accent-border);
          border-radius: 16px;
          padding: 32px;
          box-shadow: var(--shadow);
          text-align: left;
        }

        .upload-card h2 {
          margin-top: 0;
          margin-bottom: 24px;
          font-size: 20px;
        }

        .upload-form {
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

        .form-group input[type="file"] {
          padding: 10px 12px;
          cursor: pointer;
        }

        .form-group input:focus,
        .form-group select:focus {
          border-color: var(--accent);
        }

        .form-group input:disabled,
        .form-group select:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .form-hint {
          font-size: 13px;
          color: var(--text);
        }

        .field-error {
          font-size: 14px;
          color: #ff3b3b;
        }

        .selected-file {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px 12px;
          border-radius: 8px;
          border: 1px solid var(--accent-border);
          background-color: var(--accent-bg);
          color: var(--text-h);
          font-size: 14px;
        }

        .selected-file-name {
          font-weight: 600;
          overflow-wrap: anywhere;
        }

        .selected-file-size {
          color: var(--text);
          font-size: 13px;
        }

        .file-clear {
          display: flex;
          align-items: center;
          justify-content: center;
          margin-left: auto;
          padding: 4px;
          border: none;
          border-radius: 6px;
          background: none;
          color: var(--text);
          cursor: pointer;
        }

        .file-clear:hover {
          color: #ff3b3b;
          background-color: rgba(255, 59, 59, 0.1);
        }

        .file-clear:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .form-actions {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 12px;
          margin-top: 8px;
        }

        .upload-status {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 14px;
          color: var(--text);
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
          text-decoration: none;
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
          justify-content: center;
          gap: 12px;
          padding: 32px 24px;
          border: 1px dashed var(--border);
          border-radius: 12px;
          background-color: var(--code-bg);
          color: var(--text);
          text-align: center;
        }

        .empty-panel p {
          margin: 0;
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

          .upload-card {
            padding: 24px;
          }

          .form-actions,
          .upload-status {
            justify-content: center;
            text-align: center;
          }
        }
      `}</style>
    </div>
  );
}

