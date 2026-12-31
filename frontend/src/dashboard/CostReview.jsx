import React, { useState } from "react";
import { money, date } from "./Performance";

function Entry({ row, request, refresh }) {
  const [value, set] = useState(row.estimatedCost == null ? "" : (row.estimatedCost / 100).toFixed(2)),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  const amount = Math.round(Number(value) * 100);
  async function save(e) {
    e.preventDefault();
    if (!value.trim() || !Number.isSafeInteger(amount) || amount < 0 || busy)
      return;
    wait(true);
    warn("");
    try {
      await request("/orders/" + row.costOrder + "/cost", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ costPaise: amount, revision: row.revision }),
      });
      await refresh();
    } catch (err) {
      warn(err.message);
      wait(false);
    }
  }
  return (
    <form onSubmit={save} className="kd-cost-entry">
      <b>
        {row.number} · {date(row.day)} · {money(row.amount)} sale
      </b>
      <p>{row.name}</p>
      <p>
        {row.estimatedCost == null
          ? "No matching inventory cost"
          : "Estimated cost at current prices · " + money(row.estimatedCost)}
      </p>
      <label>
        Actual merchandise cost for the whole order (₹)
        <input
          required
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <label>
        <input required type="checkbox" /> I verified the original cost. This
        entry is final.
      </label>
      <button className="kd-solid" disabled={busy}>
        {busy ? "Saving…" : "Save cost"}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
export default function CostReview({ sales, request, refresh }) {
  const [limit, more] = useState(10);
  return (
    <>
      {sales.slice(0, limit).map((row) => (
        <Entry key={row.costOrder} {...{ row, request, refresh }} />
      ))}
      {sales.length > limit && (
        <button className="kd-link" onClick={() => more(limit + 10)}>
          Show more
        </button>
      )}
      {!sales.length && (
        <p>All website order costs are recorded for this period.</p>
      )}
    </>
  );
}
