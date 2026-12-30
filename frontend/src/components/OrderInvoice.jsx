import { whatsappUrl, invoiceChat } from "../pos/whatsappInvoice.mjs";
import React, { useState } from "react";
import { api } from "../services/api";

export default function OrderInvoice({ order, recipient }) {
  const [busy, wait] = useState(false);
  const [failed, fail] = useState(false);
  const [url, setUrl] = useState("");
  const number = order?.invoiceNumber || order?.invoice?.number;
  if (!number || !order.orderId) return null;
  const chat =
    recipient &&
    invoiceChat({
      buyer: {
        phone: recipient,
        type: "Registered",
        customerId: order.orderId,
      },
    });
  async function send() {
    wait(true);
    fail(false);
    setUrl("");
    const popup = window.open("about:blank", "_blank");
    if (popup) popup.opener = null;
    try {
      const { data } = await api.post(
        "/admin/pos/sales/" +
          encodeURIComponent("order:" + order.orderId) +
          "/link",
        chat,
      );
      const next = whatsappUrl(data, window.location.origin);
      setUrl(next);
      if (popup && !popup.closed) popup.location.replace(next);
    } catch {
      popup?.close();
      fail(true);
    } finally {
      wait(false);
    }
  }
  async function download() {
    wait(true);
    fail(false);
    try {
      const { data } = await api.get(
        "/orders/invoice/" + encodeURIComponent(order.orderId),
        { responseType: "blob" },
      );
      if (data.type !== "application/pdf") throw Error();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(data);
      link.download = number + ".pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="cf-link"
        disabled={busy}
        onClick={download}
      >
        {busy ? "Preparing invoice…" : "Download invoice · " + number}
      </button>
      {chat && (
        <button type="button" disabled={busy} onClick={send}>
          WhatsApp invoice
        </button>
      )}
      {url && (
        <a href={url} target="_blank" rel="noreferrer">
          Open WhatsApp
        </a>
      )}
      {failed && <p role="alert">Invoice unavailable. Please try again.</p>}
    </>
  );
}
