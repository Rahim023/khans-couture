import React, { useState } from "react";
import { MessageCircle, Copy } from "lucide-react";
import PopupModal from "./PopupModal";
import {
  copyOrderMessage,
  openWhatsApp,
  validateWhatsAppNumber,
  getWhatsAppNumber,
} from "../utils/whatsapp";

export default function WhatsAppOrderButton({
  message,
  label = "Order on WhatsApp",
  onBeforeOpen,
  disabled = false,
  className = "",
}) {
  const [showConfigError, setShowConfigError] = useState(false);
  const [copyFallback, setCopyFallback] = useState(false);
  const [copied, setCopied] = useState(false);

  const [checking, setChecking] = useState(false);
  const handleClick = async () => {
    if (disabled || checking) return;
    if (!validateWhatsAppNumber(getWhatsAppNumber())) {
      setShowConfigError(true);
      return;
    }
    if (onBeforeOpen) {
      setChecking(true);
      try {
        if (await onBeforeOpen() === false) return;
      } finally {
        setChecking(false);
      }
    }
    if (!message) {
      setCopyFallback(true);
      return;
    }
    openWhatsApp(message);
  };

  const handleCopy = async () => {
    try {
      await copyOrderMessage(message);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled || checking}
        className={className || "inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#25D366] px-6 py-4 font-bold text-white transition hover:bg-[#1DA851] disabled:cursor-not-allowed disabled:opacity-50"}
      >
        <MessageCircle size={20} />
        {label}
      </button>
      {message && message.length > 1500 && (
        <button
          type="button"
          onClick={handleCopy}
          className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-brand-gold px-6 py-3 font-bold text-brand-navy transition hover:bg-brand-gold"
        >
          <Copy size={18} />
          {copied ? "Message copied" : "Copy order message"}
        </button>
      )}

      <PopupModal
        isOpen={showConfigError}
        title="WhatsApp is not configured"
        message="The business WhatsApp number is missing or invalid. Please contact the store directly or try again later."
        closeModal={() => setShowConfigError(false)}
        redirectTo=""
      />

      {copyFallback && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-xl">
            <h2 className="text-xl font-bold text-brand-navy">Nothing to send yet</h2>
            <p className="mt-2 text-sm text-brand-charcoal">Please complete the required product options first.</p>
            <button type="button" onClick={() => setCopyFallback(false)} className="mt-5 rounded-full bg-brand-navy px-6 py-3 font-bold text-brand-gold">Close</button>
          </div>
        </div>
      )}
    </>
  );
}
