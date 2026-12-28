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
 * - `onError` permite gravar a mensagem em um estado próprio da tela; sem ele
 *   o erro fica em `error` do hook.
 * - `reload({ silent: true })` refaz a carga mantendo os dados atuais (para
 *   atualizações após salvar/criar, sem piscar o estado de loading).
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
  const handleApiError = useApiErrorHandler(onError ?? setError);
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
    async ({ silent = false } = {}) => {
      const requestId = requestRef.current + 1;
      requestRef.current = requestId;

      if (!silent) {
        setLoading(true);
        setError(null);
      }

      try {
        const result = await loaderRef.current();

        if (!mountedRef.current || requestRef.current !== requestId) return null;

        setError(null);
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
    [fallbackMessage, handleApiError]
  );

  // Carga inicial (e a cada mudança de `deps`): `silent` evita `setState`
  // síncrono no efeito — `loading` já nasce `true`.
  useEffect(() => {
    // `reload` é assíncrono: o `setState` do hook acontece depois do `await`
    // da requisição. A regra não distingue isso de um `setState` síncrono.
    // eslint-disable-next-line react/set-state-in-effect
    reload({ silent: true });
    // `deps` é controlado pela tela (mesmo contrato de `useEffect`);
    // `reload` só muda quando `fallbackMessage`/`setError`/`onError` mudam.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, setData, loading, error, reload };
}
