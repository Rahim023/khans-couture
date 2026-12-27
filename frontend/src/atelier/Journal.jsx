import React, { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, RefreshCw, Scissors } from "lucide-react";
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
      <h2>{r.garment}</h2>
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
          View order <ArrowUpRight size={16} />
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
    <article>
      <small>
        {bridal ? "Bridal" : "Custom"} · Saved {date(r.at)} at{" "}
        {new Date(r.at).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })}
      </small>
      <h2>{r.title || "Untitled design"}</h2>
      <p>
        {bridal
          ? r.step
            ? "Review"
            : "Consultation"
          : ["Details", "Design", "Fabric", "Colour", "Measurements", "Review"][
              r.step
            ]}{" "}
        · {r.files} reference files
      </p>
      <progress
        value={bridal ? (r.step ? 6 : 3) : r.step + 1}
        max="6"
        aria-label="Design progress"
      />
      <div className="aj-line">
        <Link to={(bridal ? "/bridal-enquiry?" : "/custom-order?") + params}>
          Resume this version <ArrowUpRight size={16} />
        </Link>
        <button onClick={() => remove(r)}>Delete</button>
      </div>
    </article>
  );
}
export default function Journal() {
  const [params, setParams] = useSearchParams(),
    view = params.get("view") || "enquiries";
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
      .catch(() => warn("Allow browser storage to access drafts."));
    if (signed) {
      wait(true);
      api
        .get("/enquiries/mine", { signal })
        .then(({ data }) => set(data))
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
  const groups = {
    enquiries: items,
    orders: items.filter((r) => r.confirmed),
    drafts: saved,
  };
  const tab = Object.hasOwn(groups, view) ? view : "enquiries",
    local = tab === "drafts";
  return (
    <>
      <Header />
      <main className="aj">
        <div className="aj-cover">
          <small>Khan’s Couture　 /　 Made to measure</small>
          <h1>My atelier</h1>
          <div>
            <Link to="/custom-order">New custom design ↗</Link>
            <Link to="/bridal-enquiry">Bridal consultation ↗</Link>
          </div>
        </div>
        <nav>
          {Object.entries(groups).map(([key, v]) => (
            <button
              key={key}
              aria-pressed={key === tab}
              onClick={() => setParams({ view: key })}
            >
              {label(key)} <b>{v.length}</b>
            </button>
          ))}
          <button
            aria-label="Refresh records"
            onClick={() => reload((v) => v + 1)}
          >
            <RefreshCw size={17} />
          </button>
        </nav>
        <div className="aj-line">
          <p>
            {local
              ? "Private saves on this browser. Each save creates a new version."
              : tab === "orders"
                ? "Confirmed custom and bridal orders."
                : "Your enquiries, including those confirmed as orders."}
          </p>
          <Link to="/orders">All orders ↗</Link>
        </div>
        {local && issue ? (
          <p role="alert">{issue}</p>
        ) : !local && (!signed || error) ? (
          <p role="alert">
            {error || "Sign in to track your requests."}{" "}
            <Link to="/login">Sign in →</Link>
          </p>
        ) : !local && pending ? (
          <p role="status">Updating your records…</p>
        ) : !groups[tab].length ? (
          <article>
            <Scissors />
            <h2>No {tab} yet</h2>
            <Link to="/custom-order">Begin your design →</Link>
          </article>
        ) : (
          <section>
            {groups[tab].map((r) =>
              local ? (
                <Version key={r.id} row={r} remove={remove} />
              ) : (
                <Record key={r.reference} row={r} />
              ),
            )}
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}
