import { useSyncExternalStore } from "react";
import { publicApi } from "../services/api.js";
import { logo, instagram } from "../storefront/brand.js";
export const defaults = {
  name: "Khan’s Couture",
  logo,
  instagram,
  address: "Nawanshahr, Punjab, India",
  hours: "",
  mapsUrl: "",
  handPieces: "",
  weddingPieces: "",
  email: "",
  phone: "",
  facebook: "",
  whatsapp: String(import.meta.env?.VITE_WHATSAPP_NUMBER || "").replace(
    /\D/g,
    "",
  ),
  terms: "",
  returns: "",
  cad: 1 / Number(import.meta.env?.VITE_CAD_PER_INR || 1 / 62),
  usd: 1 / Number(import.meta.env?.VITE_USD_PER_INR || 1 / 83),
  methods: ["Cash", "UPI", "Card"],
};
let shop = defaults,
  request,
  version = 0,
  last = 0;
const listeners = new Set();
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const currentShop = () => shop;
export const useShop = () => useSyncExternalStore(subscribe, currentShop);
export function setShop(values, notify = false) {
  version++;
  const next = { ...defaults, ...values };
  if (JSON.stringify(next) !== JSON.stringify(shop)) {
    shop = next;
    listeners.forEach((fn) => fn());
  }
  last = Date.now();
  if (notify)
    try {
      localStorage.setItem("kc-settings-change", String(last));
    } catch {}
}
export function watchShop() {
  function load() {
    if (request || Date.now() - last < 30000) return;
    const start = version;
    request = publicApi
      .get("/business-settings", { timeout: 8000 })
      .then(({ data }) => {
        if (start === version && data && typeof data === "object")
          setShop(data);
      })
      .catch(() => {})
      .finally(() => {
        request = null;
      });
  }
  function sync(e) {
    if (e.key === "kc-settings-change") {
      last = 0;
      version++;
      Promise.resolve(request).then(load);
    }
  }
  load();
  window.addEventListener("focus", load);
  window.addEventListener("storage", sync);
  return () => {
    window.removeEventListener("focus", load);
    window.removeEventListener("storage", sync);
  };
}
