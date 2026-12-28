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
  for (const [source, rows] of [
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
export function leaders(d, channel, day) {
  const groups = new Map();
  function add(row) {
    if (day && row.day !== day) return;
    const id = row.product || row.sku || row.name;
    if (!groups.has(id))
      groups.set(id, { id, name: row.name || id, qty: 0, rows: [] });
    const group = groups.get(id);
    group.qty += row.qty;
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
  return [...groups.values()]
    .filter((g) => g.qty > 0)
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 5);
}
