import React from "react";
import { PieChart, Pie, Cell } from "recharts";
import { format, parseISO } from "date-fns";
import { ArrowUpRight } from "lucide-react";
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
export function Mix({ d, show, children }) {
  const groups = by(d.lines, "collection", "net"),
    methods = by(d.receipts, "method", "amount");
  const click = (item) => show(item.name, item.rows);
  const total = d.totals.sales,
    valid = total > 0 && groups.every((i) => i.value >= 0);
  const online = sum(d.website.sales, "amount"),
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
          [online, "Website", d.website.sales],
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
          Confirmed website order value by request date. Website best sellers use deliveries.
        </small>
        <button
          className="kd-link"
          onClick={() => show("Tailoring payments", d.deposits)}
        >
          Tailoring receipts · {money(sum(d.deposits, "amount"))}{" "}
          <ArrowUpRight size={14} />
        </button>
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
      {children}
    </div>
  );
}

export function OrdersSummary({d,show}) {
  const {walk, registered} = d.customers;
  const total = walk + registered;
  return <div className="kd-three kd-summary">
    {["regular","bridal"].map(kind=>{
      const rows=d.bookings[kind], title=kind==="regular"?"Custom orders":"Bridal orders";
      const receipts=d.deposits.filter(r=>r.service===kind);
      return <article className="kd-panel" key={kind}>
        <h2>{title}</h2>
        <button className="kd-row" onClick={()=>show(title, rows)}>Booked <b>{rows.length}</b></button>
        <button className="kd-row" onClick={()=>show(title+" · Payments",receipts)}>Received <b>{money(sum(receipts,"amount"))}</b></button>
      </article>
    })}
    <article className="kd-panel">
      <h2>Customer types</h2>
      {total ? <>
        <div className="kd-stack" aria-hidden="true"><span style={{width:registered/total*100+"%",background:colors[0]}}/><span style={{flex:1,background:colors[1]}}/></div>
        <div className="kd-row"><span>Registered · {registered}</span><span>Walk-in · {walk}</span></div>
        <small>Product purchases, including website deliveries</small>
      </> : <p>No purchases in this period.</p>}
    </article>
  </div>
}
