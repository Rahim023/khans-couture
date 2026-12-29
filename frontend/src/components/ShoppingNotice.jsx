import React, { useEffect, useState, useRef } from "react";
import PopupModal from "./PopupModal";
import { ArrowRight } from "lucide-react";

export function notifyShopping(kind, ok, name, reason) {
  const bag = kind === "cart";
  window.dispatchEvent(
    new CustomEvent("kc-shopping-notice", {
      detail: {
        kind,
        tone: ok ? "success" : "warning",
        title: ok
          ? bag
            ? "Added to your bag"
            : "Saved to your wishlist"
          : bag
            ? "Check your selection"
            : "Couldn’t save this piece",
        message: ok
          ? name || "Your selection"
          : reason ||
            (bag
              ? "Check the size, available stock and quantity already in your bag."
              : "Please try again or refresh your wishlist."),
        redirectTo: bag ? "/cart" : "/wishlist",
        actionLabel: bag ? "View cart" : "View wishlist",
      },
    }),
  );
  return ok;
}
export default function ShoppingNotice() {
  const [notice, set] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    const listen = (e) => set(e.detail);
    window.addEventListener("kc-shopping-notice", listen);
    return () => window.removeEventListener("kc-shopping-notice", listen);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const node = ref.current;
    if (!node.showModal) { node.setAttribute("open", ""); return; }
    node.showModal();
    return () => node.close();
  }, [notice]);
  return notice ? (
    <dialog
      className="kc-shop-dialog"
      ref={ref}
      aria-label={notice.title}
      onCancel={() => set(null)}
    >
      <PopupModal
        {...notice}
        isOpen
        closeModal={() => set(null)}
        actionIcon={<ArrowRight size={16} />}
      />
    </dialog>
  ) : null;
}
