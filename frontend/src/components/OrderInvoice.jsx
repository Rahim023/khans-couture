import React, { useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import { Download, FileText, MessageCircle, X } from "lucide-react";
import { whatsappUrl, invoiceChat } from "../pos/whatsappInvoice.mjs";
import { api } from "../services/api";
import "./documents.css";

function Preview({ number, path, chat, close }) {
  const dialog = useRef(),
    pages = useRef(),
    [pdf, setPDF] = useState(""),
    [ready, setReady] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [url, setUrl] = useState("");
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    let active = true,
      task,
      link;
    const controller = new AbortController();
    const root = pages.current;
    async function render() {
      const { data } = await api.get(path, {
        responseType: "blob",
        signal: controller.signal,
      });
      if (!active) return;
      if (!data.type.startsWith("application/pdf")) throw Error();
      link = URL.createObjectURL(data);
      setPDF(link);
      const [engine, worker, bytes] = await Promise.all([
        import("pdfjs-dist/build/pdf.min.mjs?url"),
        import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
        data.arrayBuffer(),
      ]);
      if (!active) return;
      const pdfjs = await import(/* @vite-ignore */ engine.default);
      if (!active) return;
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      task = pdfjs.getDocument({ data: bytes, isEvalSupported: false });
      const doc = await task.promise;
      for (let n = 1; active && n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        if (!active) return;
        const canvas = document.createElement("canvas");
        const viewport = page.getViewport({ scale: 2 });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.setAttribute("aria-label", "Invoice page " + n);
        await page.render({ canvasContext: canvas.getContext("2d"), viewport })
          .promise;
        if (!active) return;
        root.appendChild(canvas);
        setReady(true);
      }
    }
    render().catch(() => {
      if (active)
        fail("Preview unavailable. Open the PDF directly or try again.");
    });
    return () => {
      active = false;
      controller.abort();
      task?.destroy();
      root.replaceChildren();
      if (link) URL.revokeObjectURL(link);
      node.close();
    };
  }, [path]);
  async function send() {
    wait(true);
    fail("");
    setUrl("");
    const popup = window.open("about:blank", "_blank");
    if (popup) popup.opener = null;
    try {
      const { data } = await api.post(
        "/admin/pos/sales/" + encodeURIComponent(chat.key) + "/link",
        { phone: chat.phone },
      );
      const next = whatsappUrl(data, window.location.origin);
      setUrl(next);
      if (popup && !popup.closed) popup.location.replace(next);
    } catch {
      popup?.close();
      fail(
        "Couldn’t prepare the WhatsApp link. Check the customer’s number and try again.",
      );
    } finally {
      wait(false);
    }
  }
  return createPortal(
    <dialog
      className="couture-dialog kc-proof"
      aria-label={"Invoice " + number}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <div>
          <small>INVOICE PREVIEW</small>
          <h2>{number}</h2>
        </div>
        <button type="button" aria-label="Close invoice" onClick={close}>
          <X size={18} />
        </button>
      </header>
      <div className="kc-paper">
        {!ready && !error && <p role="status">Preparing your invoice…</p>}
        <div ref={pages} />
      </div>
      {error && <p role="alert">{error}</p>}
      {url && (
        <p role="status">
          <a href={url} target="_blank" rel="noreferrer">
            Open WhatsApp
          </a>{" "}
          and tap Send. The private link expires in seven days.
        </p>
      )}
      {pdf && (
        <footer>
          {!ready && error && (
            <a href={pdf} target="_blank" rel="noreferrer">
              Open PDF
            </a>
          )}
          {(ready || error) && (
            <>
              <a href={pdf} download={number + ".pdf"}>
                <Download size={16} /> Download PDF
              </a>
              {chat && (
                <button
                  type="button"
                  className="kc-affirm"
                  disabled={busy}
                  onClick={send}
                >
                  <MessageCircle size={16} />
                  {busy ? "Preparing…" : "WhatsApp · +" + chat.phone}
                </button>
              )}
            </>
          )}
        </footer>
      )}
    </dialog>,
    document.body,
  );
}
export default function OrderInvoice({ order, recipient, sale }) {
  const [open, view] = useState(false);
  const number = sale?.number || order?.invoiceNumber || order?.invoice?.number;
  if (!number || (!sale && !order.orderId)) return null;
  const key = sale ? sale.saleId : "order:" + order.orderId;
  const path = sale
    ? "/admin/pos/sales/" + encodeURIComponent(key) + "?pdf=1"
    : "/orders/invoice/" + encodeURIComponent(order.orderId);
  const chat =
    recipient &&
    invoiceChat({
      cancelled: (sale || order).status?.toLowerCase() === "cancelled",
      buyer: {
        phone: recipient,
        type: sale ? sale.buyerType : "Registered",
        customerId: sale ? sale.customerId : order.orderId,
      },
    });
  return (
    <>
      <button
        type="button"
        className="kc-view-bill"
        title={number}
        onClick={() => view(true)}
      >
        <FileText size={16} /> View invoice
      </button>
      {open && (
        <Preview
          number={number}
          path={path}
          chat={chat && { ...chat, key }}
          close={() => view(false)}
        />
      )}
    </>
  );
}
