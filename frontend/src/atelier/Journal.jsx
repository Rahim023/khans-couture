import React, { useState, useEffect } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Bookmark,
  RefreshCw,
  Scissors,
  Trash2,
  Flower2,
  ClipboardList,
} from "lucide-react";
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
function Record({ row: r }) {
  const paid = r.payments.reduce((n, x) => n + x.amount, 0);
  return (
    <article>
      <div className="aj-line">
        <small>
          {r.kind === "bridal" ? "Bridal" : "Custom"} · {r.reference}
        </small>
        <span>{label(r.stage)}</span>
      </div>
      <h3>{r.garment}</h3>
      <p>
        {date(r.created)} · {label(r.source)}{" "}
        {r.promised && " · Delivery " + date(r.promised)}{" "}
        {r.fitting && " · Fitting " + date(r.fitting)}
      </p>
      {r.quote != null && (
        <dl>
          <div>
            <dt>{r.confirmed ? "Total" : "Quote"}</dt>
            <dd>{money(r.quote)}</dd>
          </div>
          {r.confirmed && (
            <>
              <div>
                <dt>Received</dt>
                <dd>{money(paid)}</dd>
              </div>
              <div>
                <dt>Balance</dt>
                <dd>{r.stage === "cancelled" ? "—" : money(r.quote - paid)}</dd>
              </div>
            </>
          )}
        </dl>
      )}
      <details>
        <summary>Status & payment history</summary>
        {r.history.map((x, i) => (
          <p key={i}>
            {date(x.at)}　·　{label(x.stage)}
          </p>
        ))}
        {r.payments.map((x, i) => (
          <p key={i}>
            {date(x.at)}　·　{money(x.amount)} via {x.method}
          </p>
        ))}
      </details>
      {r.confirmed && (
        <Link to={"/order-status/" + r.reference}>
          View order <ArrowRight size={16} />
        </Link>
      )}
    </article>
  );
}
function Version({ row: r, remove }) {
  const bridal = r.design.startsWith("bridal-"),
    piece = r.design.slice(7);
  const params = new URLSearchParams({ draft: r.id });
  if (piece !== "new") params.set("piece", piece);
  return (
    <li className="aj-version">
      <div className="aj-symbol">{bridal ? <Flower2 /> : <Scissors />}</div>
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
  const [expanded, expand] = useState(view === "drafts");
  const [items, set] = useState([]),
    [saved, keep] = useState([]),
    [error, fail] = useState(""),
    [issue, warn] = useState(""),
    [pending, wait] = useState(false),
    [refresh, reload] = useState(0);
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
  async function remove(row) {
    if (
      !window.confirm(
        "Delete only this saved version and its reference files from this browser?",
      )
    )
      return;
    try {
      await draft(row.key, "delete");
      keep((a) => a.filter((x) => x.key !== row.key));
    } catch {
      warn("Unable to delete. Please try again.");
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
              <Bookmark />
              Saved drafts <b>{saved.length}</b>
            </h2>
          </div>
          {issue && <p role="alert">{issue}</p>}
          {saved.length ? (
            <>
              <p>Continue a version saved in this browser.</p>
              <ul>
                {(expanded ? saved : saved.slice(0, 3)).map((r) => (
                  <Version key={r.id} row={r} remove={remove} />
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
              <ClipboardList />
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
          ) : pending ? (
            <p role="status">Updating enquiries…</p>
          ) : items.length ? (
            <div className="aj-records">
              {items.map((r) => (
                <Record key={r.reference} row={r} />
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
      </main>
      <Footer />
    </>
  );
}
