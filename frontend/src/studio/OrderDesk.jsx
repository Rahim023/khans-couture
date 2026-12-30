import OrderInvoice from "../components/OrderInvoice";
import React, { useState, useEffect, useRef } from "react";
import { RefreshCw, ArrowUpRight, X } from "lucide-react";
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
  Ordered: "Confirmed",
  advance_received: "Advance paid",
};
const title = (v) =>
  labels[v] || v.replaceAll("_", " ").replace(/^./, (s) => s.toUpperCase());
const actions = {
  Pending: ["Consulting", "Ordered", "Cancelled"],
  Ordered: ["Ordered", "Processing", "Shipped", "Delivered", "Cancelled"],
  Processing: ["Processing", "Shipped", "Delivered", "Cancelled"],
  Shipped: ["Shipped", "Out for Delivery", "Delivered"],
  "Out for Delivery": ["Out for Delivery", "Delivered"],
};
function webRow(o) {
  return {
    key: o._id,
    ref: o.orderId || o.enquiryId || o._id,
    source: o.source || "Website",
    name: o.customer?.name || o.user?.username,
    phone: o.customer?.phone || o.user?.phone,
    code: o.customer?.customerId || o.user?.customerId,
    item: o.items.map((i) => i.title).join(", "),
    status: o.status === "Pending" && o.consulting ? "Consulting" : o.status,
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
    item: j.details.Garment,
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
  cancelled(r) || ["Pending","Consulting"].includes(r.status) || r.paid == null
    ? null
    : r.total - r.paid;
function Manage({ r, postgres, busy, error, close, save }) {
  const ref = useRef(null),
    o = r.web,
    choices = actions[o.status],
    a = o.shippingAddress;
  const [status, set] = useState(o.status === "Pending" ? "" : o.status);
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
        manufacture: body.manufacture === "on",
      },
      "PUT",
    );
  }
  return (
    <dialog
      ref={ref}
      aria-label="Manage website order"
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
          <OrderInvoice order={o}/>
          <h4>
            {r.name} · {r.code}
          </h4>
          <p>
            {r.phone} · {o.customer?.email}
          </p>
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
                {i.title} × {i.quantity}
                <small>
                  {[i.sku || i.productId, i.size, i.colour]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
              <b>{money(Math.round(i.price * 100) * i.quantity)}</b>
            </article>
          ))}
          <p>
            Total {money(r.total)} · Received {money(r.paid)} · Balance{" "}
            {money(balance(r))}
          </p>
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
              {o.status === "Pending" && (
                <>
                  <p>Confirm receipt of an advance or full payment to issue the invoice and order number.</p>
                  {o.unavailable && status === "Ordered" && <label className="st-check">
                    <input type="checkbox" name="manufacture" /> Manufacture on demand without deducting showroom stock
                  </label>}
                  <p>{postgres ? "Stock orders deduct inventory once. Do not enter a second POS sale." : "Stock is checked but not reserved."}</p>
                </>
              )}
              {o.stockDeducted && (
                <p>Stock deducted. Cancelling this order returns the pieces to inventory.</p>
              )}
              <label>
                {o.status === "Pending" ? "Enquiry status" : "Order status"}
                <select
                  required
                  value={status}
                  onChange={(e) => set(e.target.value)}
                >
                  {!status && <option value="">Choose an action</option>}
                  {choices
                    .filter((x) => (x !== "Cancelled" || !r.paid) && (x !== "Consulting" || !o.consulting))
                    .map((x) => (
                      <option key={x} value={x}>
                        {title(x)}
                      </option>
                    ))}
                </select>
              </label>
              {status === "Cancelled" ? (
                <label>
                  Reason
                  <textarea name="reason" required maxLength={300} />
                </label>
              ) : (
                status !== "Consulting" && r.paid != null &&
                r.total > r.paid && (
                  <>
                    <div className="st-pair">
                      <label>
                        New payment (₹)
                        <input
                          name="payment"
                          type="number"
                          required={o.status === "Pending"} min={o.status === "Pending" ? "0.01" : "0"}
                          max={(r.total - r.paid) / 100}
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
                      <input type="checkbox" name="received" required={o.status==="Pending"} />I have received
                      the payment entered above.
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
            <button disabled={busy} className="st-main">
              {o.status !== "Pending" ? "Save order" : status === "Ordered" ? "Generate invoice & order" : "Save enquiry"}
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
}) {
  const [rows, setRows] = useState([]),
    [jobs, setJobs] = useState([]),
    [people, setPeople] = useState([]),
    [selected, select] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [query, search] = useState(initial?.number || ""),
    [filter, choose] = useState("All"),
    [stage, setStage] = useState(""),
    [page, move] = useState(0);
  const serial = useRef(0);
  async function load() {
    const n = ++serial.current;
    wait(true);
    fail("");
    const get = (path) =>
      request(path, { cache: "no-store" }).then((r) => r.json());
    try {
      const [web, all, customers] = await Promise.all([
        get("/orders"),
        postgres && !enquiries ? get("/atelier/enquiries") : [],
        postgres && !enquiries ? get("/atelier/customers") : [],
      ]);
      if (n !== serial.current) return;
      onOrders?.(web);
      setJobs(all);
      setPeople(customers);
      setRows(
        [
          ...web.filter(o => (o.status === "Pending" || !o.orderId) === enquiries).map(webRow),
          ...all.filter((j) => j.tailoringId && j.work.accepted).map(tailorRow),
        ].sort((a, b) => new Date(b.created) - new Date(a.created)),
      );
      move(0);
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
  function close() {
    fail("");
    select(null);
  }
  async function save(path, body, method) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      await request((method === "PATCH" ? "/atelier" : "") + path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      close();
      try {
        localStorage.setItem("kc-report-change", String(Date.now()));
      } catch {}
      await load();
      onSaved?.();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  const filters = enquiries ? {
    All: () => true,
    "Available stock": r => !r.web.unavailable,
    "Unavailable stock": r => !!r.web.unavailable,
    Pending: r => r.status === "Pending" && !r.web.consulting,
    Consulting: r => r.status === "Consulting",
    Cancelled: cancelled,
  } : {
    All: () => true,

    Website: (r) => r.source === "Website",
    Showroom: (r) => r.source === "Showroom",
    Custom: (r) => !!r.job,
    Outstanding: (r) => balance(r) > 0,
    Delivered: delivered,
    Cancelled: cancelled,
  };
  const q = query.trim().toLowerCase();
  const list = rows.filter(
    (r) =>
      filters[filter](r) &&
      (!stage || stage === r.status) &&
      [
        r.ref, r.web?.enquiryId, r.job?.reference,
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
  const active = list.filter((r) => !cancelled(r) && r.status !== "Pending");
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
          <h3>{enquiries ? "Website enquiries" : "Orders"}</h3>
        </div>
        <button disabled={busy} onClick={load}>
          <RefreshCw size={15} /> Refresh
        </button>
      </header>
      {!enquiries && <><div className="od-summary">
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
        Totals exclude pending and cancelled orders. A dash means no payment
        record is available or no balance applies.
      </small></>}
      <nav>
        {Object.entries(filters).map(([k, fn]) => (
          <button
            key={k}
            aria-pressed={filter === k}
            onClick={() => {
              choose(k);
              setStage("");
              move(0);
            }}
          >
            {k} · {rows.filter(fn).length}
          </button>
        ))}
      </nav>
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
        <select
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
        </select>
      </div>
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
                  <strong>{r.ref}</strong>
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
                  <small>{r.job ? (r.job.kind==="bridal" ? "Bridal" : "Custom") : r.web.madeToOrder ? "On demand" : r.web.unavailable ? "Unavailable stock" : "Available stock"}</small>
                </td>
                <td data-label={heads[3]}>
                  <span className="od-badge" data-done={delivered(r)}>
                    {title(r.status)}
                  </span>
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
                      select(r);
                    }}
                  >
                    Manage <ArrowUpRight size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length && (
        <p role="status">{busy ? "Loading…" : enquiries ? "No matching enquiries." : "No matching orders."}</p>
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
        (selected.job ? (
          <Editor
            {...modal}
            item={{ job: selected.job }}
            jobs={jobs}
            people={people}
          />
        ) : (
          <Manage {...modal} postgres={postgres} r={selected} />
        ))}
    </section>
  );
}
