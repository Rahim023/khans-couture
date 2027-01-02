
import axios from "axios";

const normalizeApiUrl = (value) => {
  if (!value && import.meta.env?.PROD) {
    throw new Error("VITE_API_URL or VITE_API_BASE must be configured in production.");
  }
  const fallback = "http://localhost:5000/api";
  if (!value) return fallback;
  const trimmed = String(value).trim().replace(/\/+$/, "");
  if (/\/api$/i.test(trimmed)) return trimmed;
  return `${trimmed}/api`;
};

const canonicalUrl = import.meta.env?.VITE_API_URL || import.meta.env?.VITE_API_BASE;
export const API_BASE_URL = normalizeApiUrl(canonicalUrl);

export const api = axios.create({
  baseURL: API_BASE_URL,
  allowAbsoluteUrls: false,
});

function relativeOnly(config) {
  // Never send a bearer token to an absolute URL, even if a caller passes one.
  if (typeof config.url !== "string" || !/^\/(?![\\/])/.test(config.url) ||
      /[\\\x00-\x20]/.test(config.url) || config.baseURL !== API_BASE_URL)
    throw new Error("Invalid API route");
  return config;
}
api.interceptors.request.use((config) => {
  relativeOnly(config);
  // Bound reads only. A slow checkout or upload may still be committing.
  if (config.method === "get" && !config.timeout) config.timeout = 15000;
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Public reads never need the customer's token or a JSON request body.
export const publicApi = axios.create({
  baseURL: API_BASE_URL,
  allowAbsoluteUrls: false,
  timeout: 15000,
});

publicApi.interceptors.request.use(relativeOnly);
publicApi.interceptors.response.use(response => response, async error => {
  const config = error.config;
  // One jittered retry for busy public reads only. Never retry purchases,
  // payments, account mutations or any other authenticated operations.
  if (error.response?.status !== 503 || !config || config.method !== "get" ||
      config.kcRetried || config.signal?.aborted) throw error;
  const delay = Number(error.response.headers?.["retry-after"] || 1);
  if (!Number.isFinite(delay) || delay > 5) throw error;
  config.kcRetried = true;
  await new Promise(resolve => setTimeout(resolve, Math.max(0, delay) * 1000 + Math.random() * 250));
  if (config.signal?.aborted) throw error;
  return publicApi.request(config);
});

export default api;