import {isCancelled,invoiceTotals} from "../studio/invoiceMetrics.mjs";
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
export function Mix({ d, channel="Both", invoices, show, children }) {
  const active=(invoices||[]).filter(r=>!isCancelled(r));
  const groups = by(channel==="Website"?[]:d.lines, "collection", "net"),
    methods = by(invoices ? active.flatMap(r=>(r.methods||[]).map(m=>({...r,...m,tab:"invoices"}))) : d.receipts, "method", "amount");
  const click = (item) => show(item.name, item.rows);
  const total = sum(groups,"value"),
    valid = total > 0 && groups.every((i) => i.value >= 0);
  const channelRows = (source) => active.filter(r=>r.source===source).map(r=>({...r,amount:r.total,tab:"invoices"}));
  const showroom=invoiceTotals(channelRows("showroom")).billed, online=invoiceTotals(channelRows("website")).billed,
    max=Math.max(1,showroom,online);
  return (
    <div className="kd-three">
      <article className="kd-panel">
        <h2>POS merchandise by collection</h2>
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
            <small>POS net sales</small>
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
        {!methods.length && <p>No recorded payments on these invoices.</p>}
        <h3>Sales by channel</h3>
        {[
          [showroom, "Showroom", channelRows("showroom")],
          [online, "Website", channelRows("website")],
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
        <small>Issued invoice totals, including custom and bridal orders.</small>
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

export function OrdersSummary({d,invoices,show}) {
  const active=(invoices||[]).filter(r=>!isCancelled(r));
  const customerRows=active.filter(r=>r.buyerType || r.customerId || r.buyer);
  const walk=customerRows.filter(r=>r.buyerType==="Walk-in"||r.customerId==="KC-WLK"||r.buyer==="Walk-in customer").length;
  const registered=customerRows.length-walk;
  return <div className="kd-three kd-summary">
    {["Custom","Bridal"].map(kind=>{
      const rows=active.filter(r=>r.kind===kind).map(r=>({...r,tab:"invoices",amount:r.total}));
      const totals=invoiceTotals(rows);
      return <article className="kd-panel" key={kind}>
        <h2>{kind} orders</h2>
        <button className="kd-row" onClick={()=>show(kind+" invoices",rows)}>Invoiced <b>{totals.count} · {money(totals.billed)}</b></button>
        <button className="kd-row" onClick={()=>show(kind+" payments",rows.map(r=>({...r,amount:r.paid})))}>Received <b>{money(totals.received)}</b></button>
        <button className="kd-row" onClick={()=>show(kind+" outstanding",rows.filter(r=>r.due>0).map(r=>({...r,amount:r.due})))}>Outstanding <b>{money(totals.outstanding)}</b></button>
      </article>
    })}
    <article className="kd-panel">
      <h2>Invoice activity</h2>
      <div className="kd-stack" aria-hidden="true">{registered>0&&<span style={{flex:registered,background:colors[0]}}/>}{walk>0&&<span style={{flex:walk,background:colors[1]}}/>}</div>
      <button className="kd-row" onClick={()=>show("Issued invoices",active.map(r=>({...r,tab:"invoices",amount:r.total})))}>Customer invoices <b>{registered}</b></button>
      <div className="kd-row"><span>Walk-in invoices</span><b>{walk}</b></div>
      <small>{active.length} active invoices, not unique customers</small>
    </article>
  </div>;
}
