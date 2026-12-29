import { SiteImage } from "../media/Media";
import SalesRegister from "./SalesRegister";
import {invoiceChat} from "./whatsappInvoice.mjs";
import InvoiceActions, { Activity } from "./InvoiceActions";
import React, { useState, useEffect } from "react";
import { ArrowLeft, Download, Printer, Share2, MessageCircle } from "lucide-react";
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
        <SiteImage slot="mark" src="/kc/monogram.png" alt="KC" width="110" height="50" />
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
          {d.cancelled ? "Cancelled" : d.total === 0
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
    replace({...next,buyer:{...data.buyer,...next.buyer}});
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
  const chat=invoiceChat(data,money,date);
  const [preparing,prepare]=useState(false);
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
        {chat && <button onClick={()=>prepare(!preparing)} aria-expanded={preparing}><MessageCircle size={16}/> WhatsApp invoice</button>}
        {canShare && (
          <button onClick={() => download(true)}>
            <Share2 size={16} />
            Share PDF
          </button>
        )}
      </div>
      {chat && preparing && <aside className="kc-send-invoice">
        <strong>{data.buyer.name} · +{chat.phone}</strong>
        <p>{chat.needsPdf?"Download the full invoice and attach it in WhatsApp.":"An itemized invoice will open in WhatsApp. Tap Send to confirm."} {canShare?"You can also choose WhatsApp from Share PDF.":"For a PDF, download and attach it manually."}</p>
        <button type="button" onClick={()=>download()}>Download PDF</button>
        <a href={chat.url} target="_blank" rel="noopener noreferrer">Open WhatsApp</a>
      </aside>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!data.cancelled && <InvoiceActions
        key={data.id + ":" + (data.activity?.length || 0)}
        data={data}
        request={request}
        change={updated}
      />}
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

export default function Invoices({request,onStockChange,initial,go}){
 const [active,open]=useState(null),[error,report]=useState("");
 const latest=React.useRef(0);
 async function select(id){
   const task=++latest.current;
   report("");
   try{
     const data=await request("/pos/sales/"+encodeURIComponent(id),{cache:"no-store"}).then(r=>r.json());
     if(task===latest.current) open(data);
   }catch(e){if(task===latest.current)report(e.message)}
 }
 useEffect(()=>{if(initial?.id)select(initial.id)},[]);
 return <>
 <SalesRegister {...{request,select,go,initial,error}} active={!!active} clearError={()=>report("")}/>
 {active && <Invoice data={active} request={request} back={()=>open(null)} onUpdate={next=>{
   if(next.activity?.at(-1)?.type!=="payment")onStockChange?.();
 }}/>}
 </>;
}
