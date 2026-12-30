import React, { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import "./register.css";

const filters = [
  [
    "payment",
    "Payment",
    {
      "": "All payments",
      due: "Outstanding",
      paid: "Paid",
      partial: "Partially paid",
      unpaid: "Unpaid",
    },
  ],
  [
    "state",
    "Sale status",
    {
      "": "All sales",
      confirmed: "Confirmed",
      returns: "Any return or exchange",
      partial: "Partially returned",
      returned: "Fully returned",
      exchanged: "Exchanged",
      refunded: "Refunded",
      cancelled: "Cancelled",
    },
  ],
  [
    "kind",
    "Customer",
    { "": "All customers", walk: "Walk-in", registered: "Registered" },
  ],
  [
    "method",
    "Paid by",
    {
      "": "All methods",
      Cash: "Cash",
      UPI: "UPI",
      Card: "Card",
      split: "Split payment",
    },
  ],
];
const paymentNames = {
  paid: "Paid",
  partial: "Partially paid",
  unpaid: "Unpaid",
  closed: "Settled",
  cancelled: "Cancelled",
};
const blank = {
  q: "",
  from: "",
  to: "",
  payment: "",
  state: "",
  kind: "",
  method: "",
};
const headers = [
  "Invoice · IST",
  "Customer",
  "Products",
  "Total",
  "Received",
  "Balance",
  "Gross profit",
  "Status",
  "Details",
];
const money = (n) =>
  n == null
    ? "Unavailable"
    : (n / 100).toLocaleString("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: n % 100 ? 2 : 0,
      });
const when = (value) =>
  new Date(value).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "2-digit",
    hour: "numeric",
    minute: "2-digit",
  });
