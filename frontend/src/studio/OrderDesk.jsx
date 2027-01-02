import {matchesSupply,enquiryState,orderKind} from "./metrics.mjs";
import {garmentTitle} from "../atelier/MoreGarments";
import OrderInvoice from "../components/OrderInvoice";
import React, { useState, useEffect, useRef } from "react";
import { RefreshCw, ArrowUpRight, X, Plus } from "lucide-react";
import { Editor } from "./Studio";
import "./orders.css";
const format = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});
const money = (n) => (n == null ? "—" : format.format(n / 100));
const date = (d) =>
  new Date(d).toLocaleDateString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const labels = {
  Pending: "Pending request",
  Consulting: "Consultation",
  Ordered: "Confirmed",
  advance_received: "Advance paid",
};
const title = (v) =>
  labels[v] || v.replaceAll("_", " ").replace(/^./, (s) => s.toUpperCase());
const actions = {
  Pending: ["Consulting", "Payment received", "Cancelled"],
  Ordered: ["Ordered", "Processing", "Shipped", "Delivered", "Cancelled"],
  Processing: ["Processing", "Shipped", "Delivered", "Cancelled"],
  Shipped: ["Shipped", "Out for Delivery", "Delivered"],
  "Out for Delivery": ["Out for Delivery", "Delivered"],
};
function webRow(o) {
  return {
    key: o._id,
    ref: o.orderId || o.enquiryId || o._id,
    source: title(o.source || "Website"),
    name: o.customer?.name || o.user?.username,
    phone: o.customer?.phone || o.user?.phone,
    code: o.customer?.customerId || o.user?.customerId,
    item: o.items.map((i) => i.title + (i.stitching?" · Stitching requested":"")).join(", "),
    status: o.paymentRecorded
      ? "Payment received"
      : o.status === "Pending" && o.consulting
        ? "Consulting"
        : o.status,
    total: Math.round(o.totalINR * 100),
    paid: o.paidPaise,
    created: o.confirmedAt || o.createdAt,
    web: o,
  };
}
function tailorRow(j) {
  return {
    key: j.id,
    ref: j.work.orderId || j.reference,
    source: title(j.source),
    name: j.contact,
    phone: j.phone,
    code: j.customerCode,
    item: garmentTitle(j.details),
    status: j.work.stage,
    total: j.work.quote,
    paid: j.work.payments.reduce((a, p) => a + p.amount, 0),
    created: j.work.invoice?.date || j.createdAt,
    job: j,
  };
}
const cancelled = (r) => r.status.toLowerCase() === "cancelled";
const delivered = (r) => r.status.toLowerCase() === "delivered";
const balance = (r) =>
  cancelled(r) || ["Pending", "Consulting"].includes(r.status) || r.paid == null
    ? null
    : r.total - r.paid;
