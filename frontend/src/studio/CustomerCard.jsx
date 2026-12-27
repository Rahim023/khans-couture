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
  if(String(s).trim().startsWith("+")) return d;
  if(d.startsWith("00")) return d.slice(2);
  return d.length === 10 ? "91" + d : d;
};
export const masked = (s) => (s ? "•••• " + String(s).slice(-4) : "No phone");
function Payments({entries}) {
  if(!entries?.length) return null;
  return <details><summary>Payment history · {entries.length}</summary>
    {entries.map((p,i)=><div className="kc-payment-line" key={p.id || i}>
      <span>{date(p.at)} · {p.method?.toUpperCase()}</span>
      <strong>{p.status==="refunded" ? "Refund " : ""}{money(p.amount)}</strong>
    </div>)}
  </details>;
}
function History({ data }) {
  const { sales, jobs, online } = data;
  const totals = sales.reduce(
    (a, s) => ({ paid: a.paid + Number(s.paid), due: a.due + Number(s.due) }),
    { paid: 0, due: 0 },
  );
  const verified = sales.every((s) => s.paid != null && s.due != null);
  const pending = jobs
    .filter((j) => j.accepted && j.stage !== "cancelled")
    .reduce((a, j) => a + Math.max(0, j.quote - Number(j.paid)), 0);
  return (
    <>
      <div className="kc-totals">
        {[
          ["POS paid after refunds", verified ? totals.paid : null],
          ["POS balance", verified ? totals.due : null],
          ["Tailoring balance", pending],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{money(v)}</strong>
          </div>
        ))}
      </div>
      <details open={!!jobs.length}>
        <summary>Tailoring · {jobs.length}</summary>
        {jobs.map((j) => (
          <article key={j.reference}>
            <b>
              {j.reference} · {j.garment}
            </b>
            <small>
              {date(j.createdAt)} · {j.kind} · {stage(j.stage)}
            </small>
            {j.accepted && (
              <div>
                Received {money(j.paid)}{" "}
                {j.stage !== "cancelled" &&
                  " · Due " + money(j.quote - Number(j.paid))}
              </div>
            )}
            <Payments entries={j.payments}/>
            {j.measurements && (
              <details>
                <summary>Confirmed measurements</summary>
                <p>{j.measurements}</p>
              </details>
            )}
          </article>
        ))}
      </details>
      <details open={!!sales.length}>
        <summary>POS invoices · {sales.length}</summary>
        {sales.map((s) => (
          <article key={s.invoiceNumber}>
            <b>{s.invoiceNumber}</b> · {date(s.createdAt)} · {stage(s.status)}
            <div>
              Paid {money(s.paid)} · Due {money(s.due)}
            </div>
            <Payments entries={s.payments}/>
          </article>
        ))}
      </details>
      {!!online.length && (
        <details>
          <summary>Website orders · {online.length}</summary>
          {online.map((o, i) => (
            <article key={o.orderId || i}>
              {o.orderId} · {date(o.createdAt)} · {o.status} ·{" "}
              {format.format(o.totalINR)}
            </article>
          ))}
        </details>
      )}
    </>
  );
}
function Record({ c, request }) {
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
      <p>
        {c.phone} · {c.source}
        {c.email && " · " + c.email}
      </p>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Loading history…</p>}
      {data && (
        <>
          <History data={data} />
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
        </>
      )}
    </>
  );
}
export default function CustomerCard({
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
      className="kc-card"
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
          <Record c={c} request={request} />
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
            New enquiry
          </button>
        )}
      </footer>
    </dialog>
  );
}
