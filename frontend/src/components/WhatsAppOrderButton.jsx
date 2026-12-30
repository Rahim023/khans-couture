import { useMember } from "../access/Member";
import { api } from "../services/api";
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
  stockRequest,
  disabled = false,
  className = "",
}) {
  const { requireLogin } = useMember();
  const [showConfigError, setShowConfigError] = useState(false);
  const [copyFallback, setCopyFallback] = useState(false);
  const [copied, setCopied] = useState(false);

  const attempt = React.useRef(null);
  const [requestError, setRequestError] = useState("");
  const [checking, setChecking] = useState(false);
  const handleClick = async () => {
    if (disabled || checking || !requireLogin()) return;
    if (!validateWhatsAppNumber(getWhatsAppNumber())) {
      setShowConfigError(true);
      return;
    }
    let outgoing=message;
    if (onBeforeOpen || stockRequest) {
      setChecking(true);
      try {
        const prepared = await onBeforeOpen?.();
        if (prepared === false) return;
        if (typeof prepared === "string") outgoing = prepared;
        if (stockRequest) {
          const { unavailable, ...item } = stockRequest;
          const payload = { items: [item], unavailable };
          const fingerprint = JSON.stringify(payload);
          if (attempt.current?.fingerprint !== fingerprint)
            attempt.current = { fingerprint, key: crypto.randomUUID() };
          const { data } = await api.post("/orders/requests", { ...payload, key: attempt.current.key }, { timeout: 20000 });
          if (!data.reference) throw Error();
          outgoing = "Enquiry " + data.reference + "\n" + message;
        }
      } catch (error) {
        setRequestError(error.response?.data?.message || "Check My enquiries before retrying.");
        return;
      } finally {
        setChecking(false);
      }
    }
    if (!outgoing) {
      setCopyFallback(true);
      return;
    }
    openWhatsApp(outgoing);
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

      <PopupModal isOpen={!!requestError} title="Check your enquiry" message={requestError}
        closeModal={() => setRequestError("")} tone="warning"/>
      <PopupModal
        isOpen={showConfigError}
        title="WhatsApp is not configured"
        message="The business WhatsApp number is missing or invalid. Please contact the store directly or try again later."
        closeModal={() => setShowConfigError(false)}
        tone="warning"
      />

      <PopupModal isOpen={copyFallback} title="Nothing to send yet"
        message="Please complete the required product options first."
        tone="warning" closeModal={()=>setCopyFallback(false)} />
    </>
  );
}
