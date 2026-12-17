// src/utils/apiErrors.js

const DEFAULT_MESSAGE = "Não foi possível concluir a operação. Tente novamente.";
const CONNECTION_MESSAGE =
  "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.";

function stringify(value) {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map(stringify).filter(Boolean).join(", ");
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (typeof value === "object") {
    return Object.values(value).map(stringify).filter(Boolean).join(", ");
  }
  return "";
}

function mergeFieldErrors(target, source) {
  if (!source || typeof source !== "object" || Array.isArray(source)) return;

  Object.entries(source).forEach(([field, value]) => {
    if (field === "base") return;

    const messages = Array.isArray(value)
      ? value.map(stringify).filter(Boolean)
      : [stringify(value)].filter(Boolean);

    if (messages.length > 0) {
      target[field] = [...(target[field] ?? []), ...messages];
    }
  });
}

/**
 * Converte um erro do axios em uma estrutura utilizável pela UI.
 *
 * Formatos previstos no api-contract.md:
 * - contas: `{ "name": ["can't be blank"] }` ou `{ "errors": { "name": [...] } }`
 * - transações: `{ "error": ["Title can't be blank"] }` ou `{ "error": { "title": [...] } }`
 * - anticipate/consolidate: `{ "error": "mensagem" }`
 * - 401: redirecionamento para o login (tratado pelos hooks das páginas)
 */
export function parseApiError(error, fallbackMessage = DEFAULT_MESSAGE) {
  const response = error?.response;

  if (!response) {
    return {
      status: null,
      unauthorized: false,
      message: CONNECTION_MESSAGE,
      fieldErrors: {},
    };
  }

  if (response.status === 401) {
    return {
      status: 401,
      unauthorized: true,
      message: "Sessão expirada. Por favor, faça login novamente.",
      fieldErrors: {},
    };
  }

  const data = response.data;
  const fieldErrors = {};
  const messages = [];

  if (data && typeof data === "object") {
    const payloads = [data.errors, data.error].filter(
      (payload) => payload !== undefined && payload !== null
    );

    payloads.forEach((payload) => {
      if (typeof payload === "object" && !Array.isArray(payload)) {
        mergeFieldErrors(fieldErrors, payload);
        if (payload.base) messages.push(stringify(payload.base));
        return;
      }

      const text = stringify(payload);
      if (text) messages.push(text);
    });

    // Erros de validação do Rails sem envelope: { "name": ["can't be blank"] }
    if (payloads.length === 0) {
      const { base, ...rest } = data;
      mergeFieldErrors(fieldErrors, rest);
      if (base) messages.push(stringify(base));
    }
  } else if (typeof data === "string" && data.trim()) {
    messages.push(data.trim());
  }

  const text = messages.filter(Boolean).join(" · ");

  if (response.status === 404) {
    // Várias rotas respondem 404 com `{"error": "Not Found"}`; nesse caso usamos
    // a mensagem amigável em pt-BR em vez de exibir o texto genérico da API.
    const isGenericNotFound = /^not found$/i.test(text.trim());
    return {
      status: 404,
      unauthorized: false,
      message:
        text && !isGenericNotFound
          ? text
          : "Registro não encontrado. Ele pode ter sido removido.",
      fieldErrors: {},
    };
  }

  return {
    status: response.status,
    unauthorized: false,
    message:
      text ||
      (Object.keys(fieldErrors).length > 0
        ? "Verifique os campos destacados abaixo."
        : fallbackMessage),
    fieldErrors,
  };
}
