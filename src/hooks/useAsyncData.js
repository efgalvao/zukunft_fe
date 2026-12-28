// src/hooks/useAsyncData.js
import { useCallback, useEffect, useRef, useState } from "react";
import { useApiErrorHandler } from "./useApiErrorHandler";

const DEFAULT_ERROR_MESSAGE =
  "Não foi possível carregar os dados. Tente novamente mais tarde.";

/**
 * Padrão único de carga de dados nas telas (substitui os blocos repetidos de
 * `useState`/`useCallback`/`useEffect` com `loading`/`error`).
 *
 * - `loader()` deve devolver a Promise com os dados já normalizados.
 * - `deps` controla quando a carga é refeita (ex.: `[id]`).
 * - `initialData` é o valor de `data` antes da primeira resposta.
 * - `onError` permite gravar a mensagem em um estado próprio da tela (é usado
 *   como `setState`: recebe a mensagem no erro e `null` quando a carga tem
 *   sucesso); sem ele o erro fica em `error` do hook.
 * - `reload({ silent: true })` refaz a carga mantendo os dados atuais (para
 *   atualizações após salvar/criar, sem piscar o estado de loading).
 * - `reload({ silent: true, force: true })` repassa `force` ao loader
 *   (`loader({ force })`), para que loaders baseados em `get*Reference` ignorem
 *   o cache de referência ao atender o botão "Atualizar".
 *
 * Erros passam pelo `useApiErrorHandler` (mensagem amigável para `422` etc. e
 * logout + `/login` em `401`). Respostas de requisições obsoletas são
 * descartadas, evitando que uma resposta lenta sobrescreva a mais recente.
 */
export function useAsyncData(
  loader,
  { deps = [], initialData = null, fallbackMessage = DEFAULT_ERROR_MESSAGE, onError } = {}
) {
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loaderRef = useRef(loader);
  const setErrorSink = onError ?? setError;
  const handleApiError = useApiErrorHandler(setErrorSink);
  const requestRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    loaderRef.current = loader;
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const reload = useCallback(
    async ({ silent = false, force = false } = {}) => {
      const requestId = requestRef.current + 1;
      requestRef.current = requestId;

      if (!silent) {
        setLoading(true);
        setErrorSink(null);
      }

      try {
        const result = await loaderRef.current({ force });

        if (!mountedRef.current || requestRef.current !== requestId) return null;

        setErrorSink(null);
        setData(result);
        return result;
      } catch (err) {
        if (!mountedRef.current || requestRef.current !== requestId) return null;

        handleApiError(err, fallbackMessage);
        return null;
      } finally {
        if (mountedRef.current && requestRef.current === requestId) setLoading(false);
      }
    },
    [fallbackMessage, handleApiError, setErrorSink]
  );

  // Carga inicial (e a cada mudança de `deps`, ex.: troca de filtro/mês):
  // `loading` volta a `true` como nas telas antes da migração.
  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect
    reload();
    // `deps` é controlado pela tela (mesmo contrato de `useEffect`);
    // `reload` só muda quando `fallbackMessage`/`setError`/`onError` mudam.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, setData, loading, error, reload };
}
