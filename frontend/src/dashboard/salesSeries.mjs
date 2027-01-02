import {selectedInvoices,isCancelled} from "../studio/invoiceMetrics.mjs";
const DAY = 86400000;
const bin = (label) => ({ label, Showroom: 0, Website: 0, rows: [] });
export function series(d, channel) {
  const days = new Map();
  for (let t = Date.parse(d.start); t <= Date.parse(d.end); t += DAY) {
    const day = new Date(t).toISOString().slice(0, 10);
    days.set(day, {
      ...bin(day),
      hours: Array.from({ length: 15 }, (_, i) => bin(i + 9)),
    });
  }
  const issued=Array.isArray(d.invoices)?selectedInvoices(d,channel).filter(r=>!isCancelled(r)):null;
  for (const [source, rows] of issued ? [
    ["Showroom",issued.filter(r=>r.source==="showroom").map(r=>({...r,tab:"invoices",amount:r.total??0}))],
    ["Website",issued.filter(r=>r.source==="website").map(r=>({...r,tab:"invoices",amount:r.total??0}))],
  ] : [
    ["Showroom", d.lines],
    ["Website", d.website.sales],
  ]) {
    if (channel !== "Both" && channel !== source) continue;
    for (const row of rows) {
      const day = days.get(row.day);
      if (!day) continue;
      const hour = day.hours[Number(row.time?.split(":")[0]) - 9];
      for (const point of [day, hour]) {
        if (!point) continue;
        point[source] += row.net ?? row.amount;
        point.rows.push(row);
      }
    }
  }
  return [...days.values()];
}
export function leaders(d, channel, day, least = false) {
  const groups = new Map();
  function add(row) {
    if (day && row.day !== day) return;
    const id = row.product || row.sku || row.name;
    if (!groups.has(id))
      groups.set(id, { id, name: row.name || id, qty: 0, rows: [] });
    const group = groups.get(id);
    group.qty = Math.round((group.qty + row.qty) * 100) / 100;
    group.rows.push(row);
  }
  if (channel !== "Website") d.lines.forEach(add);
  if (channel !== "Showroom")
    for (const order of d.web) {
      for (const item of order.items)
        add({
          ...item,
          day: order.day,
          number: order.number,
          tab: "orders",
          kind: "Website",
        });
    }
  if (least)
    for (const item of d.stock || []) {
      if (
        !item.product ||
        groups.has(item.product) ||
        (channel === "Website" && item.online === false) ||
        (channel === "Showroom" && item.showroom === false)
      )
        continue;
      groups.set(item.product, {
        id: item.product,
        name: item.name,
        qty: 0,
        rows: [],
      });
    }
  return [...groups.values()]
    .filter((g) => (least ? g.qty >= 0 : g.qty > 0))
    .sort(
      (a, b) =>
        (least ? a.qty - b.qty : b.qty - a.qty) || a.name.localeCompare(b.name),
    )
    .slice(0, 5);
}
