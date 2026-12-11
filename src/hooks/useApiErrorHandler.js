// src/hooks/useApiErrorHandler.js
import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { parseApiError } from "../utils/apiErrors";

/**
 * Padrão de tratamento de erros já adotado no app (mesmo comportamento de Categories.jsx):
 * grava a mensagem no estado de erro e, em caso de 401, encerra a sessão e volta para o login.
 */
export function useApiErrorHandler(setError) {
  const navigate = useNavigate();
  const { signOut } = useAuth();

  return useCallback(
    (error, fallbackMessage) => {
      const { message, unauthorized } = parseApiError(error, fallbackMessage);
      setError(message);

      if (unauthorized) {
        signOut().finally(() => navigate("/login"));
      }

      return message;
    },
    [navigate, setError, signOut]
  );
}
