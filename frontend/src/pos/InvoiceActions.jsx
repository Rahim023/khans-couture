import {useShop} from "../business/shop";
import React, { useState, useEffect, useRef } from "react";
import { catalogue } from "./sale.mjs";
import "./actions.css";

const money = (n) =>
  (n / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" });
const when = (v) =>
  new Date(v).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " IST";
function options(d) {
  const items = d.lines.map((l, i) => ({ ...l, key: "item:" + i }));
  for (const a of d.activity || []) {
    if (a.type === "payment") continue;
    const item = items.find((l) => l.key === a.line);
    if (item) item.qty = Number((item.qty-a.qty).toFixed(2));
    if (a.replacement) items.push({ ...a.replacement, key: a.key });
  }
  return items.filter((l) => l.qty > 0);
}

export function Activity({ data: d }) {
  if (!d.activity?.length) return null;
  const opening = { ...d.payments };
  for (const e of d.activity)
    if (e.type === "payment") opening[e.method] -= e.amount;
  return (
    <section className="kc-ledger">
      <small>Invoice history</small>
      <div>
        <time>{when(d.date)}</time>
        <span>
          At sale ·{" "}
          {Object.entries(opening)
            .filter(([, v]) => v > 0)
            .map(([k, v]) => k + " " + money(v))
            .join(" / ") || "Unpaid"}
        </span>
        <b>{money(Object.values(opening).reduce((a, b) => a + b, 0))}</b>
      </div>
      {d.activity.map((e) => (
        <div key={e.key}>
          <time>{when(e.date)}</time>
          <span>
            {e.type === "payment" ? (
              e.method + " received · Due " + money(e.due)
            ) : (
              <>
                {e.type === "exchange" ? "Exchange" : "Return"} · {e.qty} ×{" "}
                {e.sku} · credit {money(e.credit)}
                {e.replacement && (
                  <>
                    {" "}
                    · {e.qty} × {e.replacement.name} ({e.replacement.sku}){" "}
                    {money(e.replacement.credit)}
                  </>
                )}
                {!!e.refund && (
                  <>
                    {" "}
                    · {e.method} refund {money(e.refund)}
                  </>
                )}
              </>
            )}
            {e.reference && <> · {e.reference}</>}
          </span>
          <b>
            {e.type === "payment" ? money(e.amount) : "Due " + money(e.due)}
          </b>
        </div>
      ))}
    </section>
  );
}

export default function InvoiceActions({ data: d, request, change }) {
  const {methods}=useShop();
  const items = options(d);
  const [kind, choose] = useState(""),
    [amount, enter] = useState(""),
    [method, payBy] = useState("Cash"),
    [reference, ref] = useState("");
  const [line, pick] = useState(""),
    [qty, count] = useState(1),
    [condition, grade] = useState(""),
    [reason, explain] = useState("");
  const [rows, load] = useState(null),
    [sku, replace] = useState(""),
    [quote, preview] = useState(null);
  const [busy, wait] = useState(false),
    [pending, hold] = useState(null),
    [error, report] = useState(""),
    [confirmed, accept] = useState(false);
  const saving = useRef(false);
  const selected = items.find((l) => l.key === line);
  const payment = kind === "payment";
  const cents = /^\d{1,10}(\.\d{1,2})?$/.test(amount)
    ? Math.round(Number(amount) * 100)
    : 0;
  const valid = cents > 0 && cents <= d.due;
  const exchange = kind === "exchange";
  const base = "/pos/sales/" + d.id;
  function start(type) {
    choose(type);
    report("");
    enter((d.due / 100).toFixed(2));
    payBy(type==="payment"?methods[0]:"Cash");
    ref("");
    accept(false);
    pick(items[0]?.key || "");
    count(1);
    grade("");
    explain("");
    replace("");
    preview(null);
    load(null);
  }
  useEffect(() => {
    if (!exchange) return;
    const c = new AbortController();
    request("/products", { cache: "no-store", signal: c.signal })
      .then((r) => r.json())
      .then((data) => {
        if (!c.signal.aborted) load(catalogue(data));
      })
      .catch(() => {
        if (!c.signal.aborted) report("Could not load stock. Close and retry.");
      });
    return () => c.abort();
  }, [exchange]);
  async function reload() {
    wait(true);
    try {
      const latest = await request(base, { cache: "no-store" }).then((r) =>
        r.json(),
      );
      change(
        latest,
        "Invoice refreshed. Check the latest entries before continuing.",
      );
      hold(null);
      start("");
    } catch {
      report("Unable to refresh. Check the connection.");
    } finally {
      wait(false);
    }
  }
  async function submit(e) {
    e.preventDefault();
    if (saving.current) return;
    const checking = !payment && !quote;
    if (!checking && !confirmed && !pending) return;
    const input = pending || {
      key: crypto.randomUUID(),
      version: d.activity?.length || 0,
      type: kind,
      method,
      reference,
      ...(payment
        ? { amount }
        : {
            line,
            qty: Number(qty),
            restock: condition === "restock",
            reason,
            sku,
            token: quote?.token,
          }),
    };
    saving.current = true;
    wait(true);
    report("");
    try {
      const result = await request(
        base + (checking ? "/preview" : "/actions"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        },
      ).then((r) => r.json());
      if (checking) {
        preview(result);
        accept(false);
        return;
      }
      if (!result?.number) throw Error("Unknown result.");
      if (!payment) {
        try {
          localStorage.setItem("kc-stock-change", String(Date.now()));
        } catch {}
      }
      change(
        result,
        (payment
          ? "Payment recorded. "
          : exchange
            ? "Exchange recorded. "
            : "Return recorded. ") +
          (result.due ? "Balance due " + money(result.due) : "No balance due."),
      );
      hold(null);
      start("");
    } catch (err) {
      if (!checking && ![400, 409, 413].includes(err.status)) hold(input);
      report(err.message || "Could not reach the server.");
    } finally {
      saving.current = false;
      wait(false);
    }
  }
  if (!kind)
    return (
      <div className="kc-commands kc-act">
        {d.due > 0 && (
          <button className="kc-pay" onClick={() => start("payment")}>
            Collect payment · {money(d.due)}
          </button>
        )}
        {!!items.length && (
          <>
            <button onClick={() => start("return")}>Return item</button>
            <button onClick={() => start("exchange")}>Exchange item</button>
          </>
        )}
      </div>
    );
  return (
    <form className="kc-action" onSubmit={submit}>
      <h3>
        {payment
          ? "Collect payment"
          : exchange
            ? "Exchange item"
            : "Return item"}
      </h3>
      <p>
        {d.number} · Outstanding <strong>{money(d.due)}</strong>
      </p>
      <fieldset disabled={busy || !!pending}>
        {payment ? (
          <div className="kc-af">
            <label>
              Amount received (₹)
              <input
                required
                type="number"
                min="0.01"
                max={d.due / 100}
                step="0.01"
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  enter(e.target.value);
                  accept(false);
                }}
              />
            </label>
            <div aria-live="polite">
              {valid
                ? "Remaining balance " + money(d.due - cents)
                : "Enter an amount up to " + money(d.due)}
            </div>
          </div>
        ) : quote ? (
          <div>
            <p>
              {qty} × {selected.sku} ·{" "}
              {condition === "restock"
                ? "Return to stock"
                : "Keep out of stock"}
            </p>
            <p>
              Return credit <b>{money(quote.credit)}</b>
            </p>
            {quote.replacement && (
              <p>
                Replacement · {quote.replacement.sku} · {quote.replacement.name}{" "}
                <b>{money(quote.replacement.credit)}</b>
              </p>
            )}
            <p>
              Adjusted total {money(quote.total)} · Balance due{" "}
              {money(quote.due)}
            </p>
            {!!quote.refund && (
              <p>
                <b>
                  Refund customer {money(quote.refund)} before recording this
                  action.
                </b>
              </p>
            )}
          </div>
        ) : (
          <>
            <p>
              Credit includes the item's share of discounts and tax. Stitching
              and other fees stay on the invoice.
            </p>
            <div className="kc-af">
              <label>
                Original item
                <select
                  value={line}
                  onChange={(e) => {
                    pick(e.target.value);
                    replace("");
                    count(1);
                  }}
                >
                  {items.map((l) => (
                    <option key={l.key} value={l.key}>
                      {l.name} · {l.sku} · {l.qty}{l.sellingUnit==="metre"?" m":""} eligible
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Quantity
                <input
                  required
                  type="number"
                  step={selected?.sellingUnit==="metre"?.01:1}
                  min={selected?.sellingUnit==="metre"?.01:1}
                  max={selected?.qty}
                  value={qty}
                  onChange={(e) => count(e.target.value)}
                />
              </label>
              <label>
                Condition
                <select
                  required
                  value={condition}
                  onChange={(e) => grade(e.target.value)}
                >
                  <option value="">Choose condition</option>
                  <option value="restock">Sellable · restock</option>
                  <option value="hold">Damaged · do not restock</option>
                </select>
              </label>
              <label>
                Reason
                <input
                  required
                  maxLength={160}
                  value={reason}
                  onChange={(e) => explain(e.target.value)}
                />
              </label>
            </div>
            {exchange && (
              <label>
                Replacement · same quantity, current price plus original tax
                rate
                <select
                  required
                  value={sku}
                  onChange={(e) => replace(e.target.value)}
                >
                  <option value="">
                    {rows ? "Select a replacement" : "Loading…"}
                  </option>
                  {rows
                    ?.filter(
                      (r) =>
                        r.sku !== selected.sku &&
                        r.available >= Number(qty) && (r.sellingUnit==="metre")===(selected?.sellingUnit==="metre") &&
                        Number(r.price) > 0,
                    )
                    .map((r) => (
                      <option key={r.id} value={r.sku}>
                        {r.sku} · {r.name} · {r.option} · ₹{r.price}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </>
        )}
        {(payment || !!quote?.refund) && (
          <div className="kc-af">
            <label>
              {payment ? "Payment" : "Refund"} method
              <select
                value={method}
                onChange={(e) => {
                  payBy(e.target.value);
                  accept(false);
                }}
              >
                {(payment?methods:["Cash", "UPI", "Card"]).map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label>
              Reference (optional)
              <input
                maxLength={80}
                placeholder="Receipt or transaction ID"
                value={reference}
                onChange={(e) => {
                  ref(e.target.value);
                  accept(false);
                }}
              />
            </label>
          </div>
        )}
        {(payment || quote) && (
          <label className="kc-ack">
            <input
              type="checkbox"
              required
              checked={confirmed}
              onChange={(e) => accept(e.target.checked)}
            />
            {payment
              ? "I received this payment."
              : quote.refund
                ? "I issued the refund and verified the items."
                : "I verified the items and credit."}{" "}
            No money is transferred by this form.
          </label>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {pending && (
        <p>
          Result uncertain. Retry the same action or reload and check the
          history before re-entering it.
        </p>
      )}
      <div className="kc-commands kc-act">
        <button
          type="submit"
          className="kc-pay"
          disabled={
            busy ||
            (!pending &&
              ((payment && !valid) || ((payment || quote) && !confirmed)))
          }
        >
          {busy
            ? "Checking…"
            : pending
              ? "Retry same action"
              : payment
                ? "Record payment"
                : quote
                  ? "Confirm " + kind
                  : "Review " + kind}
        </button>
        {!pending && (
          <button type="button" disabled={busy} onClick={() => start("")}>
            Cancel
          </button>
        )}
        {error && (
          <button type="button" disabled={busy} onClick={reload}>
            Reload invoice
          </button>
        )}
      </div>
    </form>
  );
}
