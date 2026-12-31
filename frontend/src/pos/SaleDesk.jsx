import PopupModal from "../components/PopupModal";
import {useShop} from "../business/shop";
import React, { useState, useRef, useMemo } from "react";
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ArrowRight,
  ArrowLeft,
  ShoppingBag,
  RefreshCw,
  UserRound,
  ReceiptText,
  Shirt,
} from "lucide-react";
import { catalogue, bill, emptySale, paise } from "./sale.mjs";
import { labels } from "../intake/batch";
import "./sale.css";
import { Invoice } from "./Invoices";

const money = (n) =>
  (n / 100).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
const usable = (r) => r.available > 0 && Number(r.price) > 0;
const digits = (v) => String(v || "").replace(/\D/g, "");
const dragType = "application/x-kc-stock-id";
function Thumbnail({ src }) {
  const [broken, fail] = useState(false);
  return src && !broken ? (
    <img draggable={false} src={src} alt="" onError={() => fail(true)} />
  ) : (
    <Shirt size={25} />
  );
}
function Amount({ name, value, set }) {
  return (
    <label>
      {name}
      <input
        type="number"
        min="0"
        step="0.01"
        inputMode="decimal"
        placeholder="0"
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
function Summary({ data: d }) {
  return (
    <div className="pd-summary">
      <div>
        Merchandise <span>{money(d.gross)}</span>
      </div>
      {!!d.fees && (
        <div>
          Additional charges <span>{money(d.fees)}</span>
        </div>
      )}
      {!!d.discount && (
        <div>
          Discounts <span>− {money(d.discount)}</span>
        </div>
      )}
      {!!d.tax && (
        <div>
          Tax <span>{money(d.tax)}</span>
        </div>
      )}
      <div className="pd-total">
        Total <strong>{money(d.total)}</strong>
      </div>
      <div>
        Payment entered <span>{money(d.paid)}</span>
      </div>
      <div>
        Balance due <b>{money(d.due)}</b>
      </div>
    </div>
  );
}

export default function SaleDesk({
  sale: s,
  setSale,
  products,
  mode,
  request,
  reload,
}) {
  const {methods}=useShop();
  const [problem,warn]=useState("");
  const popup=<PopupModal isOpen={!!problem} title="Check sale before retrying" message={problem} tone="warning" closeModal={()=>warn("")}/>;
  const [query, search] = useState(""),
    [filter, select] = useState(""),
    [limit, more] = useState(20);
  const [customerQuery, look] = useState(""),
    [message, tell] = useState(""),
    [busy, wait] = useState(false);
  const [preview, show] = useState(null);
  const review = s.pending?.review || preview;
  const [over, highlight] = useState(false);
  const [matching, results] = useState([]);
  const [searchState, status] = useState("");
  const [attempt, retry] = useState(0);
  const term = (
    s.customer === "new"
      ? s.phone.replace(/\D/g, "").length >= 4
        ? s.phone
        : s.name
      : ["walk", "existing"].includes(s.customer)
        ? customerQuery
        : ""
  ).trim();
  React.useEffect(() => {
    results([]);
    if (mode !== "postgres" || !term || s.invoice || review) {
      status("");
      return;
    }
    status("Searching…");
    const c = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await request(
          "/pos/customers?q=" + encodeURIComponent(term),
          { signal: c.signal, cache: "no-store" },
        ).then((r) => r.json());
        if (!c.signal.aborted) {
          results(data);
          status(data.length ? "" : "No matching customer");
        }
      } catch {
        if (!c.signal.aborted) status("Search unavailable");
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [term, mode, s.invoice, review, attempt]);
  const [accepted, accept] = useState(false);
  const [clear, confirm] = useState(false);
  const ticket = useRef(null);
  const rows = useMemo(() => catalogue(products), [products]);
  const update = (patch) => {
    tell("");
    confirm(false);
    setSale((old) => ({ ...old, ...patch }));
  };
  const line = (id, patch) =>
    update({
      lines: s.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
  const remove = (id) => update({ lines: s.lines.filter((l) => l.id !== id) });
  const count = s.lines.reduce((n, l) => n + (l.sellingUnit==="metre" ? 1 : l.qty), 0);
  const found = rows.filter(
    (r) =>
      (!filter || r.collections.includes(filter)) &&
      [r.name, r.code, r.sku, r.option]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const client = s.selectedCustomer;
  const matches = term && (
    <div className="pd-results" aria-live="polite">
      {searchState && (
        <small>
          {searchState}{" "}
          {searchState === "Search unavailable" && (
            <button onClick={() => retry(attempt + 1)}>Retry</button>
          )}
        </small>
      )}
      {matching.length > 0 && s.customer === "new" && (
        <small>Already registered? Choose a match below.</small>
      )}
      {matching.slice(0, 20).map((u) => (
        <button
          type="button"
          className="pd-match"
          key={u._id}
          onClick={() => {
            update({
              customer: u._id,
              selectedCustomer: u,
              name: "",
              phone: "",
            });
            look("");
          }}
        >
          <span>
            <b>{u.username} · {u.customerId || "Legacy account"}</b>
            <small>{u.phone || "Phone unavailable"}</small>
          </span>
          <small>{u._id.startsWith("pos:") ? "Showroom" : "Website"}</small>
        </button>
      ))}
      {matching.length > 20 && (
        <small>Refine your search to see more matches.</small>
      )}
    </div>
  );
  const buyer =
    s.customer === "walk"
      ? "KC-WLK · Walk-in customer"
      : s.customer === "new"
        ? [s.name, s.phone].join(" · ")
        : [client?.customerId, client?.username, client?.phone].filter(Boolean).join(" · ");
  const amount = (key, name) => (
    <Amount name={name} value={s[key]} set={(v) => update({ [key]: v })} />
  );
  let totals, error;
  try {
    totals = bill(s, rows);
    if(Object.entries(s.payments).some(([k,v])=>!methods.includes(k)&&Number(v)>0))error="Clear the disabled payment method to continue.";
  } catch (e) {
    error = e.message;
  }
  function add(r) {
    const old = s.lines.find((l) => l.id === r.id);
    if (!usable(r) || (old?.qty || 0) >= r.available) return;
    if (old) line(r.id, { qty: Math.min(r.available, Number((Number(old.qty) + 1).toFixed(2))) });
    else update({ lines: [...s.lines, { ...r, qty: Math.min(1,r.available), discount: "" }] });
  }
  async function refresh(preview = false) {
    wait(true);
    tell("");
    try {
      const fresh = catalogue(await reload());
      if (preview) {
        if (
          s.customer === "new" &&
          (!s.name.trim() ||
            !/^\+?[\d ()-]+$/.test(s.phone) ||
            !/^\d{7,15}$/.test(digits(s.phone)))
        )
          throw Error("Enter a name and valid phone number.");
        if (
          !buyer ||
          s.customer === "existing" ||
          (client && client._id !== s.customer)
        )
          throw Error("Select a customer or choose walk-in.");
        const data = bill(s, fresh);
        if(s.customer==="walk" && data.due) throw Error("Collect full payment or register a customer to leave a balance.");
        if(s.customer==="new" && s.email?.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.email.trim())) throw Error("Enter a valid email or leave it blank.");
        if (!data.total) throw Error("The total must be positive.");
        accept(false);
        show({ ...data, key: crypto.randomUUID(), buyer });
        window.scrollTo(0, 0);
      } else tell("Stock refreshed.");
    } catch (e) {
      tell(e.message || "Could not verify stock. Try again.");
    } finally {
      wait(false);
    }
  }
  async function submit() {
    if (busy || !review || (!accepted && !s.pending)) return;
    const body = s.pending?.body || {
      key: review.key,
      total: review.total,
      customer: s.customer,
      name: s.customer === "new" ? s.name : "",
      phone: s.customer === "new" ? s.phone : "",
      email: s.customer === "new" ? s.email || "" : "",
      notes: s.notes,
      stitching: s.stitching,
      extra: s.extra,
      discount: s.discount,
      tax: s.tax,
      payments: s.payments,
      lines: s.lines.map(({ id, sku, name, option, qty, price, discount }) => ({
        id,
        sku,
        name,
        option,
        qty,
        price,
        discount,
      })),
    };
    tell("");
    wait(true);
    setSale({ ...s, pending: { review, body } });
    try {
      const invoice = await request("/pos/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then((r) => r.json());
      if (!invoice?.number)
        throw Error("Check sale history before continuing.");
      setSale({ ...emptySale(), invoice });
      show(null);
      accept(false);
      look("");
      confirm(false);
      try {
        localStorage.setItem("kc-stock-change", String(Date.now()));
      } catch {}
      reload().catch(() =>
        tell("Sale saved. Refresh inventory before the next sale."),
      );
      window.scrollTo(0, 0);
    } catch (e) {
      if ([400, 409, 413].includes(e.status)) {
        setSale({ ...s, pending: null });
        show(null);
        accept(false);
        reload().catch(() => {});
      }
      warn(
        e.message || "Connection lost. Check sales history before retrying.",
      );
    } finally {
      wait(false);
    }
  }
  if (s.invoice)
    return (
      <div>
        <p role="status">Sale confirmed · Stock updated. {message}</p>
        <Invoice
          data={s.invoice}
          onUpdate={(next) => {
            setSale((old) => ({ ...old, invoice: next }));
            if (next.originalTotal != null)
              reload().catch(() => tell("Refresh inventory."));
          }}
          request={request}
          label="New sale"
          back={() => {
            setSale(emptySale());
            tell("");
            show(null);
            reload().catch(() => tell("Refresh inventory before continuing."));
          }}
        />
      </div>
    );
  if (mode !== "postgres")
    return (
      <p role="alert">Enable PostgreSQL inventory before preparing a sale.</p>
    );
  if (review)
    return (
      <div className="pd">{popup}
        <div className="pd-card pd-preview">
          <header>
            <ReceiptText size={20} /> <h2>Sale preview</h2>
            <small>Draft</small>
          </header>
          <p className="pd-note">
            Confirmation deducts stock and records the amounts below. No card or
            UPI charge is initiated.
          </p>
          <h3>{review.buyer}</h3>
          {review.lines.map((l) => (
            <div className="pd-row" key={l.id}>
              <div>
                <b>{l.name}</b>
                <small>
                  {l.sku} · {l.option} · {l.qty}{l.sellingUnit==="metre"?" m":""} × {money(paise(l.price))}
                </small>
                {Number(l.discount) > 0 && (
                  <small>Line discount {money(paise(l.discount))}</small>
                )}
              </div>
              <strong>{money(l.net)}</strong>
            </div>
          ))}
          {!!Number(s.stitching) && (
            <p>Stitching · {money(paise(s.stitching))}</p>
          )}
          {!!Number(s.extra) && <p>Other charges · {money(paise(s.extra))}</p>}
          {s.notes && <p>{s.notes}</p>}
          <Summary data={review} />
          <p>
            {Object.entries(s.payments)
              .filter(([, v]) => Number(v) > 0)
              .map(([k, v]) => k + " " + money(paise(v)))
              .join(" · ")}
          </p>
          {message && <p role="alert">{message}</p>}
          {s.pending ? (
            !busy && (
              <p role="alert">
                Result pending. Check Sales &amp; invoices or retry this same
                request. Do not re-enter this bill.
              </p>
            )
          ) : (
            <label className="pd-confirm">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => accept(e.target.checked)}
              />{" "}
              I confirm the items, payments received and balance due.
            </label>
          )}
          <button
            className="pd-primary"
            disabled={busy || (!accepted && !s.pending)}
            onClick={submit}
          >
            {busy
              ? "Saving…"
              : s.pending
                ? "Retry same sale"
                : "Confirm sale · " + money(review.total)}
          </button>
          <button
            className="pd-confirm"
            disabled={busy || !!s.pending}
            onClick={() => show(null)}
          >
            <ArrowLeft size={17} /> Edit draft
          </button>
        </div>
      </div>
    );
  return (
    <div className="pd">{popup}
      <div className="pd-banner">
        <span>Showroom</span> Confirm once to record the sale and deduct stock.
        Do not also record a manual sale in Inventory.
      </div>
      <fieldset disabled={busy} className="pd-columns">
        <div className="pd-card">
          <header>
            <h2>Find a piece</h2>
            <button aria-label="Refresh stock" onClick={() => refresh()}>
              <RefreshCw size={17} /> Refresh
            </button>
          </header>
          <div className="pd-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Search name, SKU, size or colour"
              aria-label="Search products"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                more(20);
              }}
            />
          </div>
          <div className="pd-filter">
            {Object.entries({ "": "All", ...labels }).map(([k, v]) => (
              <button
                key={k}
                aria-pressed={k === filter}
                onClick={() => {
                  select(k);
                  more(20);
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <small>{found.length} stock lines · Tap or drag to the bill</small>
          <div className="pd-list">
            {found.slice(0, limit).map((r) => {
              const qty = s.lines.find((l) => l.id === r.id)?.qty || 0;
              return (
                <button
                  draggable={usable(r) && qty < r.available}
                  onDragStart={(e) => {
                    if (!usable(r) || qty >= r.available) {
                      e.preventDefault();
                      return;
                    }
                    e.dataTransfer.effectAllowed = "copy";
                    e.dataTransfer.setData(dragType, String(r.id));
                  }}
                  onDragEnd={() => highlight(false)}
                  className="pd-piece"
                  key={r.id}
                  disabled={!usable(r) || qty >= r.available}
                  onClick={() => add(r)}
                >
                  <Thumbnail src={r.image} key={r.image} />
                  <div>
                    <b>{r.name}</b>
                    <small>
                      {[r.sku, r.option].filter(Boolean).join(" · ")}
                    </small>
                    <small className={usable(r) ? "pd-green" : "pd-warning"}>
                      {!r.available
                        ? "Sold out"
                        : !usable(r)
                          ? "Check price"
                          : r.available +
                            (r.sellingUnit==="metre"?" m available":" available") +
                            (qty ? " · " + qty + " in bill" : "")}
                    </small>
                  </div>
                  <strong>{money(Math.round(Number(r.price) * 100))}{r.sellingUnit==="metre" && " / m"}</strong>
                  <Plus size={17} />
                </button>
              );
            })}
          </div>
          {!found.length && (
            <p className="pd-empty">
              No matching pieces. Check the search, showroom channel and
              publication status.
            </p>
          )}
          {found.length > limit && (
            <button onClick={() => more(limit + 20)}>Show more</button>
          )}
          {!!count && (
            <button
              className="pd-jump"
              onClick={() =>
                ticket.current.scrollIntoView({ behavior: "smooth" })
              }
            >
              View bill · {count} items <ArrowRight size={16} />
            </button>
          )}
        </div>
        <div
          className={"pd-card pd-ticket" + (over ? " pd-over" : "")}
          ref={ticket}
          onDragOver={(e) => {
            if (busy || !Array.from(e.dataTransfer.types).includes(dragType))
              return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
            highlight(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) highlight(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            highlight(false);
            if (busy) return;
            const id = e.dataTransfer.getData(dragType);
            const item = rows.find((r) => String(r.id) === id);
            if (item) add(item);
          }}
        >
          <header>
            <ShoppingBag size={18} />
            <h2>Current bill</h2>
            <small>
              {count} {count === 1 ? "piece" : "pieces"}
            </small>
            <button onClick={() => confirm(!clear)}>Clear</button>
          </header>
          {clear && (
            <div className="pd-row">
              Discard this draft?
              <button
                onClick={() => {
                  update(emptySale());
                  look("");
                }}
              >
                Discard
              </button>
              <button onClick={() => confirm(false)}>Keep</button>
            </div>
          )}
          <div className="pd-customer">
            <UserRound size={17} />
            <select
              aria-label="Customer type"
              value={
                ["walk", "new"].includes(s.customer) ? s.customer : "existing"
              }
              onChange={(e) => {
                update({ customer: e.target.value, selectedCustomer: null, name:"",phone:"",email:"" });
                look("");
              }}
            >
              <option value="walk">Walk-in · KC-WLK</option>
              <option value="existing">Find customer</option>
              <option value="new">New customer</option>
            </select>
          </div>
          {s.customer === "new" ? (
            <div className="pd-fields">
              <label>
                Name
                <input
                  value={s.name}
                  onChange={(e) => update({ name: e.target.value })}
                />
              </label>
              <label>
                Mobile · include +code outside India
                <input
                  type="tel"
                  value={s.phone}
                  onChange={(e) => update({ phone: e.target.value })}
                />
              </label>
              <label>Email (optional)
                <input type="email" maxLength={254} value={s.email || ""} onChange={e=>update({email:e.target.value})}/>
              </label>
            </div>
          ) : ["walk", "existing"].includes(s.customer) ? (
            <div>
              <input
                type="search"
                autoComplete="off"
                aria-label="Find customer"
                placeholder="Customer ID, name or mobile"
                value={customerQuery}
                onChange={(e) => {
                  look(e.target.value);
                  update({
                    customer: e.target.value.trim() ? "existing" : "walk",
                    selectedCustomer: null,
                  });
                }}
              />
              {matches}
            </div>
          ) : (
            <div className="pd-row">
              {buyer}
              <button
                onClick={() =>
                  update({ customer: "existing", selectedCustomer: null })
                }
              >
                Change
              </button>
            </div>
          )}
          {s.customer === "new" && matches}
          {!count && (
            <p className="pd-empty">
              Tap a piece or drop it here to start the bill.
            </p>
          )}
          {s.lines.map((l) => {
            const row = rows.find((r) => r.id === l.id);
            return (
              <div key={l.id} className="pd-line">
                <div className="pd-row">
                  <div>
                    <b>{l.name}</b>
                    <small>
                      {[l.sku, l.option].filter(Boolean).join(" · ")}
                    </small>
                  </div>
                  <strong>
                    {money(Math.round(Math.round(Number(l.price) * 100) * Math.round(l.qty*100)/100))}
                  </strong>
                  <button
                    aria-label={"Remove " + l.sku}
                    onClick={() => remove(l.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="pd-row">
                  <div className="pd-step">
                    <button
                      disabled={l.qty <= 1}
                      aria-label={"Decrease " + l.sku}
                      onClick={() => line(l.id, { qty: Number((l.qty - 1).toFixed(2)) })}
                    >
                      <Minus size={15} />
                    </button>
                    {l.sellingUnit==="metre" ? <label><input aria-label={"Metres of " + l.sku} style={{width:"5rem"}} type="number" min=".01" step=".01" max={row?.available} value={l.qty ?? ""} onChange={e=>line(l.id,{qty:e.target.value===""?"":Number(e.target.value)})}/> m</label> : l.qty}
                    <button
                      disabled={!row || l.qty >= row.available}
                      aria-label={"Increase " + l.sku}
                      onClick={() => add(row)}
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                  <Amount
                    name="Line discount ₹"
                    value={l.discount}
                    set={(discount) => line(l.id, { discount })}
                  />
                </div>
              </div>
            );
          })}
          <details>
            <summary>Stitching, discounts & tax</summary>
            <div className="pd-fields">
              {amount("stitching", "Stitching ₹")}
              {amount("extra", "Other charges ₹")}
              {amount("discount", "Bill discount ₹")}
              {amount("tax", "Add tax (%)")}
            </div>
            <label>
              Notes
              <textarea
                rows="2"
                value={s.notes}
                onChange={(e) => update({ notes: e.target.value })}
              />
            </label>
          </details>
          <details>
            <summary>Payment split & advance</summary>
            <p>
              Enter the payment received under one or more methods. Any
              remainder stays due.
            </p>
            <div className="pd-fields">
              {Object.entries(s.payments).filter(([k,v])=>methods.includes(k)||Number(v)>0).map(([k, v]) => (
                <Amount
                  key={k}
                  name={k + " ₹"}
                  value={v}
                  set={(value) =>
                    update({ payments: { ...s.payments, [k]: value } })
                  }
                />
              ))}
            </div>
          </details>
          {totals && <Summary data={totals} />}
          {(message || error) && (
            <p role="status" className="pd-note">
              {error || message}
            </p>
          )}
          <button
            className="pd-primary"
            disabled={!count || !!error || busy}
            onClick={() => refresh(true)}
          >
            {busy ? "Checking stock…" : "Review sale"} <ArrowRight size={17} />
          </button>
        </div>
      </fieldset>
    </div>
  );
}
