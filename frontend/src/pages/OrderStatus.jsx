import {useMemberUpdates} from "../studio/DeskActivity";
import Footer from "../components/Footer";
import OrderInvoice from "../components/OrderInvoice";
import React, { useState, useEffect } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Package,
  Truck,
  ClipboardCheck,
  Scissors,
  MapPin,
} from "lucide-react";
import Header from "../components/Header";
import WhatsAppOrderButton from "../components/WhatsAppOrderButton";
import { Dialog, Photo } from "../atelier/Common";
import { Selection } from "../storefront/Selection";
import { api } from "../services/api";
import "../storefront/customer.css";

const standard = ["Ordered", "Processing", "Shipped", "Delivered"];
const icons = {
  Ordered: ClipboardCheck,
  Processing: Scissors,
  Shipped: Package,
  "Out for Delivery": Truck,
  Delivered: MapPin,
};
const date = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
const money = (n) =>
  Number.isFinite(n)
    ? n.toLocaleString("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 0,
      })
    : "—";
const ref = (o) => o.orderId || o._id;

function Progress({ order: o }) {
  if(o.custom)return <p role="status">Custom order · {o.status}{o.promised && " · Promised "+date(o.promised+"T12:00:00")}</p>;
  if(o.status==="Pending")return <p role="status">Waiting for boutique confirmation. Send your WhatsApp message with this reference.</p>;
  const steps =
    o.status === "Out for Delivery"
      ? [...standard.slice(0, 3), o.status, "Delivered"]
      : standard;
  const index = steps.indexOf(o.status);
  if (o.status === "Cancelled")
    return (
      <p role="status">
        Cancelled {date(o.cancelledAt)} ·{" "}
        {o.cancelledReason || "Contact the boutique for details."}
      </p>
    );
  if (index < 0) return <p>Contact the boutique for the latest update.</p>;
  return (
    <ol className="cf-progress" aria-label="Delivery progress">
      {steps.map((step, i) => {
        const Icon = i < index ? Check : icons[step];
        return (
          <li
            key={step}
            aria-current={index === i ? "step" : undefined}
            className={i <= index ? "reached" : ""}
          >
            <span>
              <Icon size={18} />
            </span>
            {step}
          </li>
        );
      })}
    </ol>
  );
}

function PendingEnquiries() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    const controller = new AbortController();
    api.get("/enquiries/mine", { signal: controller.signal })
      .then(({ data }) => setRows(data.filter(row => !row.confirmed && row.stage !== "cancelled")))
      .catch(() => { if (!controller.signal.aborted) setRows(null); });
    return () => controller.abort();
  }, []);
  if (!rows) return <p role="alert">Couldn’t load enquiries. <Link to="/my-atelier">Open My enquiries</Link></p>;
  if (!rows.length) return null;
  return <section aria-label="Enquiries" className="cf-panel mb-6">
    <h2>My enquiries</h2>
    {rows.map(row => <Link key={row.reference} className="kc-pending-link" to={"/my-atelier?reference=" + encodeURIComponent(row.reference)}>
      <strong>{({bridal:"Bridal",regular:"Custom",available:"Product",unavailable:"Special request"})[row.kind]} · {row.reference}</strong>
      <span>{row.garment} · {row.stage === "new_enquiry" ? "Pending request" : row.stage.replaceAll("_", " ")}</span>
      <ArrowRight size={16}/>
    </Link>)}
  </section>;
}

