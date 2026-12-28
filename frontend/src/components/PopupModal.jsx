import React, { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { Check, Heart, ShoppingBag, X, AlertCircle } from "lucide-react";
import "./popup.css";

export default function PopupModal({
  isOpen,
  message = "",
  closeModal,
  redirectTo,
  title = "Perfect!",
  actionLabel,
  actionIcon = null,
  kind,
  onAction,
  tone = "success",
}) {
  const closeRef = useRef(null);
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement;
    closeRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") { event.preventDefault(); closeModal(); }
      if (event.key === "Tab") {
        const dialog = closeRef.current?.closest('[role="dialog"]');
        const buttons = dialog?.querySelectorAll('button:not([disabled]), a[href]');
        if (!buttons?.length) return;
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); previous?.focus(); };
  }, [isOpen, closeModal]);

  const text = String(message).toLowerCase();
  const Icon = tone === "warning" ? AlertCircle : kind==="wishlist"?Heart:kind==="cart"?ShoppingBag:text.includes("wishlist") ? Heart : text.includes("cart") || text.includes("bag") ? ShoppingBag : Check;
  const label = actionLabel || (redirectTo ? `View ${redirectTo.replace("/", "")}` : "Continue");

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div className="kc-popup-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeModal}>
          <motion.div className="kc-popup" role="dialog" aria-modal="true" aria-label={title} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} onClick={(event) => event.stopPropagation()}>
            <button ref={closeRef} type="button" className="kc-popup-close" aria-label="Close" onClick={closeModal}><X size={20} /></button>
            <span className="kc-popup-icon"><Icon size={22} /></span>
            <small className="kc-popup-brand">Khan’s Couture</small>
            <h2>{title}</h2>
            <p>{message}</p>
            <div className="kc-popup-actions">
              {redirectTo ? <Link className="kc-popup-primary" to={redirectTo} onClick={closeModal}>{actionIcon}{label}</Link> : onAction ? <button className="kc-popup-primary" type="button" onClick={onAction}>{actionIcon}{label}</button> : null}
              <button type="button" className="kc-popup-secondary" onClick={closeModal}>{onAction ? "Cancel" : "Close"}</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
