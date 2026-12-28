// src/contexts/AuthContext.jsx
import { createContext, useContext, useState } from "react";
import { login, signup, logout } from "../services/auth";
import { clearReferenceData } from "../services/referenceData";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem("user");
    return savedUser ? JSON.parse(savedUser) : null;
  });

  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return Boolean(localStorage.getItem("token"));
  });

  async function signIn(username, password) {
    const data = await login(username, password);
    localStorage.setItem("user", JSON.stringify(data.user));
    setUser(data.user);
    setIsAuthenticated(true);
    return data;
  }

  async function signUp(name, username, email, password, passwordConfirmation) {
    const data = await signup(name, username, email, password, passwordConfirmation);
    if (localStorage.getItem("token") && data.user) {
      localStorage.setItem("user", JSON.stringify(data.user));
      setUser(data.user);
      setIsAuthenticated(true);
    }
    return data;
  }

  async function signOut() {
    try {
      await logout();
    } finally {
      // Garante a limpeza local mesmo se o token já tiver expirado no Rails
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      // Cache de contas/categorias/cartões é por usuário: nunca sobrevive ao logout.
      clearReferenceData();
      setUser(null);
      setIsAuthenticated(false);
    }
  }

  return (
    <AuthContext.Provider value={{ user, isAuthenticated, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