export default function OrderStatus() {
  const { orderId } = useParams(),
    navigate = useNavigate();
  const [orders, set] = useState(null),
    [error, fail] = useState(""),
    [retry, reload] = useState(0),
    [filter, choose] = useState("All");
  const [modal, open] = useState(""),
    [busy, wait] = useState(false),
    [problem, warn] = useState("");
  useMemberUpdates("orders");
  useEffect(()=>{
    const refresh=()=>reload(n=>n+1);
    window.addEventListener("kc-member-update",refresh);
    return ()=>window.removeEventListener("kc-member-update",refresh);
  },[]);
  const signed = !!localStorage.getItem("token");
  useEffect(() => {
    if (!signed) return;
    const c = new AbortController();
    fail("");
    api
      .get("/orders/my-orders", { signal: c.signal })
      .then((r) => set(r.data))
      .catch(() => {
        if (!c.signal.aborted) fail("We couldn’t load your orders.");
      });
    return () => c.abort();
  }, [retry, signed]);
  useEffect(() => {
    open("");
    warn("");
    window.scrollTo(0, 0);
  }, [orderId]);
  const o = orderId
    ? orders?.find((x) => x._id === orderId || x.orderId === orderId)
    : orders?.[0];
  const a = o?.shippingAddress || {};
  async function confirm(e) {
    e.preventDefault();
    wait(true);
    warn("");
    try {
      if (modal === "Cancel order") {
        const reason = new FormData(e.currentTarget).get("reason").trim();
        if (!reason) throw Error("Please enter a reason.");
        const { data } = await api.put("/orders/cancel/" + o._id, { reason });
        set(orders.map((x) => (x._id === o._id ? data : x)));
      } else {
        await api.delete("/orders/" + o._id);
        set(orders.filter((x) => x._id !== o._id));
        navigate("/orders", { replace: true });
      }
      open("");
    } catch (e) {
      warn(e.response?.data?.message || e.message);
    } finally {
      wait(false);
    }
  }
  const matches = orders?.filter(
    (x) => filter === "All" || x.status === filter,
  );
  return (
    <>
      <Header />
      <main className="at kc-customer">
        <section className="at-intro">
          <div>
            <Link to="/account">Account</Link> /{" "}
            <Link to="/orders">My orders</Link>
          </div>
          <Link className="cf-link" to="/my-atelier">My enquiries &amp; drafts <ArrowRight className="inline" size={16}/></Link>
          <h1>{orderId ? "Track your order" : "My orders"}</h1>
          <p>Follow your pieces from the boutique to your door.</p>
        </section>
        <div className="at-gridwrap kc-customer-content cf-wrap">
          {!orderId && signed && <PendingEnquiries key={retry}/>}
          {!signed ? (
            <Link className="at-btn" to="/login">
              Sign in to view orders
            </Link>
          ) : error ? (
            <p role="alert">
              {error}{" "}
              <button className="cf-link" onClick={() => reload(retry + 1)}>
                Try again
              </button>
            </p>
          ) : !orders ? (
            <p role="status">Loading orders…</p>
          ) : !o ? (
            <div className="kc-customer-empty">
              {orderId ? (
                <>
                  <h2>Order not found</h2>
                  <Link to="/orders">All orders</Link>
                </>
              ) : (
                <>
                  <h2>No confirmed orders yet</h2>
                  <p>Confirmed orders will appear here.</p>
                  <Link className="at-btn" to="/products">
                    Explore collection
                  </Link>
                </>
              )}
            </div>
          ) : (
            <>
              <section className="cf-panel cf-hero">
                <div className="cf-bar">
                  <div>
                    <small>
                      {orderId ? "Order" : "Latest order"} · {date(o.confirmedAt || o.createdAt)}
                    </small>
                    <h2>{ref(o)}</h2>
                  </div>
                  <strong>{o.status}</strong>
                </div>
                <Progress order={o} />
              </section>
              <div className="cf-split">
                <section className="cf-panel">
                  <h2>Order summary</h2>
                  {o.items.map((i, j) => (
                    <div className="cf-item" key={j}>
                      <Photo src={i.img} alt={i.title} />
                      <div>
                        {i.title || i.productId}
                        {o.status==="Delivered" && <div><Link className="cf-link" to={o.custom||!i.productId?"/account#reviews":"/product/"+encodeURIComponent(i.productId)+"#reviews"}>Write a review</Link></div>}
                        <p>
                          {[i.size, i.colour, o.custom && i.title?.includes(" + ") ? "Combined quote" : "Qty " + i.quantity + (i.sellingUnit==="metre"?" m":""), i.stitching && "Stitching requested"]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <b>{money(i.price * i.quantity)}</b>
                    </div>
                  ))}
                  <div className="cf-bar">
                    <b>{o.status==="Pending"?"Estimated total":"Order total"}</b>
                    <b>{money(o.totalINR)}</b>
                  </div>
                  {o.paidPaise!=null && !["Pending","Cancelled"].includes(o.status) && <>
                    <div className="cf-bar"><span>Received</span><b>{money(o.paidPaise/100)}</b></div>
                    <div className="cf-bar"><span>Balance</span><b>{money((Math.round(o.totalINR*100)-o.paidPaise)/100)}</b></div>
                  </>}
                  <OrderInvoice order={o}/>
                  {o.customerNote && <p>{o.customerNote}</p>}
                  {o.cancelledReason && <p>{o.cancelledReason}</p>}
                </section>
                <aside className="cf-panel">
                  <h2>Delivery details</h2>
                  {o.neededBy && <p>Requested by {date(o.neededBy+"T12:00:00")}</p>}
                  {o.deliveryText && <p>{o.deliveryText}</p>}
                  <b>
                    {[a.firstName, a.lastName].filter(Boolean).join(" ") ||
                      o.customer?.name}
                  </b>
                  <p>
                    {[
                      a.addressLine1,
                      a.addressLine2,
                      a.city,
                      a.state,
                      a.postalCode,
                      a.country,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                  <p>{o.customer?.phone}</p>
                  <div className="cf-actions">
                    {!o.custom && !!o.items.length && (
                      <button className="at-btn" onClick={() => open("again")}>
                        Order again
                      </button>
                    )}
                    <WhatsAppOrderButton
                      className="at-btn line"
                      label="Ask about this order"
                      message={
                        "Hello Khan’s Couture, could you help me with order " +
                        ref(o) +
                        "?"
                      }
                    />
                    {!o.custom && !o.paidPaise && ["Pending","Ordered", "Processing", "Cancelled"].includes(
                      o.status,
                    ) && (
                      <button
                        className="cf-link"
                        onClick={() => {
                          warn("");
                          open(
                            o.status === "Cancelled"
                              ? "Hide cancelled order"
                              : "Cancel order",
                          );
                        }}
                      >
                        {o.status === "Cancelled"
                          ? "Hide cancelled order"
                          : "Cancel order"}
                      </button>
                    )}
                  </div>
                </aside>
              </div>
              {orderId ? (
                <Link className="cf-link" to="/orders">
                  ← All orders
                </Link>
              ) : (
                <section className="cf-panel">
                  <div className="cf-bar">
                    <h2>Order history</h2>
                    <select
                      aria-label="Filter orders"
                      value={filter}
                      onChange={(e) => choose(e.target.value)}
                    >
                      {["All", ...new Set(orders.map((x) => x.status))].map(
                        (s) => (
                          <option key={s}>{s}</option>
                        ),
                      )}
                    </select>
                  </div>
                  {matches.map((x) => (
                    <Link
                      className="cf-row"
                      key={x._id}
                      to={"/order-status/" + x._id}
                    >
                      <span>
                        {ref(x)}
                        <small>{date(x.confirmedAt || x.createdAt)}</small>
                      </span>
                      <span>{x.status}</span>
                      <b>{money(x.totalINR)}</b>
                      <span className="cf-link">Track order <ArrowRight className="inline" size={16}/></span>
                    </Link>
                  ))}
                </section>
              )}
              {modal === "again" ? (
                <Selection items={o.items} close={() => open("")} />
              ) : (
                modal && (
                  <Dialog title={modal} close={() => !busy && open("")}>
                    <h2>{modal}?</h2>
                    <form onSubmit={confirm}>
                      {modal === "Cancel order" ? (
                        <label>
                          Reason for cancellation
                          <textarea required name="reason" maxLength={300} />
                        </label>
                      ) : (
                        <p>
                          This hides the cancelled order from your account. The boutique retains its records.
                        </p>
                      )}
                      {problem && <p role="alert">{problem}</p>}
                      <button disabled={busy} className="at-btn">
                        {modal}
                      </button>
                    </form>
                  </Dialog>
                )
              )}
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
