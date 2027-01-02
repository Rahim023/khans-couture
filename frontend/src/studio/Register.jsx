import React, { useEffect, useState } from "react";
import OrderInvoice from "../components/OrderInvoice";
import Invoices from "../pos/Invoices";
import {invoiceTotals,invoiceStatus,invoiceType,invoiceTypeOptions,matchesInvoice} from "./invoiceMetrics.mjs";
const money = (n) =>
  n == null
    ? "—"
    : (n / 100).toLocaleString("en-IN", { currency: "INR", style: "currency" });
const day = (d) =>
  d ? new Date(d).toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" }) : "—";
const status=invoiceStatus;
export default function Register({ sales = false, ...props }) {
  const [mode, view] = useState(
    sales && props.initial?.id ? "pos" : "all",
  );
  const [rows, set] = useState([]),
    [loading,setLoading]=useState(true),
    [error, fail] = useState(""),
    [filters, filter] = useState({search:props.initial?.number || props.initial?.search || "", channel:props.initial?.channel || ""}),
    [page, move] = useState(0);
  useEffect(() => {
    if (mode.startsWith("pos")) return;
    let n = 0;
    async function load() {
      const ticket = ++n;
      try {
        const data = await props
          .request("/pos/invoices", { cache: "no-store" })
          .then((r) => r.json());
        if (ticket === n) {
          set(data);
          fail("");
        }
      } catch (e) {
        if (ticket === n) fail(e.message);
      } finally { if(ticket===n)setLoading(false); }
    }
    load();
    window.addEventListener("kc-desk-update", load);
    return () => {
      n++;
      window.removeEventListener("kc-desk-update", load);
    };
  }, [mode]);
  function field(key) {
    return {
      value: filters[key] || "",
      onChange: (e) => {
        const value=e.target.value;
        filter({ ...filters, [key]: value, ...(key==="channel" && !invoiceTypeOptions(value).includes(filters.kind) ? {kind:""} : {}) });
        move(0);
      },
    };
  }
  const list = rows.filter(r=>matchesInvoice(r,filters,sales));
  const headings = [
    "Invoice",
    "Customer",
    "Sale type",
    "Billed",
    "Received",
    "Outstanding",
    "Actions",
  ];
  const totals=invoiceTotals(list);
  return (
    <>
      {sales && (
        <div className="kc-switch">
          <button aria-pressed={mode === "all"} onClick={() => view("all")}>
            All showroom sales
          </button>
          <button
            aria-pressed={mode.startsWith("pos")}
            onClick={() => view("pos")}
          >
            POS register & returns
          </button>
        </div>
      )}
      {mode.startsWith("pos") ? (
        <Invoices
          {...props}
          initial={
            mode.startsWith("pos:") ? { id: mode.slice(4) } : props.initial
          }
        />
      ) : (
        <section className="kc-studio kc-ledger">
          <header><div><h3>{sales?"Showroom sales":"Invoice register"}</h3><small>Issued invoices · Current payment balances</small></div></header>
          <div className="kc-register-filter-head"><strong>Filter records</strong><button className="kc-filter-reset" disabled={!Object.values(filters).some(Boolean)} onClick={()=>{filter({});move(0)}}>Reset filters</button></div>
          <div className="kd-filters kc-admin-filterbar">
            {!sales && (
              <label className="kc-filter-field">Channel<select aria-label="Sale channel" {...field("channel")}>
                <option value="">All sales channels</option>
                <option value="showroom">POS sales · Showroom</option>
                <option value="website">Website orders</option>
              </select></label>
            )}
            <label className="kc-filter-field">Category<select aria-label="Invoice category" {...field("kind")}>
              <option value="">All categories</option>
              {invoiceTypeOptions(sales ? "showroom" : filters.channel).map(k=>(
                <option key={k} value={k}>{k==="Mixed"?"Mixed · Stock + on demand":k}</option>
              ))}
            </select></label>
            <label className="kc-filter-field">Payment status<select aria-label="Payment status" {...field("status")}>
              <option value="">All statuses</option>
              {["paid", "outstanding", "cancelled", "returned", "unknown"].map(
                (k) => (
                  <option key={k} value={k}>
                    {k[0].toUpperCase() + k.slice(1)}
                  </option>
                ),
              )}
            </select></label>
            <label className="kc-filter-field">
              From
              <input type="date" {...field("from")} />
            </label>
            <label className="kc-filter-field">
              To
              <input type="date" {...field("to")} />
            </label>
          </div>
          <input
            type="search"
            placeholder="Invoice, order or customer"
            aria-label="Search invoice records"
            {...field("search")}
          />
          {filters.from && filters.to && filters.from > filters.to ? (
            <p role="alert">Check the date range.</p>
          ) : (
            <p role="status">
              {loading ? "Loading invoices…" : error ? "Could not refresh invoice records. "+error :
                list.length +
                  (list.length === 1
                    ? " matching record"
                    : " matching records")}
            </p>
          )}
          <div className="od-summary" aria-label="Financial summary for matching invoices">
            {[["Invoiced",loading?"—":money(totals.billed)],["Received",loading?"—":money(totals.received)],["Outstanding",loading?"—":money(totals.outstanding)],["Unpaid invoices",loading?"—":totals.debtors]].map(([label,value])=><div key={label}><small>{label}</small><b>{value}</b></div>)}
          </div>
          {totals.unknown>0 && <p role="alert">{totals.unknown} invoice(s) have incomplete figures; totals include known amounts only.</p>}
          <small>Cancelled invoices are excluded. Returns and refunds use adjusted invoice amounts. Filters apply to all totals.</small>
          <div className="st-scroll">
            <table>
              <thead>
                <tr>
                  {headings.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.slice(page, page + 20).map((r) => (
                  <tr key={r.saleId || r.orderId || r.number}>
                    <td data-label="Invoice">
                      <strong>{r.number}</strong>
                      <small>{r.orderId}</small>
                      <small>{day(r.date)}</small>
                    </td>
                    <td data-label="Customer">
                      {r.name || "Walk-in"}
                      <small>{r.phone}</small>
                    </td>
                    <td data-label="Sale type">
                      {r.source==="website"?"Website order":"POS sale"}
                      <small>{invoiceType(r)}</small>
                      <small><span className="od-badge" data-done={status(r)==="paid"}>{status(r)==="outstanding"?"Outstanding":status(r)}</span></small>
                    </td>
                    <td data-label="Billed">{money(r.total)}</td>
                    <td data-label="Received">{money(r.paid)}</td>
                    <td data-label="Outstanding" className={r.due>0?"st-late":""}><strong>{money(r.due)}</strong></td>
                    <td data-label="Actions">
                      {r.saleId ? (
                        <>
                          <OrderInvoice sale={r} recipient={r.phone} />
                          <button
                            onClick={() => {
                              if (sales) view("pos:" + r.saleId);
                              else props.go("sales", { id: r.saleId });
                            }}
                          >
                            Manage sale
                          </button>
                        </>
                      ) : (
                        <>
                        <OrderInvoice
                          order={{
                            orderId: r.orderId,
                            invoiceNumber: r.number,
                            status: r.status,
                          }}
                          recipient={r.phone}
                        />
                        <button onClick={()=>props.go("orders",{number:r.orderId})}>Manage order</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!list.length && !error && !loading && (
            <div className="desk-empty">
              No matching {sales ? "sales" : "invoices"}. Try another filter or
              date range.
            </div>
          )}
          {(page > 0 || list.length > 20) && (
            <footer>
              <button disabled={!page} onClick={() => move(page - 20)}>
                Previous
              </button>
              <button
                disabled={page + 20 >= list.length}
                onClick={() => move(page + 20)}
              >
                Next
              </button>
            </footer>
          )}
        </section>
      )}
    </>
  );
}
