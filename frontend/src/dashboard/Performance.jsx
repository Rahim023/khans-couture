import React, { useState } from "react";
import {
  AreaChart,
  Area,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { format, parseISO, eachDayOfInterval, startOfWeek } from "date-fns";
import { ArrowUpRight, ImageOff } from "lucide-react";
export const sum = (rows, key) => rows.reduce((total, r) => total + r[key], 0);
const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
export const money = (n) =>
  n == null ? "Unavailable" : currency.format(n / 100);
export const date = (s) => format(parseISO(s), "d MMM yyyy");
const colors = [
  "#551927",
  "#bd8845",
  "#a66572",
  "#627b74",
  "#65507b",
  "#965a32",
];
export function by(rows, field, value) {
  const map = new Map();
  for (const r of rows) {
    const k = r[field];
    if (!map.has(k)) map.set(k, { name: k, value: 0, rows: [] });
    const bucket = map.get(k);
    bucket.rows.push(r);
    bucket.value += r[value];
  }
  return Array.from(map.values()).sort((a, b) => b.value - a.value);
}
const short = (n) =>
  Math.abs(n) >= 1e7
    ? "₹" + +(n / 1e7).toFixed(2) + "L"
    : Math.abs(n) >= 1e5
      ? "₹" + +(n / 1e5).toFixed(1) + "k"
      : money(n);
function tip({ active, payload }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <div className="kd-tip">
      <b>{p.label}</b>
      {payload.map((v) => (
        <p key={v.name} style={{ color: v.color }}>
          {v.name} · {money(v.value)}
        </p>
      ))}
    </div>
  );
}
export function Trend({ d, show }) {
  const [grain, set] = useState("Daily"),
    [hidden, hide] = useState("");
  const bins = new Map();
  const key = (t) =>
    grain === "Daily"
      ? t
      : grain === "Monthly"
        ? t.slice(0, 7)
        : format(startOfWeek(parseISO(t), { weekStartsOn: 1 }), "yyyy-MM-dd");
  for (const day of eachDayOfInterval({
    start: parseISO(d.start),
    end: parseISO(d.end),
  })) {
    const k = key(format(day, "yyyy-MM-dd"));
    if (!bins.has(k))
      bins.set(k, {
        label: format(day, grain === "Monthly" ? "MMM yy" : "d MMM"),
        sales: 0,
        paid: 0,
        rows: [],
      });
  }
  for (const r of [...d.lines, ...d.receipts]) {
    const p = bins.get(key(r.day));
    if (!p) continue;
    if (r.net != null) p.sales += r.net;
    else p.paid += r.amount;
    p.rows.push(r);
  }
  const data = [...bins.values()];
  const open = (p) =>
    show(
      "Transactions · " + p.label,
      p.rows.filter((r) => hidden !== (r.net != null ? "sales" : "paid")),
    );
  return (
    <article className="kd-panel kd-trend">
      <div className="kd-row">
        <h2>Sales &amp; payments</h2>
        <div className="kd-tabs">
          {["Daily", "Weekly", "Monthly"].map((g) => (
            <button key={g} aria-pressed={grain === g} onClick={() => set(g)}>
              {g}
            </button>
          ))}
        </div>
      </div>
      <div className="kd-legend">
        {["sales", "paid"].map((k, i) => (
          <button
            key={k}
            aria-pressed={hidden !== k}
            onClick={() => hide(hidden === k ? "" : k)}
          >
            <i style={{ background: colors[i] }} />
            {i ? "Payments received" : "Sales"}
          </button>
        ))}
      </div>
      <div className="kd-graph">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <AreaChart
            data={data}
            margin={{ left: 0, right: 16, top: 14, bottom: 0 }}
            onClick={(e) => {
              const p = data[e?.activeTooltipIndex];
              if (p) open(p);
            }}
          >
            <CartesianGrid vertical={false} stroke="#ede6df" />
            <XAxis
              axisLine={false}
              tickLine={false}
              dataKey="label"
              tickMargin={11}
              minTickGap={18}
              interval="preserveStartEnd"
              height={36}
              padding={{ left: 10, right: 12 }}
            />
            <YAxis
              tickFormatter={short}
              width={58}
              tickLine={false}
              axisLine={false}
              domain={[(n) => Math.min(n, 0), (n) => Math.max(n, 100)]}
            />
            <Tooltip content={tip} isAnimationActive={false} />
            {["sales", "paid"].map((k, i) => (
              <Area
                key={k}
                type="linear"
                dataKey={k}
                hide={hidden === k}
                name={i ? "Payments received" : "Sales"}
                stroke={colors[i]}
                strokeWidth={2.5}
                fill={colors[i]}
                fillOpacity={i ? 0 : 0.055}
                dot={
                  data.length <= 32
                    ? { r: 3, fill: "white", strokeWidth: 2 }
                    : false
                }
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <button
        className="kd-link"
        onClick={() =>
          show("Transactions", data.flatMap((p) => p.rows).reverse())
        }
      >
        View transactions <ArrowUpRight size={14} />
      </button>
    </article>
  );
}
function Breakdown({ items, onSelect }) {
  const total = sum(items, "value"),
    positive = items.every((i) => i.value >= 0);
  return items.map((item, i) => (
    <button className="kd-break" key={item.name} onClick={() => onSelect(item)}>
      <i style={{ background: colors[i % colors.length] }} />
      <span>{item.name}</span>
      <small>
        {positive && total > 0
          ? +((item.value / total) * 100).toFixed(1) + "%"
          : ""}
      </small>
      <b>{money(item.value)}</b>
    </button>
  ));
}
export function Mix({ d, show }) {
  const groups = by(d.lines, "collection", "net"),
    methods = by(d.receipts, "method", "amount"),
    top = by(d.lines, "sku", "qty")
      .filter((t) => t.value > 0)
      .slice(0, 3);
  const click = (item) => show(item.name, item.rows);
  const total = d.totals.sales,
    valid = total > 0 && groups.every((i) => i.value >= 0);
  const online = sum(d.web, "amount"),
    max = Math.max(0, total, online, 1);
  return (
    <div className="kd-three">
      <article className="kd-panel">
        <h2>Sales by collection</h2>
        <div className="kd-ring">
          {valid && (
            <PieChart width={152} height={152}>
              <Pie
                data={groups}
                nameKey="name"
                dataKey="value"
                innerRadius={48}
                outerRadius={68}
                paddingAngle={2}
                stroke="none"
                startAngle={90}
                endAngle={-270}
                isAnimationActive={false}
                onClick={(_, i) => click(groups[i])}
              >
                {groups.map((g, i) => (
                  <Cell key={g.name} fill={colors[i % colors.length]} />
                ))}
              </Pie>
            </PieChart>
          )}
          <div>
            <b>{short(total)}</b>
            <small>Net sales</small>
          </div>
        </div>
        <Breakdown items={groups} onSelect={click} />
        {!groups.length && <p>No merchandise sales in this period.</p>}
      </article>
      <article className="kd-panel">
        <h2>Payment methods</h2>
        <div className="kd-stack">
          {methods
            .filter((a) => a.value > 0)
            .map((a, i) => (
              <button
                title={a.name + " " + money(a.value)}
                aria-label={a.name}
                key={a.name}
                style={{ flex: a.value, background: colors[i] }}
                onClick={() => click(a)}
              />
            ))}
        </div>
        <Breakdown items={methods} onSelect={click} />
        {!methods.length && <p>No POS payments in this period.</p>}
        <h3>Sales by channel</h3>
        {[
          [total, "Showroom", d.lines],
          [online, "Online", d.web],
        ].map(([amount, label, rows], i) => (
          <button
            key={label}
            className="kd-bar"
            onClick={() => show(label, rows)}
          >
            {label}
            <span>
              <i
                style={{
                  width: Math.max(amount / max, 0) * 100 + "%",
                  background: colors[i],
                }}
              />
            </span>
            <b>{money(amount)}</b>
          </button>
        ))}
        <small>
          Online shows delivered orders by order date, separately from POS.
        </small>
        <button
          className="kd-link"
          onClick={() => show("Tailoring payments", d.deposits)}
        >
          Tailoring receipts · {money(sum(d.deposits, "amount"))}{" "}
          <ArrowUpRight size={14} />
        </button>
      </article>
      <article className="kd-panel kd-top">
        <div className="kd-row">
          <h2>Best sellers</h2>
          <small>Units sold</small>
        </div>
        {top.map(({ name, value, rows }) => {
          const l = rows[0];
          return (
            <button
              className="kd-product"
              key={name}
              onClick={() => show(l.name + " · " + name, rows)}
            >
              <span>
                {l.image ? (
                  <img
                    src={l.image}
                    alt=""
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                ) : (
                  <ImageOff size={18} />
                )}
              </span>
              <span>
                {l.name}
                <small>
                  {l.collection} · {name}
                </small>
              </span>
              <b>{value}</b>
            </button>
          );
        })}
        {!top.length && <p>No net units sold in this period.</p>}
        <button
          className="kd-cost"
          onClick={() => show("Current inventory", d.stock)}
        >
          Stock at cost
          <b>
            {money(d.totals.value)}
            {d.totals.unknown ? "*" : ""}
          </b>
          <ArrowUpRight size={16} />
        </button>
      </article>
    </div>
  );
}
