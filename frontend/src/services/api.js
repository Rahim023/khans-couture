
import axios from "axios";

const normalizeApiUrl = (value) => {
  if (!value && import.meta.env.PROD) {
    throw new Error("VITE_API_URL or VITE_API_BASE must be configured in production.");
  }
  const fallback = "http://localhost:5000/api";
  if (!value) return fallback;
  const trimmed = String(value).trim().replace(/\/+$/, "");
  if (/\/api$/i.test(trimmed)) return trimmed;
  return `${trimmed}/api`;
};

const canonicalUrl = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE;
export const API_BASE_URL = normalizeApiUrl(canonicalUrl);

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  // Bound reads only. A slow checkout or upload may still be committing.
  if (config.method === "get" && !config.timeout) config.timeout = 15000;
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default api;