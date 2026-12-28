import React, { useState, useMemo } from "react";
import ActivityRibbon from "./ActivityRibbon";
import { hoursFor } from "./channels.mjs";
import { date, money } from "./Performance";
const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});
export default function Hourly({ d, channel, show }) {
  const [day, choose] = useState(d.end),
    [hour, select] = useState(null);
  const bins = useMemo(
    () =>
      hoursFor(
        [
          ...(channel === "Website" ? [] : d.lines),
          ...(channel === "Showroom" ? [] : d.website.sales),
        ],
        day,
      ),
    [d, channel, day],
  );
  const [store, web] = useMemo(
    () =>
      ["store", "web"].map((k) =>
        bins.map((b) => ({ label: b.label, value: b[k] / 100 })),
      ),
    [bins],
  );
  const peak = bins.reduce((a, b) => (b.total > a.total ? b : a));
  const i = hour ?? (peak.total ? bins.indexOf(peak) : 12),
    b = bins[i];
  const website = channel === "Website",
    both = channel === "Both";
  return (
    <article className="kd-panel kd-hours">
      <div className="kd-row">
        <h2>Sales by hour</h2>
        <label>
          Day · IST{" "}
          <input
            type="date"
            min={d.start}
            max={d.end}
            value={day}
            onChange={(e) => {
              const v = e.target.value;
              if (v >= d.start && v <= d.end) {
                choose(v);
                select(null);
              }
            }}
          />
        </label>
      </div>
      <div className="kd-hour-key">
        {channel !== "Website" && (
          <span>
            Showroom <b>{money(b.store)}</b>
          </span>
        )}
        {channel !== "Showroom" && (
          <span className="kd-web-key">
            Website <b>{money(b.web)}</b>
          </span>
        )}
        {both && (
          <span>
            Total <b>{money(b.total)}</b>
          </span>
        )}
      </div>
      <ActivityRibbon
        data={website ? web : store}
        comparison={both ? web : undefined}
        label={website ? "Website orders" : "Showroom sales"}
        unit=""
        index={i}
        onIndexChange={select}
        color={website ? "#ad7229" : "#661d34"}
        height={155}
        width="100%"
        formatValue={rupees.format}
      />
      <div className="kd-row">
        <strong>
          {peak.total
            ? "Peak sales · " +
              peak.label +
              "–" +
              peak.label.slice(0, 2) +
              ":59 · " +
              money(peak.total)
            : "No sales recorded on this day"}
        </strong>
        <button
          className="kd-link"
          disabled={!b.rows.length}
          onClick={() => show(date(day) + " · " + b.label + " IST", b.rows)}
        >
          {b.label} · {b.orders}{" "}
          {b.orders === 1 ? "transaction" : "transactions"}
        </button>
      </div>
      <small>
        Drag across the graph or use arrow keys. Select a transaction count for
        exact times. Sales before returns, by invoice and confirmed website
        order time.
      </small>
    </article>
  );
}
