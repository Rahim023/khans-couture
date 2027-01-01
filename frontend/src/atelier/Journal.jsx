import {useMemberUpdates} from "../studio/DeskActivity";
import ReferenceGallery from "./ReferenceGallery";
import { SiteImage } from "../media/Media";
import React, { useState, useEffect, useRef } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  ChevronRight,
  X,
  RefreshCw,
  Scissors,
  Trash2,
  Flower2,
} from "lucide-react";
import { primaryImage } from "../storefront/catalogue";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { api } from "../services/api";
import { draft, versions, owner } from "./drafts";
import "./journal.css";

const money = (n) =>
  (n / 100).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });
const date = (v) =>
  new Date(v.length === 10 ? v + "T12:00:00" : v).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const label = (s) =>
  s.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
const milestones = [
  "Enquiry",
  "Consultation",
  "Quote",
  "In progress",
  "Ready",
  "Delivered",
];
const progress = {
  new_enquiry: 0,
  consultation: 1,
  quotation_sent: 2,
  advance_received: 3,
  measurements_confirmed: 3,
  fabric_preparation: 3,
  embroidery: 3,
  stitching: 3,
  quality_check: 3,
  ready_for_collection: 4,
  delivered: 5,
};
function Preview({ row, bridal }) {
  const [src, show] = useState("");
  const piece = row.design?.slice(7) || row.productId;
  const fallback = bridal
    ? "/kc/bridal.webp"
    : row.design
      ? "/kc/sketch.webp"
      : "/kc/embroidery.webp";
  useEffect(() => {
    let url;
    const controller = new AbortController(),
      signal = controller.signal;
    async function read() {
      if (row.key && row.files) {
        const saved = await draft(row.key);
        const file = saved?.images?.[0] || saved?.samples?.[0];
        if (signal.aborted) return;
        if (file instanceof Blob) {
          url = URL.createObjectURL(file);
          show(url);
          return;
        }
      }
      if (!piece || piece === "new" || piece === "." || piece === "..") return;
      const path = encodeURIComponent(piece);
      const { data } = await api
        .get("/products/" + path, { signal })
        .catch((err) => {
          if (err.response?.status === 404)
            return api.get("/signatures/" + path, { signal });
          throw err;
        });
      if (!signal.aborted) show(primaryImage(data.product || data));
    }
    read().catch(() => {});
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [piece, row.key, row.files]);
  if(!src)return <SiteImage slot={"draft-"+(bridal?"bridal":row.design?"sketch":"embroidery")} className="aj-image" src={fallback} loading="lazy" />;
  return (
    <img
      className="aj-image"
      src={src || fallback}
      alt=""
      loading="lazy"
      onError={() => show("")}
    />
  );
}
function Overlay({ close, title, children, compact = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      className={"aj-dialog" + (compact ? " aj-confirm" : "")}
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div>
        <button
          type="button"
          className="aj-close"
          onClick={close}
          aria-label="Close"
        >
          <X size={20} />
        </button>
        {children}
      </div>
    </dialog>
  );
}
const kindName = kind => ({ bridal:"Bridal", regular:"Custom", available:"Product", unavailable:"Special request" })[kind] || "Enquiry";
function Record({ row: r, open }) {
  const bridal = r.kind === "bridal";
  const index = ["available","unavailable"].includes(r.kind) ? null : progress[r.stage];
  const balance = r.quote - r.payments.reduce((n, x) => n + x.amount, 0);
  return (
    <article className="aj-version">
      <Preview row={r} bridal={bridal} />
      <div className="aj-design">
        <small>
          {kindName(r.kind)} · {r.reference}
        </small>
        <h3>{r.garment}</h3>
        <p>
          {date(r.created)} · {label(r.source)}
        </p>
        {r.quote != null && r.stage !== "cancelled" && (
          <p className="aj-balance">
            {r.confirmed || r.stage==="payment_received"
              ? balance > 0
                ? "Balance " + money(balance)
                : "Paid in full"
              : "Quote " + money(r.quote)}
          </p>
        )}
      </div>
      <div className="aj-stage">
        <span className={"aj-badge " + r.stage}>{label(r.stage)}</span>
        {index != null && (
          <div
            className="aj-steps"
            aria-label={
              milestones[index] +
              ", stage " +
              (index + 1) +
              " of " +
              milestones.length
            }
            role="img"
          >
            {milestones.map((step, i) => (
              <i key={step} className={i <= index ? "reached" : ""} />
            ))}
          </div>
        )}
      </div>
      <button className="aj-detail" onClick={open}>
        View details <ChevronRight size={16} />
      </button>
    </article>
  );
}
function Details({ row: r, close, refresh }) {
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  async function cancel(e) {
    e.preventDefault();
    if (busy) return;
    const reason = new FormData(e.currentTarget).get("reason").trim();
    if (!reason) return fail("Enter a reason.");
    setBusy(true);
    try {
      await api.put("/orders/cancel/" + r.requestId, { reason });
      close();
      refresh();
    } catch (err) {
      fail(err.response?.data?.message || "Refresh your enquiries before retrying.");
    } finally {
      setBusy(false);
    }
  }
  const paid = r.payments.reduce((n, x) => n + x.amount, 0);
  const pieces = r.pieces?.length ? r.pieces : [{title:r.garment}];
  const settled = r.confirmed || r.stage === "payment_received";
  return (
    <Overlay title="Enquiry details" close={close}>
      <header className="aj-receipt-head">
        <small>{kindName(r.kind)} · {r.reference}</small>
        <h2>Enquiry details</h2>
        <div>
          <span className={"aj-badge " + r.stage}>{label(r.stage)}</span>
          <span>Submitted {date(r.created)}</span>
        </div>
      </header>
      <div className="aj-pieces">
        {pieces.map((piece,i) => (
          <div className="aj-piece" key={i}>
            <div>
              <h3>{piece.title}</h3>
              {(piece.colour || piece.size) && <p>{[piece.colour,piece.size].filter(Boolean).join(" · ")}</p>}
              {piece.stitching && <span><Scissors size={14}/> Stitching requested</span>}
            </div>
            {piece.quantity != null && <b>{piece.sellingUnit==="metre" ? piece.quantity+" m" : "Qty "+piece.quantity}</b>}
          </div>
        ))}
        {r.quote != null && (
          <dl>
            <div><dt>{settled ? "Total" : "Quote"}</dt><dd>{money(r.quote)}</dd></div>
            {settled && <>
              <div><dt>Received</dt><dd>{money(paid)}</dd></div>
              <div><dt>Balance</dt><dd>{r.stage === "cancelled" ? "—" : money(r.quote - paid)}</dd></div>
            </>}
          </dl>
        )}
      </div>
      {r.fitting && <p>Fitting · {date(r.fitting)}</p>}
      {r.promised && <p>Delivery · {date(r.promised)}</p>}
      <ReferenceGallery reference={r.reference} photos={r.photos}/>
      <h3>Status history</h3>
      <ol>
        {r.history.map(({ at, stage }, i) => (
          <li key={i}>
            <span>{stage==="new_enquiry" ? "Enquiry submitted" : label(stage)}</span>
            <time dateTime={at}>{date(at)}</time>
          </li>
        ))}
      </ol>
      {!!r.deferred?.length && <p>Kept for later · {r.deferred.join(", ")}</p>}
      {r.parentEnquiry && <p>Continued from {r.parentEnquiry}</p>}
      {r.neededBy && <p>Needed by {r.neededBy}</p>}
      <h3>Payments</h3>
      {r.payments.length ? (
        r.payments.map(({ at, method, amount }, i) => (
          <div className="aj-payment" key={i}>
            <span>
              {date(at)} · {method}
            </span>
            <strong>{money(amount)}</strong>
          </div>
        ))
      ) : (
        <p className="aj-empty-payment">No payments recorded.</p>
      )}
      {r.requestId && !r.payments.length && !r.confirmed && r.stage !== "cancelled" && (
        <details>
          <summary>Cancel enquiry</summary>
          <form onSubmit={cancel}>
            <label>Reason <input name="reason" maxLength={300} required /></label>
            {error && <p role="alert">{error}</p>}
            <button disabled={busy} className="aj-primary">Confirm cancellation</button>
          </form>
        </details>
      )}
      {r.confirmed && (
        <Link className="aj-primary" to={"/order-status/" + (r.orderId || r.reference)}>
          View order <ArrowRight size={16} />
        </Link>
      )}
    </Overlay>
  );
}
function Version({ row: r, remove }) {
  const bridal = r.design.startsWith("bridal-"),
    piece = r.design.slice(7);
  const params = new URLSearchParams({ draft: r.id });
  if (piece !== "new") params.set("piece", piece);
  return (
    <li className="aj-version">
      <Preview row={r} bridal={bridal} />
      <div className="aj-design">
        <small>
          {bridal ? "Bridal" : "Custom"} ·{" "}
          {bridal
            ? r.step
              ? "Review"
              : "Consultation"
            : [
                "Details",
                "Design",
                "Fabric",
                "Colour",
                "Measurements",
                "Review",
              ][r.step]}
        </small>
        <h3>{r.title || "Untitled design"}</h3>
        <p>
          {r.at
            ? "Saved " +
              date(r.at) +
              " at " +
              new Date(r.at).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })
            : "Earlier draft"}
          {r.files > 0 &&
            " · " + r.files + " attachment" + (r.files === 1 ? "" : "s")}
        </p>
      </div>
      <div className="aj-stage">
        <span>
          Step {bridal ? (r.step ? 2 : 1) : r.step + 1} of {bridal ? 2 : 6}
        </span>
        <progress
          value={bridal ? (r.step ? 2 : 1) : r.step + 1}
          max={bridal ? 2 : 6}
          aria-label="Draft step"
        />
      </div>
      <div className="aj-actions">
        <Link
          className="aj-primary"
          to={(bridal ? "/bridal-enquiry?" : "/custom-order?") + params}
        >
          Resume <ArrowRight size={16} />
        </Link>
        <button
          aria-label={"Delete draft " + (r.title || "Untitled design")}
          onClick={() => remove(r)}
        >
          <Trash2 size={17} />
        </button>
      </div>
    </li>
  );
}
export default function Journal() {
  const [params] = useSearchParams(),
    view = params.get("view") || "enquiries";
  const [deleting, ask] = useState(null),
    [selected, inspect] = useState(() => params.get("reference")),
    [busy, lock] = useState(false);
  const [expanded, expand] = useState(view === "drafts");
  const [items, set] = useState([]),
    [saved, keep] = useState([]),
    [error, fail] = useState(""),
    [issue, warn] = useState(""),
    [pending, wait] = useState(false),
    [refresh, reload] = useState(0);
  const current = items.find((r) => r.reference === selected);
  const account = owner(),
    signed = account !== "guest";
  useEffect(() => {
    const reset = () => {
      if (owner() !== account) window.location.reload();
    };
    window.addEventListener("storage", reset);
    window.addEventListener("kc-session", reset);
    return () => {
      window.removeEventListener("storage", reset);
      window.removeEventListener("kc-session", reset);
    };
  }, [account]);
  useEffect(() => {
    const controller = new AbortController(),
      signal = controller.signal;
    warn("");
    fail("");
    versions()
      .then((rows) => {
        if (!signal.aborted) keep(rows);
      })
      .catch(() => {
        if (!signal.aborted) warn("Allow browser storage to access drafts.");
      });
    if (signed) {
      wait(true);
      api
        .get("/enquiries/mine", { signal })
        .then(({ data }) => {
          if (!signal.aborted) set(data);
        })
        .catch((e) => {
          if (!signal.aborted)
            fail(
              e.response?.status === 401
                ? "Sign in again to see your records."
                : "Unable to load your records. Please refresh.",
            );
        })
        .finally(() => {
          if (!signal.aborted) wait(false);
        });
    }
    const update = () => reload((v) => v + 1);
    window.addEventListener("focus", update);
    return () => {
      controller.abort();
      window.removeEventListener("focus", update);
    };
  }, [refresh, signed, account]);
  useMemberUpdates("enquiries");
  useEffect(()=>{
    const refresh=()=>reload(n=>n+1);
    window.addEventListener("kc-member-update",refresh);
    return ()=>window.removeEventListener("kc-member-update",refresh);
  },[]);
  async function remove(row) {
    if (busy) return;
    lock(true);
    try {
      await draft(row.key, "delete");
      keep((a) => a.filter((x) => x.key !== row.key));
    } catch {
      warn("Unable to delete. Please try again.");
    } finally {
      lock(false);
      ask(null);
    }
  }
  if (view === "orders") return <Navigate to="/orders" replace />;
  return (
    <>
      <Header />
      <main className="aj">
        <div className="aj-head">
          <div>
            <small>Khan’s Couture　 /　 Made to measure</small>
            <h1>My enquiries</h1>
          </div>
          <div className="aj-actions">
            <Link className="aj-primary" to="/custom-order">
              <Scissors size={17} />
              Custom design
            </Link>
            <Link to="/bridal-enquiry">
              <Flower2 size={18} />
              Bridal consultation
            </Link>
          </div>
        </div>
        <section aria-labelledby="saved-designs">
          <div className="aj-line">
            <h2 id="saved-designs">
              Saved drafts <b>{saved.length}</b>
            </h2>
            <span className="aj-local">On this device</span>
          </div>
          {issue && <p role="alert">{issue}</p>}
          {saved.length ? (
            <>
              <ul>
                {(expanded ? saved : saved.slice(0, 3)).map((r) => (
                  <Version key={r.id} row={r} remove={ask} />
                ))}
              </ul>
              {saved.length > 3 && (
                <button
                  className="aj-more"
                  onClick={() => expand(!expanded)}
                  aria-expanded={expanded}
                >
                  {expanded
                    ? "Show fewer drafts"
                    : "Show all " + saved.length + " drafts"}
                </button>
              )}
            </>
          ) : (
            !issue && (
              <p>
                Choose “Save &amp; continue later” on a custom or bridal enquiry
                to keep a draft here.
              </p>
            )
          )}
        </section>
        <section aria-labelledby="sent-enquiries">
          <div className="aj-line">
            <h2 id="sent-enquiries">
              Submitted enquiries <b>{items.length}</b>
            </h2>
            {signed && (
              <button
                aria-label="Refresh enquiries"
                disabled={pending}
                onClick={() => reload((v) => v + 1)}
              >
                <RefreshCw size={17} />
              </button>
            )}
          </div>
          {!signed || error ? (
            <p>
              {error || "Sign in to track your enquiries."}{" "}
              <Link to="/login">
                Sign in <ArrowRight size={15} />
              </Link>
            </p>
          ) : pending && !items.length ? (
            <p role="status">Updating enquiries…</p>
          ) : items.length ? (
            <div className="aj-records">
              {items.map((r) => (
                <Record
                  key={r.reference}
                  row={r}
                  open={() => inspect(r.reference)}
                />
              ))}
            </div>
          ) : (
            <p>
              Your submitted enquiries and their status updates will appear
              here.
            </p>
          )}
        </section>
        <Link className="aj-orders" to="/orders">
          View my orders <ArrowRight size={16} />
        </Link>
        {current && <Details row={current} refresh={() => reload(v=>v+1)} close={() => inspect(null)} />}
        {deleting && (
          <Overlay
            title="Delete draft"
            compact
            close={() => {
              if (!busy) ask(null);
            }}
          >
            <small>Saved drafts</small>
            <h2>Delete this version?</h2>
            <p>
              This removes “{deleting.title || "Untitled design"}” and its
              reference files from this browser. Other versions and submitted
              enquiries stay saved.
            </p>
            <div className="aj-actions">
              <button disabled={busy} onClick={() => ask(null)}>
                Keep draft
              </button>
              <button
                disabled={busy}
                className="aj-primary"
                onClick={() => remove(deleting)}
              >
                Delete version
              </button>
            </div>
          </Overlay>
        )}
      </main>
      <Footer />
    </>
  );
}
