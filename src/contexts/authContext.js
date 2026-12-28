// src/contexts/authContext.js
import { createContext, useContext } from "react";

/**
 * Contexto de autenticação separado do provider para que `AuthContext.jsx`
 * exporte apenas o componente `AuthProvider` (regra
 * `react/only-export-components` do linter).
 */
export const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}
