// src/pages/Cadastro.jsx
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/authContext";
import { parseApiError } from "../utils/apiErrors";

export default function Cadastro() {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [errors, setErrors] = useState([]);
  const [loading, setLoading] = useState(false);
  const { signUp } = useAuth();

  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setErrors([]);

    if (password !== passwordConfirmation) {
      setErrors(["As senhas não conferem."]);
      return;
    }

    setLoading(true);

    try {
      await signUp(name, username, email, password, passwordConfirmation);

      // Se o token foi emitido no cadastro, vai direto para o dashboard;
      // caso contrário, redireciona para o login.
      if (localStorage.getItem("token")) {
        navigate("/dashboard");
      } else {
        navigate("/login");
      }
    } catch (err) {
      // `422` do Devise chega como `{ errors: [...] }`; o `parseApiError` junta
      // tudo numa mensagem única ("msg1 · msg2"), padrão de erro do app.
      const { message } = parseApiError(
        err,
        "Não foi possível concluir o cadastro. Verifique o servidor Rails."
      );
      setErrors([message]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ maxWidth: "400px", margin: "4rem auto", fontFamily: "sans-serif" }}>
      <h1>Criar conta</h1>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div>
          <label htmlFor="name">Nome</label>
          <input
            id="name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            placeholder="seu nome"
            style={{ width: "100%", padding: "0.5rem", marginTop: "0.25rem" }}
          />
        </div>

        <div>
          <label htmlFor="username">Nome de usuário</label>
          <input
            id="username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            placeholder="seu nome de usuário"
            style={{ width: "100%", padding: "0.5rem", marginTop: "0.25rem" }}
          />
        </div>

        <div>
          <label htmlFor="email">E-mail</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="seu@email.com"
            style={{ width: "100%", padding: "0.5rem", marginTop: "0.25rem" }}
          />
        </div>

        <div>
          <label htmlFor="password">Senha</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            placeholder="Mínimo de 6 caracteres"
            style={{ width: "100%", padding: "0.5rem", marginTop: "0.25rem" }}
          />
        </div>

        <div>
          <label htmlFor="passwordConfirmation">Confirmar senha</label>
          <input
            id="passwordConfirmation"
            type="password"
            value={passwordConfirmation}
            onChange={(e) => setPasswordConfirmation(e.target.value)}
            required
            minLength={6}
            placeholder="Repita a senha"
            style={{ width: "100%", padding: "0.5rem", marginTop: "0.25rem" }}
          />
        </div>

        {errors.length > 0 && (
          <ul style={{ color: "#dc2626", margin: 0, paddingLeft: "1.2rem", fontSize: "0.9rem" }}>
            {errors.map((msg, index) => (
              <li key={index}>{msg}</li>
            ))}
          </ul>
        )}

        <button
          type="submit"
          disabled={loading}
          style={{ padding: "0.65rem", cursor: loading ? "not-allowed" : "pointer" }}
        >
          {loading ? "Cadastrando..." : "Cadastrar"}
        </button>
      </form>

      <p style={{ marginTop: "1rem", fontSize: "0.9rem" }}>
        Já tem conta? <Link to="/login">Entrar</Link>
      </p>
    </div>
  );
}
