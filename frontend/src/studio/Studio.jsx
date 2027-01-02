import MoreGarments, {extraGarments,garmentTitle} from "../atelier/MoreGarments";
import ReferenceGallery from "../atelier/ReferenceGallery";
import { DirectoryRow, RecordActions } from "./DirectoryRow";
import CustomerCard, { masked, phoneId } from "./CustomerCard";
import OrderInvoice from "../components/OrderInvoice";
import React, { useState, useEffect, useRef } from "react";
import { X, Plus, RefreshCw, ArrowUpRight, Search } from "lucide-react";
import "./studio.css";
const stages = [
  "new_enquiry",
  "consultation",
  "quotation_sent",
  "advance_received",
  "measurements_confirmed",
  "fabric_preparation",
  "embroidery",
  "stitching",
  "quality_check",
  "ready_for_collection",
  "delivered",
  "cancelled",
];
const label = (s) =>
  s.charAt(0).toUpperCase() + s.slice(1).replaceAll("_", " ");
const date = (s) =>
  s
    ? new Date(s).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      })
    : "—";
const number = phoneId;
const money = (n) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    n / 100,
  );
const paid = (r) => r.work.payments.reduce((a, p) => a + p.amount, 0);
const active = (r) => !["cancelled", "delivered"].includes(r.work.stage);
const display = (c) =>
  [c.name, c.customerId, c.phone].filter(Boolean).join(" · ");
