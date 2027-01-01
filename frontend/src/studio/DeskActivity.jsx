import { highlights } from "./metrics.mjs";
import React, { useState, useEffect, useRef } from "react";
import { api } from "../services/api";
import "./desk.css";

function useFeed(key, tab, fetchRows, event) {
  const [state, set] = useState({ data: {}, counts: {} }),
    previous = useRef({});
  useEffect(() => {
    if (!key) return;
    let stopped = false,
      busy = false;
    async function poll() {
      if (stopped || busy || document.hidden) return;
      busy = true;
      try {
        const data = await fetchRows();
        if (stopped) return;
        const counts = {};
        let refresh = false;
        for (const [section, rows] of Object.entries(data)) {
          if (section === "summary") continue;
          const id = key + "." + section;
          const current = Object.fromEntries(rows.map(([k, , v]) => [k, v]));
          const last = previous.current[id];
          let seen = last?.seen;
          try {
            seen = JSON.parse(localStorage.getItem(id)) || seen;
          } catch {}
          if (!seen || section === tab) {
            seen = current;
            try {
              localStorage.setItem(id, JSON.stringify(seen));
            } catch {}
          }
          counts[section] = rows.filter(([k, , v]) => seen[k] !== v).length;
          previous.current[id] = { seen, current };
          if (
            last &&
            (section === tab || event === "kc-member-update") &&
            (Object.keys(last.current).length !== rows.length ||
              rows.some(([k, , v]) => last.current[k] !== v))
          )
            refresh = true;
        }
        if (refresh) window.dispatchEvent(new Event(event));
        set({ data, counts });
      } catch {
        if (!stopped) set((s) => ({ ...s, offline: true }));
      } finally {
        busy = false;
      }
    }
    const timer = setInterval(poll, 15000);
    poll();
    window.addEventListener("focus", poll);
    document.addEventListener("visibilitychange", poll);
    window.addEventListener("kc-refresh-feed", poll);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("focus", poll);
      window.removeEventListener("kc-refresh-feed", poll);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [key, tab]);
  return state;
}
export function useDesk(request, user, tab, active) {
  return useFeed(
    active ? "kc.admin." + (user._id || user.email) : "",
    tab,
    () => request("/pos/activity", { cache: "no-store" }).then((r) => r.json()),
    "kc-desk-update",
  );
}
export function useMemberUpdates(tab) {
  let id;
  try {
    const u = JSON.parse(localStorage.getItem("user"));
    id = u?._id || u?.customerId || u?.email;
  } catch {}
  return useFeed(
    id && localStorage.getItem("token") ? "kc.customer." + id : "",
    tab,
    async () => (await api.get("/enquiries/activity")).data,
    "kc-member-update",
  ).counts;
}
const dates = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" });
const day = (ms) => dates.format(ms);
export function Trend({ feed, tab }) {
  const rows = feed.data.summary?.[tab] || feed.data[tab];
  if (!rows)
    return feed.offline &&
      ["custom", "enquiries", "orders", "users", "sales", "invoices"].includes(
        tab,
      ) ? (
      <small>Live counts unavailable. Retrying…</small>
    ) : null;
  const week = Array.from({ length: 7 }, (_, i) =>
    day(Date.now() - (6 - i) * 86400000),
  );
  const counts = new Map(week.map((d) => [d, 0]));
  for (const [, ms] of rows) {
    const d = day(ms);
    if (counts.has(d)) counts.set(d, counts.get(d) + 1);
  }
  const peak = Math.max(1, ...counts.values());
  const stats = highlights(tab, rows);
  return (
    <section className="kc-trend" aria-label="Activity over seven days">
      {stats.map(([label, value]) => (
        <div key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
        </div>
      ))}
      <figure aria-label="Daily count in India">
        {week.map((d) => (
          <div key={d} title={d + " · " + counts.get(d)}>
            <b>{counts.get(d)}</b>
            <i style={{ height: 2 + (23 * counts.get(d)) / peak }} />
            <span>{d.slice(-2)}</span>
          </div>
        ))}
      </figure>
      {feed.offline && <small>Updating…</small>}
    </section>
  );
}