const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
function Row({ s, select, go }) {
  const [show, toggle] = useState(false);
  const cancelled = s.status === "cancelled";
  const cell = (i) => ({ "data-label": headers[i] });
  const id = "sale-" + s.id;
  return (
    <>
      <tr className="sr-row">
        <td {...cell(0)}>
          <button className="sr-link" onClick={() => select(s.id)}>
            {s.number}
            <ArrowUpRight size={13} />
          </button>
          <small>{when(s.date)}</small>
        </td>
        <td {...cell(1)}>
          <strong title={s.name}>{s.name}</strong>
          <small>{s.currentCode || s.type}</small>
        </td>
        <td {...cell(2)}>
          <span title={s.items[0]?.name}>{s.items[0]?.name || "—"}</span>
          <small>
            {s.quantity ?? "—"} {s.quantity === 1 ? "net unit" : "net units"}
            {s.items.length > 1 ? " · " + s.items.length + " lines" : ""}
          </small>
        </td>
        {[s.total, s.paid, s.due, s.profit].map((v, i) => (
          <td
            key={i}
            {...cell(i + 3)}
            className={
              "sr-num " +
              (!cancelled && ((i === 2 && v > 0) || v < 0) ? "sr-due" : "")
            }
          >
            {cancelled ? "—" : money(v)}
          </td>
        ))}
        <td {...cell(7)}>
          <span className="sr-pill" data-payment={s.payment}>
            {paymentNames[s.payment]}
          </span>
          {s.status === "returned" && <small>Fully returned</small>}
          {s.exchange && <small>Exchange</small>}
          {s.status === "partially_returned" &&
            (s.hasReturn || !s.exchange) && <small>Partial return</small>}
          {s.refunded > 0 && <small>Refunded {money(s.refunded)}</small>}
        </td>
        <td {...cell(8)}>
          <button
            className="sr-icon"
            aria-label={"Details for " + s.number}
            aria-controls={id}
            aria-expanded={show}
            onClick={() => toggle(!show)}
          >
            <ChevronDown size={16} />
          </button>
        </td>
      </tr>
      {show && (
        <tr className="sr-detail" id={id}>
          <td colSpan={9}>
            <div className="sr-extra">
              <div>
                <small>Sale ID</small>
                {s.id}
                <small>
                  {s.type} · {s.currentCode || "No ID"}
                </small>
                {s.phone || "No phone recorded"}
                {s.customerId !== s.currentCode && s.customerId && (
                  <small>At sale · {s.customerId}</small>
                )}
              </div>
              <div>
                <small>Product ID · SKU · quantity</small>
                {s.items.map((l, i) => (
                  <div key={i}>
                    {l.replacement ? "Exchange · " : ""}
                    {l.name} × {l.qty}
                    <small>
                      {l.productId || "—"} · {l.sku}
                    </small>
                  </div>
                ))}
              </div>
              <div>
                <small>Payment methods</small>
                {s.methods.join(" + ") || "None"}
                <small>Refunds</small>
                {money(s.refunded)}
              </div>
              <div>
                <button onClick={() => select(s.id)}>
                  Open invoice <ArrowUpRight size={14} />
                </button>
                {s.type === "Registered" && s.currentCode && go && (
                  <button
                    onClick={() => go("users", { number: s.currentCode })}
                  >
                    Customer profile
                  </button>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export default function SalesRegister({
  request,
  select,
  go,
  initial,
  active,
  error,
  clearError,
}) {
  const [query, setQuery] = useState({ ...blank, q: initial?.search || "" });
  const [offset, page] = useState(0),
    [version, refresh] = useState(0),
    [data, setData] = useState(null),
    [issue, report] = useState("");
  useEffect(()=>{
    const sync=()=>refresh(n=>n+1);
    window.addEventListener("kc-desk-update",sync);
    return ()=>window.removeEventListener("kc-desk-update",sync);
  },[]);
  const invalid = query.from && query.to && query.from > query.to;
  const change = (patch) => {
    page(0);
    clearError();
    setQuery((old) => ({ ...old, ...patch }));
  };
  useEffect(() => {
    if (active) return;
    const controller = new AbortController();
    report("");
    setData(null);
    if (invalid) return;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ ...query, offset });
        const result = await request("/pos/sales?" + params, {
          signal: controller.signal,
          cache: "no-store",
        }).then((r) => r.json());
        if (controller.signal.aborted) return;
        if (!result.summary)
          throw Error(
            "Restart the updated backend to load the sales register.",
          );
        if (offset && !result.sales.length) {
          page(0);
          return;
        }
        setData(result);
      } catch (e) {
        if (!controller.signal.aborted) report(e.message);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [active, query, offset, version, invalid]);
  if (active) return null;
  const sum = data?.summary;
  return (
    <section className="kc-register" aria-label="Showroom sales">
      <header>
        <div>
          <small>KHAN’S COUTURE · SHOWROOM</small>
          <h2>Sales register</h2>
        </div>
        <button
          onClick={() => {
            clearError();
            refresh((v) => v + 1);
          }}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </header>
      <div className="sr-totals">
        {[
          ["Invoices", sum?.count],
          ["Net billed", sum?.billed],
          ["Net received", sum?.received],
          ["Outstanding", sum?.outstanding],
          ["Refunds", sum?.refunds],
        ].map(([title, v], i) => (
          <div key={title}>
            <small>{title}</small>
            <strong>{v == null ? "—" : i === 0 ? v : money(v)}</strong>
          </div>
        ))}
      </div>
      <div className="sr-tools">
        <div className="sr-find">
          <Search size={16} />
          <input
            type="search"
            aria-label="Search sales"
            placeholder="Name, phone, customer ID, invoice, sale ID, product or SKU"
            value={query.q}
            onChange={(e) => change({ q: e.target.value })}
          />
        </div>
        <button
          aria-pressed={query.from === today() && query.to === today()}
          onClick={() => change({ from: today(), to: today() })}
        >
          Today
        </button>
        <button
          aria-pressed={query.payment === "due"}
          onClick={() =>
            change({ payment: query.payment === "due" ? "" : "due" })
          }
        >
          Outstanding
        </button>
        <button onClick={() => change(blank)}>
          <X size={14} />
          Clear
        </button>
      </div>
      <div className="sr-filters">
        {filters.map(([key, title, values]) => (
          <label key={key}>
            {title}
            <select
              value={query[key]}
              onChange={(e) => change({ [key]: e.target.value })}
            >
              {Object.entries(values).map(([v, name]) => (
                <option key={v} value={v}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        ))}
        {["from", "to"].map((k) => (
          <label key={k}>
            {k === "from" ? "From" : "Through"} · IST
            <input
              type="date"
              value={query[k]}
              onChange={(e) => change({ [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <p className="sr-note">
        Totals cover all matching invoices by sale date, after returns and
        refunds. Gross profit uses item prices after discounts and excludes tax,
        stitching and other charges.
      </p>
      {error && <p role="alert">{error}</p>}
      {invalid ? (
        <p role="alert">Choose an end date on or after the start date.</p>
      ) : issue ? (
        <p role="alert">{issue}</p>
      ) : !data ? (
        <p role="status">Loading sales…</p>
      ) : !data.sales.length ? (
        <p role="status">No showroom sales match these filters.</p>
      ) : (
        <>
          <div className="sr-scroll">
            <table>
              <thead>
                <tr>
                  {headers.map((h) => (
                    <th scope="col" key={h}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.sales.map((s) => (
                  <Row key={s.id} {...{ s, select, go }} />
                ))}
              </tbody>
            </table>
          </div>
          <footer>
            <span>
              {offset + 1}–{offset + data.sales.length} of {sum.count}
            </span>
            <button disabled={!offset} onClick={() => page(offset - 20)}>
              <ChevronLeft size={14} /> Previous
            </button>
            <button disabled={!data.more} onClick={() => page(offset + 20)}>
              Next <ChevronRight size={14} />
            </button>
          </footer>
        </>
      )}
    </section>
  );
}
