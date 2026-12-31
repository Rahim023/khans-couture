import CostReview from "./CostReview";
import SalesOverview, { SalesFilters } from "./SalesOverview";
import {performanceFor} from "./channels.mjs";
import React, { useState, useEffect, useRef } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import {
  PackagePlus,
  UserPlus,
  Scissors,
  Plus,
  RefreshCw,
  Search,
  Bell,
  LogOut,
  ShoppingBag,
  Wallet,
  TrendingUp,
  Clock3,
  AlarmClock,
  Ruler,
  MessagesSquare,
  PackageCheck,
  Boxes,
  PackageX,
  ArrowUpRight,
  ChevronRight,
  X,
  Eye,
  EyeOff,
} from "lucide-react";
import { money, date, Mix, OrdersSummary } from "./Performance";
import "./dashboard.css";
import "./salesOverview.css";
const alerts = [
  ["Overdue orders", AlarmClock],
  ["Fittings today", Ruler],
  ["Enquiries to follow up", MessagesSquare],
  ["Ready for collection", PackageCheck],
  ["Low stock", Boxes],
  ["Sold out", PackageX],
];
function Popup({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="kd-modal"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="kd-row">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function Details({ detail, close, go }) {
  const [term, search] = useState(""),
    [limit, more] = useState(40);
  const rows = detail.rows.filter((r) =>
    [r.name, r.buyer, r.number, r.sku, r.method, r.kind, r.day, r.flag]
      .join(" ")
      .toLowerCase()
      .includes(term.trim().toLowerCase()),
  );
  return (
    <Popup title={detail.name} close={close}>
      <input
        autoFocus
        aria-label="Filter results"
        placeholder="Filter records"
        type="search"
        value={term}
        onChange={(e) => search(e.target.value)}
      />
      {rows.slice(0, limit).map((r, i) => {
        const type =
          r.tab ||
          (r.kind === "Tailoring"
            ? "custom"
            : r.id
              ? "sales"
              : r.product
                ? "inventory"
                : "orders");
        const text =
          detail.name === "Gross profit" ? (r.profit==null?"Cost needed":(r.estimatedCost!=null?"Est. ":"")+money(r.profit)) : r.net != null ? money(r.net)
            : r.amount != null
              ? money(r.amount)
              : r.due != null
                ? money(r.due) + " due"
                : r.available != null
                  ? r.available + " available"
                  : r.date
                    ? date(r.date)
                    : "";
        return (
          <button className="kd-detail" key={i} onClick={() => go(type, r)}>
            <span>
              {r.number || r.name}
              <small>
                {[
                  r.day && date(r.day),
                  r.time && r.time+" IST",
                  r.kind,
                  r.buyer,
                  r.number && r.name,
                  r.sku,
                  r.net != null && "× " + r.qty,
                  r.method,
                  r.flag,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </span>
            <b>{text}</b>
            <ChevronRight size={16} />
          </button>
        );
      })}
      {!rows.length && <p>No matching records.</p>}
      {limit < rows.length && (
        <button className="kd-link" onClick={() => more(limit + 40)}>
          Show more
        </button>
      )}
    </Popup>
  );
}
function Desk({ request, user, go, logout, people, orders }) {
  const [params, set] = useState({ preset: "ten" }),
    [detail, select] = useState(null),
    [q, search] = useState(""),
    [privateMode, conceal] = useState(false);
  const {
    data: d,
    isFetching,
    error,
    refetch,
    dataUpdatedAt,
  } = useQuery({
    queryKey: ["kc-business", params],
    queryFn: ({ signal }) =>
      request("/business-report?" + new URLSearchParams(params), {
        cache: "no-store",
        signal,
      }).then((r) => r.json()),
    refetchInterval: 60000,
    refetchOnWindowFocus: true,
    retry: 1,
    gcTime: 0,
  });
  useEffect(() => {
    const update = (e) => {
      if (e.key === "kc-stock-change" || e.key === "kc-report-change")
        refetch();
    };
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, [refetch]);
  const show = (name, rows) => select({ name, rows });
  const [channel,changeChannel]=useState("Both");
  const [reviewCosts,review]=useState(false);
  const costRows=d && channel!=="Showroom" ? d.website.sales.filter(o=>o.costOrder).sort((a,b)=>Number(a.estimatedCost!=null)-Number(b.estimatedCost!=null)) : [];
  const t = d && performanceFor(d,channel),
    all = d ? [...d.tasks, ...d.stock.filter((r) => r.flag)] : [];
  const name = user?.username || user?.email?.split("@")[0] || "Administrator";
  const query = q.trim().toLowerCase();
  const hits =
    query && d
      ? [
          ...people.map((p) => ({
            tab: "users",
            name: p.username,
            number: p.customerId,
            find: p.phone,
          })),
          ...d.stock,
          ...orders.map((o) => ({
            tab: o.status === "Pending" || !o.orderId ? "enquiries" : "orders",
            number: o.orderId || o.enquiryId || o._id,
            name: o.customer?.name,
          })),
          ...d.recent.map((r) => ({ ...r, name: r.buyer })),
          ...d.balances,
          ...d.tasks,
        ]
          .filter((r) =>
            [r.name, r.number, r.sku, r.find, r.buyer]
              .join(" ")
              .toLowerCase()
              .includes(query),
          )
          .slice(0, 7)
      : [];
  return (
    <div className="kd">
      <div className="kd-topbar">
        <form
          className="kd-search"
          onSubmit={(e) => {
            e.preventDefault();
            if (query) go("sales", { search: q.trim() });
          }}
        >
          <Search size={19} />
          <input
            type="search"
            placeholder="Customer, invoice or SKU"
            aria-label="Search customers, invoices or SKUs"
            value={q}
            onKeyDown={(e) => {
              if (e.key === "Escape") search("");
            }}
            onChange={(e) => search(e.target.value)}
          />
          {query && (
            <div>
              {hits.map((r, i) => (
                <button
                  type="button"
                  key={i}
                  onClick={() =>
                    go(
                      r.tab ||
                        (r.product
                          ? "inventory"
                          : r.kind === "Tailoring"
                            ? "custom"
                            : "sales"),
                      r,
                    )
                  }
                >
                  {r.name || r.buyer} · {r.number || r.sku}
                </button>
              ))}
              <button>Search all invoices for “{q}”</button>
              <button type="button" onClick={() => go("users", { search: q })}>
                Search all customers
              </button>
              <button type="button" onClick={() => search("")}>
                Close
              </button>
            </div>
          )}
        </form>
        <button
          title="Refresh dashboard"
          aria-label="Refresh dashboard"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw size={17} className={isFetching ? "animate-spin" : ""} />
        </button>
        <button
          title="Needs attention"
          aria-label="Needs attention"
          disabled={!d}
          onClick={() => show("Needs attention", all)}
        >
          <Bell size={20} />
          {!!all.length && <i />}
        </button>
        <span className="kd-account">
          <b>
            {name
              .split(/\s+/)
              .slice(0, 2)
              .map((s) => s[0])
              .join("")
              .toUpperCase()}
          </b>
          <span>
            {name}
            <small>Administrator</small>
          </span>
        </span>
        <button aria-label="Sign out" title="Sign out" onClick={logout}>
          <LogOut size={17} />
        </button>
      </div>
      <div className="kd-row kd-heading">
        <div>
          <h1>Business overview</h1>
          <small>
            Nawanshahr　/　
            {d ? format(parseISO(d.today), "EEE, d MMM yyyy") : "India"}
          </small>
        </div>
        <div className="kd-quick">
          {[
            [PackagePlus, "Add product", "products", "Product"],
            [UserPlus, "Add visitor", "users", "Visitor"],
            [Scissors, "New showroom order", "custom", "Order"],
            [Plus, "New sale", "pos", "New sale"],
          ].map(([Icon, label, tab, mini]) => (
            <button key={tab} onClick={() => go(tab, { create: true })}>
              <Icon size={18} />
              <span>{label}</span>
              <span>{mini}</span>
            </button>
          ))}
        </div>
      </div>
      {error && (
        <p role="alert">
          {d ? "Refresh failed. Showing the previous figures. " : ""}
          {error.message}{" "}
          <button className="kd-link" onClick={() => refetch()}>
            Retry
          </button>
        </p>
      )}
      {!d && !error && <p role="status">Loading business records…</p>}
      {d && (
        <>
          <SalesFilters key={d.start+d.end} d={d} channel={channel} changeChannel={changeChannel} choose={set} />
          <div className="kd-stats">
            {[
              [
                channel==="Both"?"Total revenue":channel==="Website"?"Website order value":"Showroom sales",
                t.sales,
                money(t.todaySales) + " today",
                ShoppingBag,
                t.salesRows,
              ],
              [
                channel==="Showroom"?"POS payments":"Payments collected",
                t.paid,
                money(t.todayPaid) + " today",
                Wallet,
                t.paymentRows,
              ],
              [
                "Gross profit",
                t.profit,
                t.profit == null
                  ? (t.missingCosts ? "Review missing website costs" : "Check historical POS costs")
                  : t.missingCosts ? "Partial · "+t.missingCosts+" orders excluded"
                  : t.estimated ? "Estimated · current costs"
                  : t.sales > 0
                    ? +((100 * t.profit) / t.sales).toFixed(1) +
                      "% product margin"
                    : "Merchandise only",
                TrendingUp,
                t.salesRows,
              ],
              [
                "Outstanding",
                t.due,
                t.dueRows.length+" open now"+(t.unknown?" · "+t.unknown+" unknown":""),
                Clock3,
                t.dueRows,
              ],
            ].map(([label, v, note, Icon, rows], i) => (
              <button key={label} disabled={i===2 && privateMode} onClick={() => show(label, rows)}>
                <span>
                  {label}
                  <Icon size={19} />
                </span>
                <b>{i === 2 && privateMode ? "••••" : i===2 && t.missingCosts && v==null ? "Cost needed" : i===2 && v!=null ? (t.estimated?"≈ ":"") + money(v) : money(v)}</b>
                <small>
                  {i === 2 && privateMode ? "Hidden" : note}
                  {i === 3 && <ArrowUpRight size={15} />}
                </small>
              </button>
            ))}
          </div>
          {t.unknown>0&&<p className="kd-warning">Older website orders without payment records are excluded from known balances and payments.</p>}
          {!privateMode && costRows.length>0 && <div className="kd-warning">
            {t.missingCosts>0 && <span>{t.missingCosts} website order(s) lack costs and are excluded from profit. </span>}
            {t.estimated && <span>Estimates use current product costs. Confirm actual costs for manufacturing and stitching. </span>}
            <button className="kd-link" onClick={()=>review(true)}>Review website costs ({costRows.length})</button>
          </div>}
          {reviewCosts&&<Popup title="Website order costs" close={()=>review(false)}>
            <CostReview sales={costRows} request={request} refresh={refetch}/>
          </Popup>}
          <SalesOverview key={d.start+d.end} d={d} channel={channel} show={show} />
          {d.warnings.map((w) => (
            <p key={w} className="kd-warning">
              {w}
            </p>
          ))}
          <h2 className="kd-all-title">Boutique overview · All channels</h2>
          <OrdersSummary d={d} show={show} />
          <Mix d={d} show={show}>
            <article className="kd-panel kd-attention">
              <div className="kd-row">
                <h2>Needs attention</h2>
                <small>Today</small>
              </div>
              {alerts.map(([label, Icon]) => {
                const rows = all.filter((r) => r.flag === label);
                return (
                  <button key={label} onClick={() => show(label, rows)}>
                    <span>
                      <Icon size={17} />
                    </span>
                    {label}
                    <b>{rows.length}</b>
                    <ChevronRight size={15} />
                  </button>
                );
              })}
            </article>
          </Mix>
          <article className="kd-panel kd-invoices">
            <div className="kd-row">
              <h2>Recent invoices</h2>
              <button className="kd-link" onClick={() => go("sales")}>
                View all <ArrowUpRight size={15} />
              </button>
            </div>
            <div className="kd-inv">
              {[
                "Invoice",
                "Customer",
                "Channel",
                "Total",
                "Balance",
                "Status",
              ].map((v) => (
                <span key={v}>{v}</span>
              ))}
            </div>
            {d.recent.slice(0, 3).map((r) => (
              <button
                key={r.id}
                className="kd-inv"
                onClick={() => go("sales", r)}
              >
                <b>{r.number}</b>
                <span>{r.buyer}</span>
                <span>Showroom</span>
                <span>{money(r.total)}</span>
                <span>{money(r.due)}</span>
                <span>
                  <em data-due={!!r.due}>
                    {r.total === 0
                      ? "Returned"
                      : r.due
                        ? r.due === r.total
                          ? "Unpaid"
                          : "Part paid"
                        : "Paid"}
                  </em>
                  <ChevronRight size={15} />
                </span>
              </button>
            ))}
            {!d.recent.length && (
              <p>No POS invoices issued during these dates.</p>
            )}
          </article>
          <div className="kd-end">
            <small>
              Updated{" "}
              {new Date(dataUpdatedAt).toLocaleTimeString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}{" "}
              IST · Refreshes every minute
            </small>
            <button onClick={() => conceal(!privateMode)}>
              {privateMode ? <Eye size={15} /> : <EyeOff size={15} />}
              {privateMode ? "Show" : "Hide"} profit
            </button>
          </div>
          <details>
            <summary>How these numbers work</summary>
            <p>
              Custom and bridal bookings use the approval date and exclude cancelled jobs.
              Receipts use payment dates, including payments on earlier bookings.
              Customer types count showroom invoices excluding full returns, plus delivered website orders.
              The channel filter covers the four totals, sales graphs and best-selling pieces. Daily sales cover the full day. Hourly views cover 9 am to midnight IST. Best sellers count net showroom units and delivered website units by delivery date. Website value uses confirmed orders by confirmation date, excluding pending and cancelled requests. Payments use the actual receipt date. Outstanding is the current unpaid amount, without a late-payment assumption.
              Showroom sales are POS merchandise after discounts and returns, excluding
              tax and services. Returns count on the return date. Gross profit
              deducts recorded product costs. If a cost is missing, a fully
              reversed line contributes zero when both entries fall within
              the selected period. Collection totals use each
              product’s first collection.
            </p>
            <p>
              Payments are verified POS receipts less refunds on their actual
              dates, including tax and services. Tailoring payments and balances are separate from product sales. Stock value uses current on-hand
              quantity, including reserved pieces. Alerts use available quantity
              and each SKU’s threshold.
            </p>
          </details>

          {detail && (
            <Details detail={detail} close={() => select(null)} go={go} />
          )}
        </>
      )}
    </div>
  );
}
export default function Dashboard(props) {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <Desk {...props} />
    </QueryClientProvider>
  );
}
