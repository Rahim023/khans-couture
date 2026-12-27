import { useEffect, useState } from "react";
import { checkBag } from "./Selection";
import { hasDemo } from "./demo";
import { useStockRefresh } from "./useStockRefresh";

export function useBagAvailability(cart) {
  const enabled = !!cart.length && !hasDemo(cart);
  const version = useStockRefresh(enabled);
  const [attempt, retry] = useState(0);
  const [result, set] = useState(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const finish = (issue,soldOut) => {
      if (!controller.signal.aborted) set({ cart, issue,soldOut });
    };
    checkBag(cart, controller.signal).then(() => finish(""), error =>
      finish(error.isAxiosError ? "Could not confirm availability. Check your bag or retry." : error.message,error.soldOut)
    );
    return () => controller.abort();
  }, [cart, enabled, version, attempt]);

  const current = result?.cart === cart && enabled;
  return {
    ready: current && !result.issue,
    soldOut:current?result.soldOut:null,
    issue: current ? result.issue : "",
    refresh: () => { set(null); retry(n => n + 1); }
  };
}
