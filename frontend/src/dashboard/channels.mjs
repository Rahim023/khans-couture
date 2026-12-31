const sum = (rows, key) => rows.reduce((v, row) => v + row[key], 0);
export function performanceFor(d, channel) {
  const store = channel !== "Website",
    online = channel !== "Showroom";
  const w = d.website;
  const web = online ? w.sales : [],
    lines = store ? d.lines : [];
  const salesRows = [...lines, ...web];
  const paymentRows = [
    ...(store ? d.receipts : []),
    ...(online ? w.receipts : []),
  ];
  const dueRows = [
    ...(store ? d.balances.filter((r) => r.kind === "POS") : []),
    ...(online ? w.balances : []),
  ];
  const known = web.filter((o) => o.profit != null);
  const missingCosts = web.length - known.length;
  const estimated = salesRows.some((o) => o.estimatedCost != null);
  const incomplete =
    (store && d.totals.profit == null) ||
    (missingCosts && !known.length && !lines.length);
  return {
    salesRows,
    paymentRows,
    dueRows,
    sales: (store ? d.totals.sales : 0) + sum(web, "amount"),
    paid: sum(paymentRows, "amount"),
    profit: incomplete
      ? null
      : (store ? d.totals.profit : 0) + sum(known, "profit"),
    estimated,
    missingCosts,
    due: sum(dueRows, "due"),
    unknown: online ? w.unknownBalances : 0,
    todaySales: (store ? d.totals.todaySales : 0) + (online ? w.todaySales : 0),
    todayPaid: (store ? d.totals.todayPaid : 0) + (online ? w.todayPaid : 0),
  };
}
export function hoursFor(rows, day) {
  const bins = Array.from({ length: 24 }, (_, h) => ({
    label: String(h).padStart(2, "0") + ":00",
    store: 0,
    web: 0,
    rows: [],
  }));
  for (const r of rows) {
    if (r.day !== day || !r.time) continue;
    const bin = bins[Number(r.time.slice(0, 2))];
    if (!bin || r.qty < 0) continue;
    bin[r.net == null ? "web" : "store"] += r.net ?? r.amount;
    bin.rows.push(r);
  }
  for (const b of bins) {
    b.rows.sort((a, b) => a.time.localeCompare(b.time));
    b.total = b.store + b.web;
    b.orders = new Set(b.rows.map((r) => r.kind + ":" + r.number)).size;
  }
  return bins;
}
