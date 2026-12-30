import React, { useState } from "react";
import { api } from "../services/api";

export default function OrderInvoice({ order }) {
  const [busy, wait] = useState(false);
  const [failed, fail] = useState(false);
  const number = order?.invoiceNumber || order?.invoice?.number;
  if (!number || !order.orderId) return null;
  async function download() {
    wait(true);
    fail(false);
    try {
      const { data } = await api.get("/orders/invoice/" + encodeURIComponent(order.orderId), { responseType: "blob" });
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
  return <>
    <button type="button" className="cf-link" disabled={busy} onClick={download}>
      {busy ? "Preparing invoice…" : "Download invoice · " + number}
    </button>
    {failed && <p role="alert">Invoice unavailable. Please try again.</p>}
  </>;
}
