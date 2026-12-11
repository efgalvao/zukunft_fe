// src/services/auth.js
import api from "./api";

export async function login(username, password) {
  const response = await api.post("/login", {
    user: { username, password },
  });

  const token = response.headers.authorization;
  if (token) {
    localStorage.setItem("token", token);
  }

  return response.data;
}

export async function signup(name, username, email, password, passwordConfirmation) {
  const response = await api.post("/signup", {
    user: {
      name,
      username,
      email,
      password,
      password_confirmation: passwordConfirmation,
    },
  });

  const token = response.headers.authorization;
  if (token) {
    localStorage.setItem("token", token);
  }

  return response.data;
}

export async function logout() {
  await api.delete("/logout");
  localStorage.removeItem("token");
}
