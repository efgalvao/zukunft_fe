import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:3000",
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = token;
  }

  // Uploads enviam `FormData` (Fatia 8 - Arquivos). O `Content-Type: application/json`
  // fixo na instância faria o axios serializar o FormData como JSON. Forçamos
  // `multipart/form-data` (sem boundary) e o browser completa com
  // `multipart/form-data; boundary=...`. Requisições JSON não são afetadas.
  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    if (typeof config.headers?.setContentType === "function") {
      config.headers.setContentType("multipart/form-data");
    } else if (config.headers) {
      config.headers["Content-Type"] = "multipart/form-data";
    }
  }

  return config;
});

export default api;
