import InvoiceActions, { Activity } from "./InvoiceActions";
import React, { useState, useEffect } from "react";
import { ArrowLeft, Download, Printer, Search, Share2 } from "lucide-react";
import { createPortal } from "react-dom";
import "./invoices.css";
const money = (n) =>
  (n / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" });
const date = (v) =>
  new Date(v).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " IST";
function Sheet({ data: d }) {
  const row = (label, amount) => (
    <div className="kc-sum" key={label}>
      <span>{label}</span>
      <b>{amount}</b>
    </div>
  );
  return (
    <article className="kc-receipt">
      <header>
        <img src="/kc/monogram.png" alt="KC" width="110" height="50" />
        <h2>{d.shop?.name||"Khan’s Couture"}</h2>
        <span>Sales invoice</span>
      </header>
      <div className="kc-meta">
        <div>
          <small>Invoice number</small>
          <b>{d.number}</b>
        </div>
        <div>
          <small>Issued</small>
          {date(d.date)}
        </div>
      </div>
      <div className="kc-buyer">
        <div>
          <small>Bill to</small>
          <b>{d.buyer.name}</b>
          {d.buyer.customerId && <div>{d.buyer.customerId}</div>}
          {d.buyer.phone && <div>{d.buyer.phone}</div>}
        </div>
        <span data-paid={!d.due}>
          {d.total === 0
            ? "Returned"
            : !d.due
              ? "Paid in full"
              : d.paid
                ? "Partially paid"
                : "Unpaid"}
        </span>
      </div>
      <div className="kc-pieces">
        <div className="kc-columns">
          <small>Item</small>
          <small>Qty</small>
          <small>Unit price</small>
          <small>Amount</small>
        </div>
        {d.lines.map((l) => (
          <section className="kc-columns" key={l.sku}>
            <div>
              <b>{l.name}</b>
              <div>{[l.sku, l.option].filter(Boolean).join(" · ")}</div>
              {!!l.discount && <div>Line discount {money(l.discount)}</div>}
            </div>
            <span>{l.qty}</span>
            <span>{money(l.unit)}</span>
            <b>{money(l.net)}</b>
          </section>
        ))}
      </div>
      <div className="kc-invoice-bottom">
        <div className="kc-tender">
          <small>Payments received</small>
          {Object.entries(d.payments).map(([method, amount]) =>
            row(method, money(amount)),
          )}
          {!!d.refunded && row("Refunds", "− " + money(d.refunded))}
          {row(d.refunded ? "Net paid" : "Paid", money(d.paid))}
        </div>
        <div>
          {row("Items", money(d.gross - d.discount + d.billDiscount))}
          {!!d.stitching && row("Stitching", money(d.stitching))}
          {!!d.extra && row("Other charges", money(d.extra))}
          {!!d.billDiscount &&
            row("Bill discount", "− " + money(d.billDiscount))}
          {!!d.rate && row("Tax (" + d.rate / 100 + "%)", money(d.tax))}
          {d.originalTotal != null &&
            row("Returns & exchanges", money(d.total - d.originalTotal))}
          <div className="kc-grand">{row("Total", money(d.total))}</div>
        </div>
      </div>
      <div className="kc-due">{row("Balance due", money(d.due))}</div>
      <Activity data={d} />
      {d.notes && <p>{d.notes}</p>}
      {d.shop&&<div style={{overflowWrap:"anywhere",whiteSpace:"pre-line",fontSize:13,textAlign:"center"}}><p>{d.shop.address}</p><p>{[d.shop.phone,d.shop.email].filter(Boolean).join(" · ")}</p><p>{d.shop.terms}</p></div>}
      <footer>Thank you for choosing {d.shop?.name||"Khan’s Couture"}.</footer>
    </article>
  );
}
export function Invoice({
  data: initial,
  request,
  back,
  label = "Sales & invoices",
  onUpdate,
}) {
  const [data, replace] = useState(initial),
    [notice, notify] = useState("");
  function updated(next, message) {
    replace(next);
    notify(message);
    report("");
    onUpdate?.(next);
    try { localStorage.setItem("kc-report-change",String(Date.now())); } catch {}
    if (next.originalTotal != null)
      try {
        localStorage.setItem("kc-stock-change", String(Date.now()));
      } catch {}
  }
  const [error, report] = useState("");
  const canShare =
    typeof navigator.canShare === "function" &&
    navigator.canShare({
      files: [new File(["pdf"], "invoice.pdf", { type: "application/pdf" })],
    });
  async function download(share = false) {
    report("");
    try {
      const response = await request("/pos/sales/" + data.id + "?pdf=1");
      const blob = await response.blob();
      if (share) {
        const file = new File([blob], data.number + ".pdf", {
          type: "application/pdf",
        });
        await navigator.share({
          files: [file],
          title: "Khan’s Couture · " + data.number,
        });
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = data.number + ".pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      if (e.name !== "AbortError")
        report(share ? "Download the PDF and attach it manually." : e.message);
    }
  }
  return (
    <div className="kc-invoices">
      <div className="kc-commands">
        <button onClick={back}>
          <ArrowLeft size={16} />
          {label}
        </button>
        <button onClick={() => window.print()}>
          <Printer size={16} />
          Print
        </button>
        <button onClick={() => download()}>
          <Download size={16} />
          PDF
        </button>
        {canShare && (
          <button onClick={() => download(true)}>
            <Share2 size={16} />
            Share PDF
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <InvoiceActions
        key={data.id + ":" + (data.activity?.length || 0)}
        data={data}
        request={request}
        change={updated}
      />
      <Sheet data={data} />
      {createPortal(
        <div className="kc-print">
          <Sheet data={data} />
        </div>,
        document.body,
      )}
    </div>
  );
}

export default function Invoices({ request, onStockChange, initial }) {
  const [outstanding, filter] = useState(false);
  const [q, search] = useState(initial?.search || ""),
    [offset, page] = useState(0),
    [data, set] = useState(null),
    [active, open] = useState(null),
    [error, report] = useState(""),
    [version, retry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    report("");
    set(null);
    const timer = setTimeout(async () => {
      try {
        const query = new URLSearchParams({ q, offset, outstanding });
        const result = await request("/pos/sales?" + query, {
          signal: c.signal,
        }).then((r) => r.json());
        if (!c.signal.aborted) set(result);
      } catch (e) {
        if (!c.signal.aborted) report(e.message);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [q, offset, version, outstanding]);
  useEffect(()=>{if(initial?.id)select(initial.id)},[]);
  async function select(id) {
    try {
      report("");
      open(await request("/pos/sales/" + id).then((r) => r.json()));
    } catch (e) {
      report(e.message);
    }
  }
  if (active)
    return (
      <Invoice
        data={active}
        request={request}
        back={() => {
          open(null);
          retry((v) => v + 1);
        }}
        onUpdate={(next) => {
          open(next);
          if (next.activity?.at(-1)?.type !== "payment") onStockChange?.();
        }}
      />
    );
  return (
    <div className="kc-invoices">
      <div className="kc-commands">
        <Search size={18} />
        <input
          type="search"
          aria-label="Search sales"
          placeholder="Invoice, customer ID, name or mobile"
          value={q}
          onChange={(e) => {
            page(0);
            search(e.target.value);
          }}
        />
        <button
          aria-pressed={outstanding}
          onClick={() => {
            filter(!outstanding);
            page(0);
          }}
        >
          Outstanding only
        </button>
        <button onClick={() => retry(version + 1)}>Refresh</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>Loading invoices…</p>}
      {data?.sales.length === 0 && <p>No matching showroom sales.</p>}
      {data?.sales.map((s) => (
        <button
          className="kc-sale-item"
          key={s.id}
          onClick={() => select(s.id)}
        >
          <span>
            <b>{s.number}</b>
            <small>{date(s.date)}</small>
          </span>
          <span>
            {s.name} {s.customerId && <small>{s.customerId}</small>}
            <small>{s.status.replaceAll("_", " ")}</small>
          </span>
          <span>
            {money(s.total)}
            <small>
              {s.due
                ? "Due " + money(s.due)
                : s.total === 0
                  ? "Returned"
                  : "Paid"}
            </small>
          </span>
        </button>
      ))}
      <div className="kc-commands">
        <button disabled={!offset} onClick={() => page(offset - 20)}>
          Previous
        </button>
        <span>Page {1 + offset / 20}</span>
        <button disabled={!data?.more} onClick={() => page(offset + 20)}>
          Next
        </button>
      </div>
    </div>
  );
}
