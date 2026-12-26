import { useEffect, useState } from "react";

// A product tab may stay open while a showroom sale is recorded elsewhere.
export function useStockRefresh(enabled = true, interval = 15000) {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    function refresh() {
      if (!document.hidden) setVersion(n => n + 1);
    }
    function changed(event) {
      if (event.key === "kc-stock-change") refresh();
    }
    const timer = setInterval(refresh, interval);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", changed);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("storage", changed);
    };
  }, [enabled, interval]);
  return version;
}
