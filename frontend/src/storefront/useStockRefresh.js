import { useEffect, useState } from "react";

// A product tab may stay open while a showroom sale is recorded elsewhere.
export function useStockRefresh(enabled = true, interval = 15000) {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let last = Date.now();
    let deferred;
    function refresh() {
      if (document.hidden) return;
      clearTimeout(deferred);
      const wait = 2000 - (Date.now() - last);
      if (wait > 0) {
        deferred = setTimeout(refresh, wait);
        return;
      }
      last = Date.now();
      setVersion(n => n + 1);
    }
    function focusRefresh() {
      if (Date.now() - last >= 2000) refresh();
    }
    function changed(event) {
      if (event.key === "kc-stock-change") refresh();
    }
    const timer = setInterval(refresh, Math.round(interval * (0.9 + 0.2 * Math.random())));
    document.addEventListener("visibilitychange", focusRefresh);
    window.addEventListener("focus", focusRefresh);
    window.addEventListener("pageshow", focusRefresh);
    window.addEventListener("storage", changed);
    return () => {
      clearInterval(timer);
      clearTimeout(deferred);
      document.removeEventListener("visibilitychange", focusRefresh);
      window.removeEventListener("focus", focusRefresh);
      window.removeEventListener("pageshow", focusRefresh);
      window.removeEventListener("storage", changed);
    };
  }, [enabled, interval]);
  return version;
}
