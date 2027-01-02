import {invoiceTotals,selectedInvoices,isCancelled} from "../studio/invoiceMetrics.mjs";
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
  const m=d.merchandiseTotals||d.totals;
  const legacy = {
    salesRows,
    paymentRows,
    dueRows,
    sales: (store ? m.sales : 0) + sum(web, "amount"),
    paid: sum(paymentRows, "amount"),
    profit: incomplete
      ? null
      : (store ? d.totals.profit : 0) + sum(known, "profit"),
    estimated,
    missingCosts,
    due: sum(dueRows, "due"),
    unknown: online ? w.unknownBalances : 0,
    todaySales: (store ? m.todaySales : 0) + (online ? w.todaySales : 0),
    todayPaid: (store ? m.todayPaid : 0) + (online ? w.todayPaid : 0),
  };
  if (!Array.isArray(d.invoices)) return legacy;
  const invoices=selectedInvoices(d,channel), active=invoices.filter(r=>!isCancelled(r));
  const t=invoiceTotals(invoices);
  const asDetail=(r,amount)=>({...r,tab:"invoices",amount});
  const today=invoiceTotals(active.filter(r=>r.day===d.today));
  return {
    ...legacy,
    invoices, salesRows:active.map(r=>asDetail(r,r.total)),
    paymentRows:active.filter(r=>r.paid!=null).map(r=>asDetail(r,r.paid)),
    dueRows:active.filter(r=>r.due>0).map(r=>({...r,tab:"invoices"})),
    profitRows:salesRows,
    sales:t.billed, paid:t.received, due:t.outstanding, unknown:t.unknown,
    todaySales:today.billed,todayPaid:today.received,
    count:t.count,debtors:t.debtors,
    allDueRows:d.invoices.filter(r=>!isCancelled(r)&&r.due>0&&(channel==="Both"||r.source===channel.toLowerCase())).map(r=>({...r,tab:"invoices"})),
    // Tailoring and made-on-demand costs are not complete merchandise margins.
    uncosted:active.filter(r=>["Custom","Bridal"].includes(r.kind)).length,
    capital:d.totals.value,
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