function Manage({ r, postgres, busy, error, close, save }) {
  const ref = useRef(null),
    o = r.web,
    choices = o.paymentRecorded ? ["Ordered"] : actions[o.status],
    a = o.shippingAddress;
  const [status, set] = useState(
    o.paymentRecorded ? "Ordered" : o.status === "Pending" ? "" : o.status,
  );
  const [plan, changePlan] = useState(() =>
    o.items.map((i, k) => o.consultationPlan?.[k] ?? (i.available ? "stock" : "later")),
  );
  const selected = o.items.reduce(
    (t, i, k) =>
      t + (plan[k] === "later" ? 0 : Math.round(Math.round(i.price * 100) * Math.round(i.quantity*100)/100)),
    0,
  );
  const phone = String(r.phone || "")
    .replace(/\D/g, "")
    .replace(/^00/, "");
  const message =
    "Hello " +
    r.name +
    ", thank you for your enquiry " +
    r.ref +
    " with Khan’s Couture. Could you confirm your preferred size, delivery city and the date you need your pieces by? If you’d like to proceed, we’ll confirm the details and share payment instructions.";
  const taking = status === "Payment received";
  const planning = taking || o.consulting || status === "Consulting";
  const changed =
    planning && o.items.some((i, k) => !i.available && plan[k] === "stock");
  const requestPayment =
    "Hello " +
    r.name +
    ", may we proceed with " +
    r.ref +
    "?\n" +
    o.items.map((item,k) => plan[k] === "later" ? "" :
      [item.title, item.colour, item.size, "× " + item.quantity + (item.sellingUnit==="metre"?" m":""), item.stitching && "Stitching requested (quoted separately)", plan[k] === "make" ? "Made to order" : ""]
        .filter(Boolean).join(" · ")).filter(Boolean).join("\n") +
    "\nSelected total " +
    money(selected) +
    ". Please confirm your delivery details before making the agreed payment. Once paid, please share your transaction reference. Thank you, Khan’s Couture.";
  const chat =
    "https://wa.me/" + (phone.length === 10 ? "91" : "") + phone + "?text=";
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  function submit(e) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    save(
      "/orders/" + o._id,
      {
        ...body,
        status,
        revision: o.revision || 0,
        received: body.received === "on",
        ...(taking || status === "Consulting" ? { plan } : {}),
      },
      "PUT",
    );
  }
  return (
    <dialog
      ref={ref}
      className="kc-order-sheet" aria-label="Manage website order"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <header>
          <h3>{r.ref}</h3>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={close}
          >
            <X size={16} />
          </button>
        </header>
        <div className="st-body">
          <div className="kc-buyer"><div>
          <h4>
            {r.name} · {r.code}
          </h4>
          <p>
            {r.phone} · {o.customer?.email}
          </p>
          </div><OrderInvoice order={o} recipient={r.phone} /></div>
          <p>
            {o.deliveryText ||
              (a &&
                [
                  a.addressLine1,
                  a.addressLine2,
                  a.city,
                  a.state,
                  a.postalCode,
                  a.country,
                ]
                  .filter(Boolean)
                  .join(", ")) ||
              "Delivery details to be agreed"}
          </p>
          {o.customerNote && <p>{o.customerNote}</p>}
          {o.items.map((i, k) => (
            <article className="od-piece" key={k}>
              <div>
                {i.title} × {i.quantity}{i.sellingUnit==="metre"?" m":""}{i.stitching && <strong> · Stitching requested</strong>}
                <small>
                  {[i.sku && i.sku!==i.productId ? i.sku : "", i.size, i.colour]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
                {i.fulfilment && (
                  <small>
                    {i.fulfilment === "make" ? "Made to order" : "From stock"}
                  </small>
                )}
                {o.status === "Pending" && !o.paymentRecorded && (
                  <>
                    <small className={i.available ? "" : "st-late"}>
                      {i.available ? "In stock" : "Insufficient stock"}
                    </small>
                    {planning && (
                      <select
                        aria-label={"Fulfil " + i.title}
                        value={plan[k]}
                        onChange={(e) =>
                          changePlan(
                            plan.map((x, j) => (j === k ? e.target.value : x)),
                          )
                        }
                      >
                        {(i.available || plan[k] === "stock") && (
                          <option disabled={!i.available} value="stock">
                            {i.available ? "Use stock" : "Stock changed"}
                          </option>
                        )}
                        <option value="make">Make on demand</option>
                        <option value="later">Keep for later</option>
                      </select>
                    )}
                  </>
                )}
              </div>
              <b>{money(Math.round(Math.round(i.price * 100) * Math.round(i.quantity*100)/100))}</b>
            </article>
          ))}
          <div className="kc-accounting">{[["Total",r.total],["Received",r.paid],["Balance",balance(r)]].map(([key,n])=><div key={key}><small>{key}</small><b>{money(n)}</b></div>)}</div>
          {r.later && <small>Kept for later · {r.later}</small>}
          {r.paid == null && (
            <p>Payment history unavailable for this older order.</p>
          )}
          {o.payments?.map((p, i) => (
            <small key={i}>
              {date(p.at)} · {p.method} · {money(p.amount)}
            </small>
          ))}
          {o.cancelledReason && <p>Cancelled · {o.cancelledReason}</p>}
          {choices && (
            <>
              {o.neededBy && <p>Needed by {o.neededBy}</p>}
              {o.paymentRecorded ? (
                <p>
                  Payment recorded. Issue the invoice without entering payment
                  again.
                  {!!o.deferred?.length &&
                    " A linked enquiry will keep " +
                      o.deferred.map((i) => i.title).join(", ") +
                      " for later."}
                </p>
              ) : (
                o.status === "Pending" && (
                  <>
                    {o.consulting && <p>In consultation</p>}
                    {/^\d{10,15}$/.test(phone) && (
                      <a
                        className="kc-chat"
                        href={chat + encodeURIComponent(message)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Consult via WhatsApp
                      </a>
                    )}
                    <label>
                      Needed by
                      <input
                        type="date"
                        name="neededBy"
                        defaultValue={o.neededBy}
                      />
                    </label>
                    {changed && (
                      <p role="alert">
                        Stock changed. Choose how to fulfil the affected pieces.
                      </p>
                    )}
                    {planning &&
                      !changed &&
                      selected > 0 &&
                      /^\d{10,15}$/.test(phone) && (
                        <a
                          className="kc-chat"
                          target="_blank"
                          rel="noreferrer"
                          href={chat + encodeURIComponent(requestPayment)}
                        >
                          Request payment via WhatsApp
                        </a>
                      )}
                    <label>
                      Delivery or pickup details
                      <textarea
                        name="deliveryText"
                        defaultValue={o.deliveryText}
                        maxLength={1500}
                        rows={2}
                      />
                    </label>
                    {planning && (
                      <p>
                        Selected total <b>{money(selected)}</b>. Confirm any
                        made-to-order pieces with the customer first.{" "}
                        {postgres &&
                          "Stock is deducted when payment is recorded."}
                      </p>
                    )}
                  </>
                )
              )}
              {!o.paymentRecorded && (
                <label>
                  {o.status === "Pending" ? "Enquiry status" : "Order status"}
                  <select
                    required
                    value={status}
                    onChange={(e) => set(e.target.value)}
                  >
                    {!status && <option value="">Choose an action</option>}
                    {choices
                      .filter((x) => x !== "Cancelled" || !r.paid)
                      .map((x) => (
                        <option key={x} value={x}>
                          {x === "Consulting" && o.consulting
                            ? "Update consultation"
                            : title(x)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {status === "Cancelled" ? (
                <label>
                  Reason
                  <textarea name="reason" required maxLength={300} />
                </label>
              ) : (
                (taking || o.status !== "Pending") &&
                r.paid != null &&
                r.total > r.paid && (
                  <>
                    <div className="st-pair">
                      <label>
                        New payment (₹)
                        <input
                          name="payment"
                          type="number"
                          required={o.status === "Pending"}
                          min={o.status === "Pending" ? "0.01" : "0"}
                          max={((taking ? selected : r.total) - r.paid) / 100}
                          step=".01"
                        />
                      </label>
                      <label>
                        Method
                        <select name="method">
                          {["UPI", "Cash", "Card", "Bank transfer"].map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="st-check">
                      <input
                        type="checkbox"
                        name="received"
                        required={o.status === "Pending"}
                      />
                      I have received the payment entered above.
                    </label>
                  </>
                )
              )}
            </>
          )}
        </div>
        <footer>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} type="button" onClick={close}>
            Close
          </button>
          {choices && (
            <button
              disabled={busy || (taking && changed) || (taking && !selected)}
              className="st-main"
            >
              {o.status !== "Pending"
                ? "Save order"
                : status === "Ordered"
                  ? "Generate invoice & order"
                  : taking
                    ? "Record payment"
                    : "Save enquiry"}
            </button>
          )}
        </footer>
      </form>
    </dialog>
  );
}
export default function OrderDesk({
  enquiries = false,
  request,
  initial,
  postgres,
  onSaved,
  onOrders,
  go,
}) {
  const [rows, setRows] = useState([]),
    [jobs, setJobs] = useState([]),
    [people, setPeople] = useState([]),
    [selected, select] = useState(null),
    [notice, tell] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [query, search] = useState(initial?.number || ""),
    [filter, choose] = useState(enquiries ? (initial?.number || initial?.id ? "All" : "Pending") : "All"),
    [channel,setChannel]=useState(""),
    [supply, setSupply] = useState(""),
    [payment,setPayment]=useState(""),
    [stage, setStage] = useState(""),
    [page, move] = useState(0);
  const serial = useRef(0);
  const pending=useRef(initial);
  async function load(refresh = false) {
    const n = ++serial.current;
    wait(true);
    fail("");
    const get = (path) =>
      request(path, { cache: "no-store" }).then((r) => r.json());
    try {
      const [web, all, customers] = await Promise.all([
        get("/orders"),
        postgres ? get("/atelier/enquiries") : [],
        postgres ? get("/atelier/customers") : [],
      ]);
      if (n !== serial.current) return;
      onOrders?.(web);
      if (refresh === true && enquiries)
        select((prev) => {
          const live = web.find((x) => x._id === prev?.key);
          if (!live || !prev?.web || live.revision !== prev.web.revision)
            return prev;
          return webRow(live);
        });
      const linked = new Map(web.filter(o=>o.parentEnquiry).map(o=>[o.parentEnquiry,o.enquiryId]));
      setJobs(all);
      setPeople(customers);
      const nextRows = [
          ...web
            .filter((o) =>
              enquiries
                ? !!o.enquiryId || o.status === "Pending" || !o.orderId
                : !!o.orderId && !!o.invoiceNumber && o.status !== "Pending",
            )
            .map(o=>({...webRow(o),later:linked.get(o.enquiryId)})),
          ...all
            .filter(
              (j) =>
                enquiries || (j.work.orderId && j.work.invoice && j.work.accepted),
            )
            .map(tailorRow),
        ].sort((a, b) => new Date(b.created) - new Date(a.created));
      setRows(nextRows);
      if(pending.current){
        const target=pending.current;pending.current=null;
        if(target.create && !enquiries && postgres)select({create:true});
        else if(target.id || target.reference){
          const row=nextRows.find(r=>r.key===target.id || r.job?.reference===target.reference);
          if(row)select(row);
        }
      }
      if (refresh !== true) move(0);
    } catch (e) {
      if (n === serial.current) fail(e.message);
    } finally {
      if (n === serial.current) wait(false);
    }
  }
  useEffect(() => {
    load();
    return () => {
      serial.current++;
    };
  }, [postgres]);
  useEffect(() => {
    const sync = () => {
      if (!busy) load(true);
    };
    window.addEventListener("kc-desk-update", sync);
    return () => window.removeEventListener("kc-desk-update", sync);
  }, [busy, selected]);
  async function inspect(row) {
    tell("");
    if (!row.web || !enquiries) return select(row);
    wait(true);
    try {
      const current = await request("/orders", { cache: "no-store" }).then(
        (r) => r.json(),
      );
      const item = current.find((x) => x._id === row.key);
      if (!item || item.revision !== row.web.revision) {
        await load(true);
        fail("The enquiry changed. Please review the updated record.");
        return;
      }
      select(webRow(item));
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  function close() {
    fail("");
    select(null);
  }
  async function save(path, body, method = "POST") {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const result = await request(
        (method === "PATCH" || path === "/showroom-orders" ? "/atelier" : "") + path,
        {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const saved = await result.json();
      close();
      tell(
        saved.invoiceNumber
          ? `Saved · ${saved.orderId} · ${saved.invoiceNumber}`
          : saved.paymentRecorded
            ? "Payment recorded. Reopen the enquiry to issue the invoice."
            : enquiries ? "Enquiry saved." : "Order saved.",
      );
      try {
        localStorage.setItem("kc-report-change", String(Date.now()));
      } catch {}
      await load();
      window.dispatchEvent(new Event("kc-refresh-feed"));
      onSaved?.();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  const filters = enquiries
    ? {All:()=>true,Pending:r=>enquiryState(r)==="Pending",Processed:r=>enquiryState(r)==="Processed",Cancelled:r=>enquiryState(r)==="Cancelled"}
    : {All:()=>true,Available:r=>orderKind(r)==="Available","Made on demand":r=>["Made on demand","Mixed"].includes(orderKind(r)),Bridal:r=>orderKind(r)==="Bridal",Custom:r=>orderKind(r)==="Custom"};
  const q = query.trim().toLowerCase();
  const list = rows.filter(
    (r) =>
      filters[filter](r) && (!channel || r.source.toLowerCase()===channel) && (!supply || matchesSupply(r,supply)) &&
      (!stage || stage === r.status) && (!payment || (payment==="due" ? balance(r)>0 : payment==="paid" ? balance(r)===0 : balance(r)==null)) &&
      [
        r.ref,
        r.web?.invoiceNumber,
        r.job?.work.invoice?.number,
        r.web?.enquiryId,
        r.job?.reference,
        r.name,
        r.phone,
        r.code,
        r.item,
        r.web?.customer?.email,
        r.web?.items.map((i) => i.sku).join(" "),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );
  const active = list.filter((r) => !cancelled(r) && enquiryState(r)==="Processed");
  const sum = (fn) => active.reduce((s, r) => s + (fn(r) || 0), 0);
  const heads = [
    enquiries ? "Enquiry" : "Order",
    "Customer",
    "Source",
    "Stage",
    "Total",
    "Paid",
    "Balance",
    "Action",
  ];
  const modal = { busy, error, save, close };
  return (
    <section className="kc-studio od-desk">
      <header>
        <div>
          <small>KHAN’S COUTURE · FULFILMENT</small>
          <h3>{enquiries ? "Enquiries" : "All orders"}</h3>
        </div>
        <div className="od-header-actions">
          <button disabled={busy} onClick={load}><RefreshCw size={15} /> Refresh</button>
          {!enquiries && postgres && <button className="st-main" disabled={busy} onClick={()=>{fail("");select({create:true});}}><Plus size={16}/> New showroom order</button>}
        </div>
      </header>
      {!enquiries && (
        <>
          <div className="od-summary">
            {[
              ["Confirmed orders", active.length],
              ["Order value", money(sum((r) => r.total))],
              ["Received", money(sum((r) => r.paid))],
              ["Outstanding", money(sum(balance))],
            ].map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <b>{v}</b>
              </div>
            ))}
          </div>
          <small>
            Totals include booked orders matching the filters (excluding cancelled orders). Completed POS counter sales belong in Sales and Invoices. Unknown payments are excluded from known amounts.
          </small>
        </>
      )}
      <div className="kc-register-filter-head"><strong>Filter records</strong><button className="kc-filter-reset" disabled={!channel&&!supply&&!payment&&!stage&&!query&&filter==="All"} onClick={()=>{setChannel("");setSupply("");setPayment("");setStage("");search("");choose("All");move(0)}}>Reset filters</button></div>
      <div className="kd-filters kc-admin-filterbar">
        <label className="kc-filter-field">Channel<select aria-label="Channel" value={channel} onChange={e=>{setChannel(e.target.value);move(0)}}>
          <option value="">All channels</option><option value="showroom">Showroom</option><option value="website">Website</option>
        </select></label>
        <label className="kc-filter-field">Records<select
          aria-label="Filter records"
          value={filter}
          onChange={(e) => {
            choose(e.target.value);
            move(0);
          }}
        >
          {Object.entries(filters).map(([k, fn]) => (
            <option key={k} value={k}>
              {k} · {rows.filter(fn).length}
            </option>
          ))}
        </select></label>
        {enquiries ? <label className="kc-filter-field">Fulfilment<select aria-label="Fulfilment" value={supply} onChange={e=>{setSupply(e.target.value);move(0)}}>
          <option value="">All fulfilment</option>
          <option value="stock">Available stock</option>
          <option value="make">On demand</option>
          <option value="later">Keep for later</option>
        </select></label> : <label className="kc-filter-field">Payment status<select aria-label="Payment status" value={payment} onChange={e=>{setPayment(e.target.value);move(0)}}><option value="">All payment statuses</option><option value="due">Outstanding</option><option value="paid">Paid</option><option value="unknown">No known balance</option></select></label>}
        <label className="kc-filter-field">Stage<select
          aria-label="Filter by stage"
          value={stage}
          onChange={(e) => {
            setStage(e.target.value);
            move(0);
          }}
        >
          <option value="">All stages</option>
          {[...new Set(rows.map((r) => r.status))].map((s) => (
            <option key={s} value={s}>
              {title(s)}
            </option>
          ))}
        </select></label>
      </div>
      <div className="st-search">
        <input
          type="search"
          aria-label={enquiries ? "Search enquiries" : "Search orders"}
          placeholder="Order, customer, phone, garment or SKU"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            move(0);
          }}
        />
      </div>
      {notice && <p role="status">{notice}</p>}
      {!selected && error && <p role="alert">{error}</p>}
      <div className="st-scroll">
        <table>
          <thead>
            <tr>
              {heads.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.slice(page, page + 20).map((r) => (
              <tr key={r.key}>
                <td data-label={heads[0]}>
                  <strong>{enquiries ? r.web?.enquiryId || r.job?.reference || r.ref : r.ref}</strong>
                  <small>
                    {r.web?.invoiceNumber || r.job?.work.invoice?.number}
                  </small>
                  {r.web?.parentEnquiry && (
                    <small>From {r.web.parentEnquiry}</small>
                  )}
                  <small>{date(r.created)}</small>
                  <small title={r.item}>{r.item}</small>
                </td>
                <td data-label={heads[1]}>
                  {r.name}
                  <small>{r.code}</small>
                  <small>{r.phone}</small>
                </td>
                <td data-label={heads[2]}>
                  {r.source}
                  <small>
                    {enquiries && enquiryState(r)==="Pending" ? (r.job?orderKind(r):r.web.paymentRecorded?"Awaiting invoice":r.web.unavailable?"Stock to review":"Available stock") : orderKind(r)}
                  </small>
                </td>
                <td data-label={heads[3]}>
                  <span className="od-badge" data-done={delivered(r)}>
                    {enquiries ? enquiryState(r) : title(r.status)}
                  </span>
                  {enquiries && enquiryState(r)==="Pending" && <small>{title(r.status)}</small>}
                  {r.job?.work.promised && (
                    <small>Due {r.job.work.promised}</small>
                  )}
                </td>
                <td data-label={heads[4]}>{money(r.total)}</td>
                <td data-label={heads[5]}>{money(r.paid)}</td>
                <td
                  data-label={heads[6]}
                  className={balance(r) > 0 ? "st-late" : ""}
                >
                  {money(balance(r))}
                </td>
                <td data-label={heads[7]}>
                  <button
                    disabled={busy}
                    onClick={() => {
                      fail("");
                      if(enquiries && enquiryState(r)==="Processed" && go)go("orders",{number:r.ref});
                      else inspect(r);
                    }}
                  >
                    {enquiries && enquiryState(r)==="Processed" ? "View order" : "Manage"} <ArrowUpRight size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length && (
        <p role="status">
          {busy
            ? "Loading…"
            : enquiries
              ? "No matching enquiries."
              : "No matching orders."}
        </p>
      )}
      {list.length > 20 && (
        <footer>
          <button disabled={!page} onClick={() => move(page - 20)}>
            Previous
          </button>
          {page + 1}–{Math.min(list.length, page + 20)} of {list.length}
          <button
            disabled={page + 20 >= list.length}
            onClick={() => move(page + 20)}
          >
            Next
          </button>
        </footer>
      )}
      {selected &&
        (selected.job || selected.create ? (
          <Editor
            {...modal}
            item={selected.create?{}:{job:selected.job}}
            jobs={jobs}
            people={people}
          />
        ) : (
          <Manage
            key={selected.key + ":" + selected.web.revision}
            {...modal}
            postgres={postgres}
            r={selected}
          />
        ))}
    </section>
  );
}
