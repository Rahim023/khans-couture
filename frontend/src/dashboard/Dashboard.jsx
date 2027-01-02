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
            ? String(r.number||"").startsWith("ENQ-")?"enquiries":"orders"
            : r.id
              ? "sales"
              : r.product
                ? "inventory"
                : "orders");
        const text =
          detail.name === "Merchandise gross profit" ? (r.profit==null?"Cost needed":(r.estimatedCost!=null?"Est. ":"")+money(r.profit)) : r.net != null ? money(r.net)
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
          ...(d.invoices || d.recent).map((r) => ({ ...r, name: r.buyer, tab:"invoices" })),
          ...t.dueRows,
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
            if (query) go("invoices", { search: q.trim() });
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
                            ? String(r.number||"").startsWith("ENQ-")?"enquiries":"orders"
                            : "invoices"),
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
            [Scissors, "New showroom order", "orders", "Order"],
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
                "Total invoiced sales",
                t.sales,
                (t.count ?? t.salesRows.length) + " issued invoices",
                ShoppingBag,
                t.salesRows,
              ],
              [
                "Payments received",
                t.paid,
                t.unknown ? "Known payments on selected invoices" : t.sales>0 ? ((t.paid/t.sales)*100).toFixed(1)+"% collected on selected invoices" : "On selected invoices",
                Wallet,
                t.paymentRows,
              ],
              [
                "Merchandise gross profit",
                t.profit,
                t.profit == null
                  ? "Cost records incomplete"
                  : t.missingCosts || t.uncosted ? "Partial · merchandise only; tailoring costs not recorded"
                  : t.estimated ? "Estimated · current merchandise costs"
                  : "Merchandise only · before expenses",
                TrendingUp,
                t.profitRows || t.salesRows,
              ],
              [
                "Outstanding",
                t.due,
                t.dueRows.length+(t.dueRows.length===1?" unpaid invoice":" unpaid invoices")+(t.unknown?" · "+t.unknown+" unknown":""),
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
          {t.unknown>0&&<p className="kd-warning">Some issued invoices have incomplete payment records. Received and outstanding totals include known figures only.</p>}
          {channel!=="Showroom" && d.pendingPayments?.length>0 && <div className="kd-warning">
            {money(d.pendingPayments.reduce((n,r)=>n+r.amount,0))} recorded on {d.pendingPayments.length} website enquiries awaiting invoices. Not included in the invoice totals.
            <button className="kd-link" onClick={()=>show("Payments awaiting invoice",d.pendingPayments)}>Review enquiries</button>
          </div>}
          {!privateMode && costRows.length>0 && <div className="kd-warning">
            {t.missingCosts>0 && <span>{t.missingCosts} website order(s) lack costs and are excluded from profit. </span>}
            {t.estimated && <span>Estimates use current product costs. Confirm actual costs for manufacturing and stitching. </span>}
            <button className="kd-link" onClick={()=>review(true)}>Review website costs ({costRows.length})</button>
          </div>}
          {reviewCosts&&<Popup title="Website order costs" close={()=>review(false)}>
            <CostReview sales={costRows} request={request} refresh={refetch}/>
          </Popup>}
          <article className="kd-panel kd-financial">
            <div className="kd-row"><h2>Payment position</h2><small>Selected invoices</small></div>
            <div className="kd-stack" aria-label="Received and outstanding proportions">
              {t.paid>0 && <button style={{flex:t.paid,background:"#617f6d"}} aria-label={"Received "+money(t.paid)} onClick={()=>show("Payments received",t.paymentRows)}/>}
              {t.due>0 && <button style={{flex:t.due,background:"#b58230"}} aria-label={"Outstanding "+money(t.due)} onClick={()=>show("Outstanding",t.dueRows)}/>}
            </div>
            <div className="kd-financial-values">
              <button onClick={()=>show("Payments received",t.paymentRows)}><small>Received</small><b>{money(t.paid)}</b></button>
              <button onClick={()=>show("Outstanding",t.dueRows)}><small>Outstanding</small><b>{money(t.due)}</b></button>
              <button onClick={()=>show("All open invoices",t.allDueRows || t.dueRows)}><small>Outstanding · all dates</small><b>{money((t.allDueRows||t.dueRows).reduce((n,r)=>n+r.due,0))}</b></button>
              <button onClick={()=>show("Current inventory",d.stock)}><small>Stock at cost · current</small><b>{money(d.totals.value)}{d.totals.unknown?"*":""}</b></button>
            </div>
          </article>
          <SalesOverview key={d.start+d.end} d={d} channel={channel} show={show} />
          {d.warnings.map((w) => (
            <p key={w} className="kd-warning">
              {w}
            </p>
          ))}
          <h2 className="kd-all-title">Business breakdown · {channel==="Both"?"All channels":channel}</h2>
          <OrdersSummary d={d} invoices={t.invoices} show={show} />
          <Mix d={d} channel={channel} invoices={t.invoices} show={show}>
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
              <button className="kd-link" onClick={() => go("invoices")}>
                View all <ArrowUpRight size={15} />
              </button>
            </div>
            <div className="kd-inv">
              {[
                "Invoice",
                "Customer",
                "Channel",
                "Billed",
                "Received",
                "Balance",
                "Status",
              ].map((v) => (
                <span key={v}>{v}</span>
              ))}
            </div>
            {(t.invoices || d.recent).slice(0, 5).map((r) => (
              <button
                key={r.number || r.id}
                className="kd-inv"
                onClick={() => go("invoices", {number:r.number})}
              >
                <b>{r.number}</b>
                <span>{r.buyer}</span>
                <span>{r.source==="website"?"Website":"Showroom"} · {r.kind||"POS"}</span>
                <span>{money(r.total)}</span>
                <span>{money(r.paid)}</span>
                <span>{money(r.due)}</span>
                <span>
                  <em data-due={!!r.due}>
                    {r.status==="cancelled" ? "Cancelled" : r.due==null ? "Unknown" : r.total === 0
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
            {!(t.invoices || d.recent).length && (
              <p>No invoices issued during these dates.</p>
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
            <p>Invoiced sales are the current adjusted bill totals (including tax, discounts and returns) for issued invoices in the selected channel and issue-date range. Each invoice counts once. Payments received are cumulative recorded net payments on those same invoices, not cash deposited during the date range. Outstanding is their remaining balance. Cancelled invoices do not contribute to these totals.</p>
            <p>Daily sales trends group invoices by issue date in India. Merchandise gross profit remains a separate period-based estimate using known item costs and excludes tailoring expenses and unrecorded costs. Inventory at cost is current on-hand stock, not cash or working capital. Best sellers count net POS units and delivered website merchandise.</p>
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