function Field({ title, v, set, k = title, options, ...rest }) {
  const props = {
    ...rest,
    value: v[k] ?? "",
    onChange: (e) => set({ ...v, [k]: e.target.value }),
  };
  return (
    <label>
      {title}
      {options ? (
        <select {...props}>
          {options.map((o) => (
            <option key={o} value={o}>
              {label(o)}
            </option>
          ))}
        </select>
      ) : rest.rows ? (
        <textarea {...props} />
      ) : (
        <input {...props} />
      )}
    </label>
  );
}
function Check({ v, set, k, children, disabled }) {
  return (
    <label className="st-check">
      <input
        type="checkbox"
        disabled={disabled}
        checked={!!v[k]}
        onChange={(e) => set({ ...v, [k]: e.target.checked })}
      />
      {children}
    </label>
  );
}
export function Editor({ open, item, people, jobs, save, close, busy, error }) {
  const ref = useRef(),
    r = item.job,
    c = item.person,
    w = r?.work;
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  const [v, set] = useState(() =>
    r
      ? {
          ...w,
          version: r.version,
          quote: w.quote ? w.quote / 100 + "" : "",
          followUp: r.followUp,
          method: "UPI",
        }
      : {
          kind: "regular",
          method: "UPI",
          key: crypto.randomUUID(),
          customerKey: c?.key || "",
        },
  );
  const f = (title, k = title, props = {}) => (
    <Field {...{ title, k, v, set }} {...props} />
  );
  const check = (k, text, disabled) => (
    <Check {...{ k, v, set, disabled }}>{text}</Check>
  );
  const day = { type: "date" },
    price = { type: "number", min: 0, step: "0.01" };
  const candidates = r
    ? people.filter((p) => number(p.phone) === number(r.phone))
    : [];
  const [additions,setAdditions]=useState({});
  const [search, query] = useState("");
  const chosen = people.find((p) => p.key === v.customerKey);
  const previous = jobs.filter(
    (j) =>
      j.customerId &&
      j.customerId === (r?.customerId || chosen?.id) &&
      j.id !== r?.id,
  );
  const duplicate =
    item.walk &&
    v.phone &&
    people.find((p) => phoneId(v.phone) === phoneId(p.phone));
  const heading = item.walk
    ? "Register a visitor"
    : r
      ? (w.orderId ? w.orderId + " · " : "") +
        r.reference +
        " · " +
        label(r.kind)
      : "New showroom order";
  function submit(e) {
    e.preventDefault();
    if (duplicate) return;
    if (item.walk)
      return save("/customers", {
        name: v.name,
        phone: v.phone,
        email: v.email,
      });
    if (r) {
      const changes = { ...v };
      if(!w.invoice && extraGarments(additions).length)changes.addItems=extraGarments(additions);
      delete changes.history;
      delete changes.payments;
      return save("/enquiries/" + r.id, changes, "PATCH");
    }
    if (!chosen && v.customerKey !== "new") return;
    const {
      key,
      kind,
      customerKey,
      consent,
      name,
      phone,
      email,
      quote,
      payment,
      received,
      method,
      assigned,
      ...details
    } = v;
    if (kind === "regular")
      for (const k of [
        "Wedding date",
        "Wedding city",
        "Function",
        "Preferred fitting date",
      ])
        delete details[k];
    save("/showroom-orders", {
      name,
      phone,
      email,
      quote,
      payment,
      received,
      method,
      assigned,
      key,
      kind,
      customerKey,
      consent,
      details: {
        ...details,
      },
    });
  }
  return (
    <dialog
      ref={ref}
      aria-label={heading}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <header>
          <h3>{heading}</h3>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={close}
          >
            <X />
          </button>
        </header>
        <div className="st-body">
          {item.walk ? (
            <>
              <p>
                No login or purchase required. Ask permission to keep these
                details. Include the country code for international numbers.
              </p>
              <div className="st-pair">
                {f("Full name", "name", { required: true, maxLength: 100 })}
                {f("Mobile number", "phone", { type: "tel", required: true })}
                {f("Email (optional)", "email", {
                  type: "email",
                  maxLength: 254,
                })}
              </div>
              {duplicate && (
                <p className="kc-notice" role="status">
                  Number already registered. Check the identity before using
                  this record.
                  <button
                    type="button"
                    onClick={() => open({ profile: true, person: duplicate })}
                  >
                    View {duplicate.name} · {duplicate.customerId}
                  </button>
                </p>
              )}
            </>
          ) : !r ? (
            <>
              <label>
                Find a customer
                <input
                  type="search"
                  placeholder="Name, ID or phone"
                  value={search}
                  onChange={(e) => query(e.target.value)}
                />
              </label>
              <label>
                Customer
                <select
                  required
                  value={v.customerKey}
                  onChange={(e) => set({ ...v, customerKey: e.target.value })}
                >
                  <option value="">Choose a customer</option>
                  <option value="new">+ Register a new customer</option>
                  {people
                    .filter(
                      (p) =>
                        p === chosen ||
                        display(p).toLowerCase().includes(search.toLowerCase()),
                    )
                    .map((p) => (
                      <option key={p.key} value={p.key}>
                        {display(p)}
                      </option>
                    ))}
                </select>
              </label>
              {v.customerKey === "new" && (
                <div className="st-pair">
                  {f("Full name", "name", { required: true, maxLength: 100 })}
                  {f("Mobile with country code", "phone", {
                    type: "tel",
                    required: true,
                  })}
                  {f("Email (optional)", "email", { type: "email" })}
                </div>
              )}
              <div className="st-pair">
                {f("Order type", "kind", { options: ["regular", "bridal"] })}
                {f("Garment", "Garment", { required: true })}
                <MoreGarments values={v} set={set}/>
                {f("Needed by", "Needed by", {
                  ...day,
                  required: true,
                })}
                {f("Fabric")}
                {f("Notebook reference")}
                {f("Assigned to", "assigned")}
                {f("Agreed price (₹)", "quote", {
                  ...price,
                  min: 0.01,
                  required: true,
                })}
                {f("Received (₹)", "payment", {
                  ...price,
                  min: 0.01,
                  max: v.quote,
                  required: true,
                })}
                {f("Payment method", "method", {
                  options: ["UPI", "Cash", "Card"],
                })}
                {v.kind === "bridal" && (
                  <>
                    {f("Wedding date", "Wedding date", {
                      ...day,
                      required: true,
                    })}
                    {f("Wedding city")}
                    {f("Function")}
                    {f("Preferred fitting date", "Preferred fitting date", day)}
                  </>
                )}
              </div>
              {f("Special instructions", "Special instructions", {
                rows: 3,
                maxLength: 600,
              })}
              {check(
                "received",
                "Payment received and order approved by customer",
              )}
              {check(
                "consent",
                "Customer agreed to follow-up by WhatsApp or phone",
              )}
              {!!previous.length && (
                <p>{previous.length} earlier requests on file.</p>
              )}
            </>
          ) : (
            <>
              <h4>
                {r.contact} · {r.phone}
              </h4>
              <p>
                {r.customerCode || "Unlinked contact"} · {label(r.source)} ·{" "}
                {date(r.createdAt)}
              </p>
              <ReferenceGallery
                admin
                reference={r.reference}
                photos={w.photos}
              />
              <dl>
                {Object.entries(r.details).map(([k, value]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              {!w.invoice && extraGarments(r.details).length<9 && <MoreGarments values={additions} set={setAdditions} offset={extraGarments(r.details).length}/>}
              {!r.customerId && (
                <label>
                  Confirm customer identity before linking
                  <select
                    value={v.customerKey || ""}
                    onChange={(e) => set({ ...v, customerKey: e.target.value })}
                  >
                    <option value="">Keep as enquiry only</option>
                    {candidates.map((p) => (
                      <option key={p.key} value={p.key}>
                        {display(p)}
                      </option>
                    ))}
                    {!candidates.length && (
                      <option value="new">
                        Register {r.contact} without a login
                      </option>
                    )}
                  </select>
                </label>
              )}
              <h4>Contact &amp; schedule</h4>
              {r.consent && !v.stopContact && active(r) ? (
                <>
                  <a
                    className="st-link"
                    href={
                      "https://wa.me/" +
                      number(r.phone) +
                      "?text=" +
                      encodeURIComponent(
                        "Hello " +
                          r.contact +
                          (w.orderId
                            ? ", this is Khan’s Couture following up on order " +
                              w.orderId +
                              ". Please let us know if you have any questions about your fitting or delivery."
                            : ", this is Khan’s Couture following up on your " +
                              r.kind +
                              " enquiry " +
                              r.reference +
                              ". Would you like to arrange a consultation?"),
                      )
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    Prepare WhatsApp follow-up ↗
                  </a>
                  {f("Next follow-up", "followUp", day)}
                  {check(
                    "stopContact",
                    "Stop further reminders for this enquiry",
                  )}
                </>
              ) : (
                <p>Reminders off</p>
              )}
              {check("contacted", "Customer contact confirmed")}
              <div className="st-pair">
                {f("Stage", "stage", {
                  options: w.invoice
                    ? stages.filter(
                        (s, i) =>
                          s === w.stage || (i >= 3 && s !== "cancelled"),
                      )
                    : stages,
                })}
                {f("Assigned to", "assigned")}
                {f("Fitting date", "fitting", day)}
                {f("Promised delivery", "promised", day)}
              </div>
              {f("Confirmed measurements and units", "measurements", {
                rows: 3,
                maxLength: 1800,
                placeholder: "Leave blank if providing later",
              })}
              {!!previous.length && (
                <details>
                  <summary>Previous tailoring records</summary>
                  {previous.map((p) => (
                    <p key={p.id}>
                      {p.reference} · {p.details.Garment} ·{" "}
                      {p.work.measurements || "No confirmed measurements"}
                    </p>
                  ))}
                </details>
              )}
              <h4>Quote &amp; payments</h4>
              <OrderInvoice order={w} recipient={r.phone} />
              {!r.tailoringId && (
                <p>
                  Confirm an advance or full payment with customer approval to
                  issue an invoice and order number.
                </p>
              )}
              {f("Quoted price (₹)", "quote", {
                ...price,
                readOnly: !!w.invoice,
              })}
              {check(
                "accepted",
                "Customer approved price and delivery date",
                !!w.accepted,
              )}
              <p>
                Received {money(paid(r))} ·{" "}
                {w.stage === "cancelled"
                  ? "Cancelled"
                  : w.quote
                    ? "Balance " + money(w.quote - paid(r))
                    : "Awaiting quote"}
              </p>
              {w.payments.map((p, i) => (
                <p key={i}>
                  {date(p.at)} · {p.method} · {money(p.amount)} · {p.actor}
                </p>
              ))}
              {v.stage !== "cancelled" && (
                <>
                  <div className="st-pair">
                    {f("New payment (₹)", "payment", price)}
                    {f("Method", "method", {
                      options: ["UPI", "Cash", "Card"],
                    })}
                  </div>
                  {+v.payment > 0 &&
                    check(
                      "received",
                      "Payment already received · record only, no transfer",
                    )}
                </>
              )}
              {f("Add a note", "note", {
                rows: 3,
                maxLength: 800,
                placeholder: "Call outcome, alterations or cancellation reason",
              })}
              <details>
                <summary>Activity · {w.history.length}</summary>
                {[...w.history].reverse().map((h, i) => (
                  <p key={i}>
                    {date(h.at)} · {h.actor} · {label(h.stage)}{" "}
                    {h.note && " · " + h.note}
                  </p>
                ))}
              </details>
            </>
          )}
        </div>
        <footer>
          {error && <p role="alert">{error}</p>}
          <button
            type="submit"
            disabled={busy || !!duplicate}
            className="st-main"
          >
            {busy
              ? "Saving…"
              : item.walk
                ? "Save customer"
                : r
                  ? "Save changes"
                  : "Create order & invoice"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
export default function Studio({ page, request, initial, go }) {
  const customers = page === "users";
  const [sort, setSort] = useState("customerId");
  const [people, setPeople] = useState([]),
    [jobs, setJobs] = useState([]),
    [leads, setLeads] = useState([]),
    [item, edit] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [notice, tell] = useState(""),
    [filter, choose] = useState("All"),
    [channel, setChannel] = useState(""),
    [kind, setKind] = useState(""),
    [stage, setStage] = useState(""),
    [term, search] = useState(initial?.search || initial?.number || ""),
    [offset, move] = useState(0);
  const reference = new URLSearchParams(window.location.search).get(
    "reference",
  );
  const pending = useRef(initial || (reference ? { reference } : null));
  async function load(quiet = false) {
    wait(true);
    fail("");
    try {
      const [p, j] = await Promise.all(
        ["customers", customers ? "leads" : "enquiries"].map((path) =>
          request("/atelier/" + path, { cache: "no-store" }).then((r) =>
            r.json(),
          ),
        ),
      );
      setPeople(p);
      if (pending.current) {
        const target = pending.current;
        pending.current = null;
        if (target.create) edit({ walk: customers });
        else if (!customers && (target.id || target.reference)) {
          const job = j.find((r) =>
            target.id ? r.id === target.id : r.reference === target.reference,
          );
          if (job) edit({ job });
        } else if (customers && target.number) {
          const person = p.find((r) => r.customerId === target.number);
          if (person && !person.walkIn) edit({ person, profile: true });
        }
      }
      if (customers) setLeads(j);
      else setJobs(j);
      if (quiet !== true) move(0);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    const sync = () => {
      if (!busy) load(true);
    };
    window.addEventListener("kc-desk-update", sync);
    return () => window.removeEventListener("kc-desk-update", sync);
  }, [item, busy]);
  function open(obj) {
    edit(obj);
    fail("");
    tell("");
  }
  async function save(path, data, method = "POST") {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const result = await request("/atelier" + path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }).then((r) => r.json());
      try {
        localStorage.setItem("kc-report-change", String(Date.now()));
      } catch {}
      edit(null);
      tell(
        "Saved · " +
          (result.invoiceNumber
            ? result.orderId + " · " + result.invoiceNumber
            : result.reference || result.customerId),
      );
      if (method !== "PATCH" && !path.startsWith("/leads/")) {
        choose("All");
        setChannel("");
        setStage("");
        setKind("");
        search("");
      }
      await load();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Kolkata",
  });
  const late = (r) => active(r) && r.work.promised && r.work.promised < today;
  const due = (r) =>
    active(r) && r.consent && r.followUp && r.followUp <= today;
  const reviewing = customers && filter === "Leads";
  const phones = new Map();
  for (const p of people) {
    if (!p.phone) continue;
    const key = phoneId(p.phone);
    if (!phones.has(key)) phones.set(key, []);
    phones.get(key).push(p);
  }
  const directory = [
    ...people.map((p) => ({
      ...p,
      matches: (phones.get(phoneId(p.phone)) || []).filter(
        (x) => x.key !== p.key,
      ),
    })),
    {
      key: "walk",
      customerId: "KC-WLK",
      source: "Showroom",
      name: "Walk-in customer",
      walkIn: true,
    },
  ];
  const all = reviewing ? leads : customers ? directory : jobs;
  const filters = customers
    ? {
        All: () => true,
        Leads: () => true,
        Website: (p) => p.source === "Website",
        Showroom: (p) => p.source === "Showroom" || p.showroom,
        "Needs review": (p) => p.legacy || p.matches?.length > 0,
        Outstanding: (p) => p.outstanding > 0,
        "Repeat POS buyers": (p) => p.sales > 1,
        "With enquiries": (p) => p.enquiries > 0,
      }
    : {
        All: () => true,
        Bridal: (r) => r.kind === "bridal",
        Regular: (r) => r.kind === "regular",
        "Awaiting contact": (r) => active(r) && !r.work.contacted,
        "Follow-up due": due,
        "In progress": (r) => active(r) && r.work.accepted,
        Overdue: late,
        Ready: (r) => r.work.stage === "ready_for_collection",
        Closed: (r) => !active(r),
      };
  const q = term.trim().toLowerCase();
  const list = all.filter(
    (r) =>
      filters[filter](r) &&
      (!channel ||
        reviewing ||
        r.source?.toLowerCase() === channel ||
        (customers && channel === "showroom" && r.showroom)) &&
      (!kind || r.kind === kind) &&
      (!stage || r.work?.stage === stage) &&
      ((customers
        ? [display(r), r.previousId, r.email, r.reference, r.garment].join(" ")
        : [
            r.reference,
            r.work.orderId,
            r.work.invoice?.number,
            r.contact,
            r.phone,
            r.customerCode,
            garmentTitle(r.details),
            r.work.assigned,
            r.details["Product code"],
          ].join(" ")
      )
        .toLowerCase()
        .includes(q) ||
        (/^[+\d ()-]+$/.test(q) &&
          number(r.phone).includes(q.replace(/\D/g, "")))),
  );
  if (customers && !reviewing)
    list.sort((a, b) => {
      if (a.walkIn || b.walkIn) return Number(!!a.walkIn) - Number(!!b.walkIn);
      if (sort === "balance")
        return (b.outstanding ?? -1) - (a.outstanding ?? -1);
      if (sort === "purchases")
        return b.sales + (b.delivered || 0) - (a.sales + (a.delivered || 0));
      return String(a[sort] || "").localeCompare(String(b[sort] || ""), "en", {
        numeric: true,
      });
    });
  const headers = reviewing
    ? ["Lead", "Phone", "Garment", "Follow-up", "Match", "Action"]
    : customers
      ? [
          "Customer ID",
          "Customer",
          "Phone",
          "Source",
          "Purchases",
          "Outstanding",
          "Actions",
        ]
      : [
          "Reference",
          "Customer",
          "Stage",
          "Schedule",
          "Total",
          "Paid",
          "Balance",
          "Action",
        ];
  return (
    <div className="kc-studio">
      <header>
        <div>
          <small>KHAN’S COUTURE</small>
          <h3>{customers ? "Customer directory" : "Tailoring desk"}</h3>
        </div>
        <button aria-label="Refresh" disabled={busy} onClick={load}>
          <RefreshCw size={17} />
        </button>
        <button
          className="st-main"
          disabled={busy}
          onClick={() => open({ walk: customers })}
        >
          <Plus size={16} />
          {customers ? "Add visitor" : "New showroom order"}
        </button>
      </header>
      <div className="kc-register-filter-head"><strong>Filter records</strong><button className="kc-filter-reset" disabled={!channel&&!kind&&!stage&&!term&&filter==="All"} onClick={()=>{setChannel("");setKind("");setStage("");search("");choose("All");move(0)}}>Reset filters</button></div>
      <div className="kd-filters kc-admin-filterbar">
        {!reviewing && (
          <label className="kc-filter-field">Channel<select
            aria-label="Channel"
            value={channel}
            onChange={(e) => {
              setChannel(e.target.value);
              move(0);
            }}
          >
            <option value="">All channels</option>
            <option value="showroom">Showroom</option>
            <option value="website">Website</option>
          </select></label>
        )}
        {!customers && (
          <>
            <label className="kc-filter-field">Order type<select
              aria-label="Order type"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                move(0);
              }}
            >
              <option value="">All types</option>
              <option value="bridal">Bridal</option>
              <option value="regular">Regular</option>
            </select></label>
            <label className="kc-filter-field">Stage<select
              aria-label="Stage"
              value={stage}
              onChange={(e) => {
                setStage(e.target.value);
                move(0);
              }}
            >
              <option value="">All stages</option>
              {stages.map((k) => (
                <option key={k} value={k}>
                  {label(k)}
                </option>
              ))}
            </select></label>
          </>
        )}
        <label className="kc-filter-field">Worklist<select
          aria-label="Worklist"
          value={filter}
          onChange={(e) => {
            choose(e.target.value);
            move(0);
          }}
        >
          {Object.entries(filters)
            .filter(
              ([k]) =>
                !["Bridal", "Regular", "Website", "Showroom"].includes(k),
            )
            .map(([k, test]) => (
              <option value={k} key={k}>
                {k === "All" ? "All records" : k} ·{" "}
                {customers
                  ? k === "Leads"
                    ? leads.length
                    : directory.filter(test).length
                  : all.filter(test).length}
              </option>
            ))}
        </select></label>
      </div>
      {customers && !reviewing && (
        <div className="kc-directory-bar">
          <div>
            <strong>{people.length}</strong> registered ·{" "}
            {people.filter((p) => p.source === "Showroom" || p.showroom).length}{" "}
            showroom · {people.filter((p) => p.source === "Website").length}{" "}
            website
          </div>
          <label>
            Sort by{" "}
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                move(0);
              }}
            >
              <option value="customerId">Customer ID</option>
              <option value="name">Name</option>
              <option value="purchases">Most purchases</option>
              <option value="balance">Highest balance</option>
            </select>
          </label>
        </div>
      )}
      <div className="st-search">
        <Search size={16} />
        <input
          type="search"
          aria-label="Search records"
          placeholder={
            customers
              ? "Name, phone, email or customer ID"
              : "Reference, name or phone"
          }
          value={term}
          onChange={(e) => {
            search(e.target.value);
            move(0);
          }}
        />
      </div>
      {customers && !reviewing && (
        <p className="kc-dir-caption">
          Purchases include showroom sales and delivered website orders.
          Outstanding includes known showroom, website and tailoring balances.
          KC-WLK groups anonymous sales.
        </p>
      )}
      {reviewing && (
        <p className="kc-notice">
          Each open, unlinked enquiry appears separately. Verify the person
          before linking.
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!item && error && <p role="alert">{error}</p>}
      <div className="st-scroll">
        <table
          className={customers && !reviewing ? "kc-directory-table" : undefined}
        >
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.slice(offset, offset + 20).map((r) =>
              reviewing ? (
                <tr key={r.id}>
                  <td data-label={headers[0]} className="kc-customer">
                    <strong>{r.name}</strong>
                    <small>{r.reference}</small>
                  </td>
                  <td data-label={headers[1]}>{masked(r.phone)}</td>
                  <td data-label={headers[2]} className="kc-customer">
                    {r.garment}
                    <small>{label(r.kind)}</small>
                  </td>
                  <td data-label={headers[3]}>
                    {r.consent ? date(r.followUp) : "Off"}
                  </td>
                  <td data-label={headers[4]}>
                    {people.some(
                      (p) => phoneId(p.phone) === phoneId(r.phone),
                    ) ? (
                      <span className="kc-flag">Check match</span>
                    ) : (
                      "New number"
                    )}
                  </td>
                  <td data-label={headers[5]}>
                    <button onClick={() => open({ lead: r })}>
                      Review <ArrowUpRight size={15} />
                    </button>
                  </td>
                </tr>
              ) : customers ? (
                <DirectoryRow
                  key={r.key}
                  {...{ r, headers, open, go, money }}
                  review={(person) => open({ review: person })}
                />
              ) : (
                <tr key={r.id}>
                  <td data-label={headers[0]}>
                    <strong>{r.work.orderId || r.reference}</strong>
                    {r.work.orderId && <small>{r.reference}</small>}
                    {r.work.invoice && <small>{r.work.invoice.number}</small>}
                    <mark className={r.kind}>{label(r.kind)}</mark>
                    <small>
                      {garmentTitle(r.details)} · {r.source}
                      {!!r.work.photos?.length && (
                        <small>
                          {r.work.photos.length} reference photo
                          {r.work.photos.length === 1 ? "" : "s"}
                        </small>
                      )}
                    </small>
                  </td>
                  <td data-label={headers[1]}>
                    {r.contact}
                    <small>{r.phone}</small>
                    <small>{r.customerCode}</small>
                  </td>
                  <td data-label={headers[2]}>
                    {label(r.work.stage)}
                    <small>{label(r.source)}</small>
                    <small>{r.work.assigned || "Unassigned"}</small>
                    {active(r) && !r.work.contacted && (
                      <small>Contact unconfirmed</small>
                    )}
                  </td>
                  <td
                    data-label={headers[3]}
                    className={late(r) || due(r) ? "st-late" : ""}
                  >
                    {r.work.promised
                      ? "Due " + date(r.work.promised)
                      : "Requested " + date(r.details["Needed by"])}
                    {r.kind === "bridal" && (
                      <small>Wedding · {date(r.details["Wedding date"])}</small>
                    )}
                    {r.work.fitting && (
                      <small>Fitting · {date(r.work.fitting)}</small>
                    )}
                    {r.followUp && (
                      <small>Follow up · {date(r.followUp)}</small>
                    )}
                  </td>
                  <td data-label={headers[4]}>
                    {r.work.quote ? money(r.work.quote) : "—"}
                  </td>
                  <td data-label={headers[5]}>{money(paid(r))}</td>
                  <td data-label={headers[6]}>
                    {r.work.stage === "cancelled"
                      ? "—"
                      : r.work.accepted
                        ? money(r.work.quote - paid(r))
                        : r.work.quote
                          ? "Quoted"
                          : "Pending"}
                  </td>
                  <td data-label={headers[7]}>
                    <button onClick={() => open({ job: r })}>
                      Manage <ArrowUpRight size={15} />
                    </button>
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
      {!list.length && <p>{busy ? "Loading…" : "No matching records"}</p>}
      {list.length > 20 && (
        <footer>
          <button disabled={!offset} onClick={() => move(offset - 20)}>
            Previous
          </button>
          {offset + 1}–{Math.min(offset + 20, list.length)} of {list.length}
          <button
            disabled={offset + 20 >= list.length}
            onClick={() => move(offset + 20)}
          >
            Next
          </button>
        </footer>
      )}
      {item?.review ? (
        <RecordActions
          r={item.review}
          {...{ open, go, save, error, busy }}
          close={() => open(null)}
        />
      ) : item && (item.profile || item.lead) ? (
        <CustomerCard
          {...{ item, people, open, request, busy, error, save, go }}
          close={() => open(null)}
        />
      ) : (
        item && (
          <Editor
            open={open}
            {...{ item, people, jobs, save, busy, error }}
            close={() => open(null)}
          />
        )
      )}
    </div>
  );
}
