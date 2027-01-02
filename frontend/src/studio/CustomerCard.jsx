import React, { useEffect, useRef, useState } from "react";
import { X, LockKeyhole, UserRound, MessageCircle } from "lucide-react";
import "./customerCard.css";

const format = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});
const money = (p) =>
  p == null ? "Unverified" : format.format(Number(p) / 100);
const date = (s) =>
  new Date(s).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
const stage = (s) => s?.replaceAll("_", " ");
export const phoneId = (s) => {
  const d = String(s || "").replace(/\D/g, "");
  if (String(s).trim().startsWith("+")) return d;
  if (d.startsWith("00")) return d.slice(2);
  return d.length === 10 ? "91" + d : d;
};
export const masked = (s) => (s ? "•••• " + String(s).slice(-4) : "No phone");
function Payments({ entries }) {
  if (!entries?.length) return null;
  return (
    <details>
      <summary>Payment history · {entries.length}</summary>
      {entries.map((p, i) => (
        <div className="kc-payment-line" key={p.id || i}>
          <span>
            {date(p.at)} · {p.method?.toUpperCase()}
          </span>
          <strong>
            {p.status === "refunded" ? "Refund " : ""}
            {money(p.amount)}
          </strong>
        </div>
      ))}
    </details>
  );
}
function History({ data, tab, choose, go }) {
  const { jobs, sales, online, notes } = data;
  const groups = {
    Tailoring: jobs.map((j) => ({
      id: j.orderId || j.reference,
      name: j.garment,
      when: j.createdAt,
      status: stage(j.stage),
      paid: Number(j.paid),
      total: j.quote,
      due:
        j.accepted && j.stage !== "cancelled" ? j.quote - Number(j.paid) : null,
      measurements: j.measurements,
      payments: j.payments,
      action: () => go(j.orderId ? "orders" : "enquiries", { id: j.id }),
    })),
    Showroom: sales.map((s) => ({
      id: s.invoiceNumber,
      name: "Sales invoice",
      when: s.createdAt,
      status: stage(s.status),
      paid: s.paid == null ? null : Number(s.paid),
      due: s.due == null ? null : Number(s.due),
      total:
        s.paid == null || s.due == null ? null : Number(s.paid) + Number(s.due),
      payments: s.payments,
      action: () => go("sales", { id: s.id }),
    })),
    Website: online.map((o) => ({
      id: o.orderId || o.enquiryId,
      name: o.status === "Pending" || !o.orderId ? "Website enquiry" : "Website order",
      when: o.createdAt,
      status: o.paymentRecorded?"Payment received":o.consulting?"Consultation":o.status,
      paid: o.paidPaise,
      total: Math.round(o.totalINR * 100),
      due:
        o.paidPaise == null || ["Pending", "Cancelled"].includes(o.status)
          ? null
          : Math.round(o.totalINR * 100) - o.paidPaise,
      payments: o.payments,
      action: () => go(o.status === "Pending" || !o.orderId ? "enquiries" : "orders", { number: o.orderId || o.enquiryId }),
    })),
  };
  const sum = (rows, key) => rows.reduce((n, x) => n + Number(x[key] || 0), 0);
  const visible =
    tab ||
    (jobs.length
      ? "Tailoring"
      : sales.length
        ? "Showroom"
        : online.length
          ? "Website"
          : "Tailoring");
  const channels = Object.keys(groups);
  const known = Object.values(groups)
    .flat()
    .filter(
      (x) => x.status?.toLowerCase() !== "cancelled" && x.status !== "Pending",
    );
  const incomplete = known.some((r) => r.paid == null);
  return (
    <>
      <div className="cr-money">
        {channels.map((k) => (
          <div key={k}>
            <small>{k} received</small>
            <strong>
              {money(
                sum(
                  groups[k].filter(
                    (r) => r.status?.toLowerCase() !== "cancelled",
                  ),
                  "paid",
                ),
              )}
            </strong>
          </div>
        ))}
        <div>
          <small>Outstanding</small>
          <strong>{money(sum(known, "due"))}</strong>
        </div>
      </div>
      {incomplete && (
        <small>
          Totals include recorded payments only. Some older balances are
          unavailable.
        </small>
      )}
      <nav aria-label="Customer history">
        {[...channels, "Private notes"].map((k) => (
          <button
            type="button"
            key={k}
            aria-pressed={visible === k}
            onClick={() => choose(k)}
          >
            {k}
            <b>{(groups[k] || notes).length}</b>
          </button>
        ))}
      </nav>
      {groups[visible]?.length === 0 && (
        <p className="cr-empty">No {visible.toLowerCase()} records yet.</p>
      )}
      {groups[visible]?.map((x) => (
        <article className="cr-entry" key={x.id}>
          <div className="cr-title">
            <div>
              <b>{x.name}</b>
              <small>
                {x.id} · {date(x.when)}
              </small>
            </div>
            <span>{x.status}</span>
          </div>
          <div className="cr-values">
            {[
              ["Total", x.total],
              ["Paid", x.paid],
              ["Balance", x.due],
            ].map(([k, n]) => (
              <div key={k}>
                <small>{k}</small>
                {n == null ? "—" : money(n)}
              </div>
            ))}
          </div>
          <Payments entries={x.payments} />
          {x.measurements && (
            <details>
              <summary>Measurements</summary>
              <p>{x.measurements}</p>
            </details>
          )}
          {go && (
            <button className="cr-link" onClick={x.action}>
              Open{" "}
              {visible === "Showroom"
                ? "invoice"
                : visible === "Tailoring"
                  ? "enquiry"
                  : "order"}{" "}
              ↗
            </button>
          )}
        </article>
      ))}
    </>
  );
}
function Record({ c, request, go }) {
  const [tab, choose] = useState("");
  const path = "/atelier/customers/" + encodeURIComponent(c.key);
  const [data, show] = useState(null),
    [error, fail] = useState(""),
    [note, write] = useState(""),
    [busy, saving] = useState(false);
  const token = useRef(null);
  useEffect(() => {
    let active = true;
    request(path + "/profile", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (active) show(d);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [path, request]);
  async function append(e) {
    e.preventDefault();
    if (busy || !note.trim()) return;
    saving(true);
    fail("");
    try {
      token.current ??= crypto.randomUUID();
      const entry = await request(path + "/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: token.current, note }),
      }).then((r) => r.json());
      show({
        ...data,
        notes: [entry, ...data.notes.filter((n) => n._id !== entry._id)],
      });
      write("");
      token.current = null;
    } catch (e) {
      fail(e.message);
    } finally {
      saving(false);
    }
  }
  return (
    <>
      <div className="cr-contact">
        <b>{c.showroom ? "Website + Showroom" : c.source}</b>
        <span>{c.phone}</span>
        {c.email && <span>{c.email}</span>}
      </div>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Loading history…</p>}
      {data && (
        <>
          <History {...{ data, tab, choose, go }} />
          <div hidden={tab !== "Private notes"}>
            <form onSubmit={append}>
              <h4>
                <LockKeyhole size={16} /> Private notes
              </h4>
              <label>
                Service preferences or next steps
                <textarea
                  rows="2"
                  maxLength={600}
                  value={note}
                  disabled={busy}
                  placeholder="Avoid payment details and identity documents"
                  onChange={(e) => {
                    write(e.target.value);
                    token.current = null;
                  }}
                />
              </label>
              <button type="submit" disabled={busy || !note.trim()}>
                Add note
              </button>
            </form>
            <div aria-live="polite">
              {data.notes.map((n) => (
                <article key={n._id}>
                  <small>
                    {date(n.createdAt)} · Admin {n.actor.slice(-5)}
                  </small>
                  {n.note}
                </article>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}
export default function CustomerCard({
  go,
  item,
  people,
  request,
  close,
  save,
  error,
  busy,
  open,
}) {
  const d = useRef(null),
    c = item.person,
    l = item.lead;
  const [choice, select] = useState(""),
    [ok, confirm] = useState(false);
  const matches = l
    ? people.filter((p) => phoneId(p.phone) === phoneId(l.phone))
    : [];
  useEffect(() => {
    const dialog = d.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={d}
      className={l ? "kc-card" : "kc-card cr-profile"}
      aria-label={l ? "Review enquiry" : "Customer record"}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <div>
          <small>{l ? "Review enquiry" : "Customer record"}</small>
          <h3>{(l || c).name}</h3>
          <small>{l?.reference || c?.customerId}</small>
        </div>
        <button disabled={busy} aria-label="Close" onClick={close}>
          <X />
        </button>
      </header>
      <div className="st-body">
        {l ? (
          <>
            <h4>
              {l.garment} · {l.kind}
            </h4>
            <p>
              {l.phone} · {l.source}
            </p>
            {l.consent ? (
              <a
                className="st-link"
                target="_blank"
                rel="noreferrer"
                href={
                  "https://wa.me/" +
                  phoneId(l.phone) +
                  "?text=" +
                  encodeURIComponent(
                    "Hello, this is Khan’s Couture following up on enquiry " +
                      l.reference +
                      ". Is this a convenient time to talk?",
                  )
                }
              >
                <MessageCircle size={15} /> Prepare follow-up
              </a>
            ) : (
              <p>Follow-up permission not given</p>
            )}
            <p>
              {matches.length
                ? "A phone match is only a suggestion. Check who placed this request."
                : "No matching account found. Register only after confirming their details."}
            </p>
            <label>
              Customer
              <select
                aria-label="Customer"
                value={choice}
                onChange={(e) => {
                  select(e.target.value);
                  confirm(false);
                }}
              >
                <option value="">Choose a record</option>
                {matches.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.name} · {m.customerId} · {m.source}
                  </option>
                ))}
                {!matches.length && (
                  <option value="new">Register {l.name} without a login</option>
                )}
              </select>
            </label>
            <label className="st-check">
              <input
                type="checkbox"
                checked={ok}
                onChange={(e) => confirm(e.target.checked)}
              />
              I verified the customer's identity and permission to keep this
              record.
            </label>
            <p>
              Only {l.reference} will be linked. Other enquiries stay separate.
            </p>
          </>
        ) : (
          <Record c={c} request={request} go={go} />
        )}
      </div>
      <footer>
        {error && <p role="alert">{error}</p>}
        {l ? (
          <button
            className="st-main"
            disabled={!choice || !ok || busy}
            onClick={() =>
              save("/leads/" + l.id + "/link", {
                version: l.version,
                customerKey: choice,
                confirmed: true,
              })
            }
          >
            {choice === "new" ? "Register and link" : "Link enquiry"}
          </button>
        ) : (
          <button className="st-main" onClick={() => open({ person: c })}>
            <UserRound size={16} />
            New showroom order
          </button>
        )}
      </footer>
    </dialog>
  );
}
