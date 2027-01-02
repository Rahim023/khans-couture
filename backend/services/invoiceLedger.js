import Order from "../models/orders.js";

const validMoney = n => Number.isSafeInteger(n) && n >= 0;
const dateValid = v => v && Number.isFinite(new Date(v).getTime());
export const invoiceCancelled = r => String(r.status || "").toLowerCase() === "cancelled";

// All financial screens use a single row per issued invoice. The current
// adjusted invoice total includes tax/discounts/returns, not the order quote.
export function invoiceRow(r) {
  const d = r.invoice || {};
  const cancelled = invoiceCancelled(r) || d.cancelled === true;
  const history = Array.isArray(r.payments) ? r.payments : null;
  const historyPaid = history?.length && history.every(p => validMoney(p.amount))
    ? history.reduce((sum,p) => sum + p.amount, 0) : null;
  const total = validMoney(d.total) ? d.total
    : validMoney(d.paid) && validMoney(d.due) ? d.paid + d.due : null;
  const candidate = validMoney(r.paidPaise) ? r.paidPaise
    : validMoney(historyPaid) ? historyPaid
    : validMoney(d.paid) ? d.paid
    : total != null && validMoney(d.due) && d.due <= total ? total - d.due : null;
  const inconsistent = validMoney(r.paidPaise) && validMoney(historyPaid) && r.paidPaise !== historyPaid;
  const paid = !inconsistent && total != null && candidate != null && candidate <= total ? candidate : null;
  const due = cancelled ? 0 : total != null && paid != null ? total - paid : null;
  const methods = new Map();
  function add(method, amount) {
    if (Number.isSafeInteger(amount) && amount)
      methods.set(String(method || "Unallocated").toUpperCase(), (methods.get(String(method || "Unallocated").toUpperCase()) || 0) + amount);
  }
  if (history?.length) history.forEach(p => add(p.method, p.amount));
  else {
    Object.entries(d.payments || {}).forEach(([method, amount]) => add(method, amount));
    for (const event of d.activity || []) if (event.refund) add(event.method, -event.refund);
  }
  if (paid != null) add("Unallocated", paid - [...methods.values()].reduce((s, n) => s + n, 0));
  const stamp = dateValid(d.date) ? d.date : r.createdAt;
  const issued = dateValid(stamp) ? new Date(stamp).toISOString() : null;
  const local = issued ? new Date(Date.parse(issued) + 19800000).toISOString() : null;
  return {
    orderId:r.orderId, saleId:r.saleId, jobId:r.jobId,
    tab:r.saleId ? "sales" : "orders",
    status:cancelled ? "cancelled" : r.status,
    source:r.source, kind:r.kind,
    customerId:d.buyer?.customerId,
    buyerType:d.buyer?.type,
    number:d.number || r.invoiceNumber,
    date:issued, day:local?.slice(0,10), time:local?.slice(11,19),
    name:d.buyer?.name || r.customer?.name || r.contact,
    buyer:d.buyer?.name || r.customer?.name || r.contact,
    phone:d.buyer?.phone || r.customer?.phone || r.phone,
    total, paid, due, refunded:validMoney(d.refunded) ? d.refunded : 0,
    methods:paid == null ? [] : [...methods].filter(([,amount]) => amount).map(([method,amount])=>({method,amount})),
    items:(Array.isArray(d.lines) ? d.lines : []).map(l=>({name:l.name,sku:l.sku,qty:l.qty})),
  };
}

export function invoiceSummary(rows) {
  const active=rows.filter(r=>!invoiceCancelled(r));
  const sum=k=>active.reduce((s,r)=>s+(r[k] ?? 0),0);
  return { count:active.length, billed:sum("total"), received:sum("paid"), outstanding:sum("due"),
    unknown:active.filter(r=>r.total==null || r.paid==null || r.due==null).length,
    debtors:active.filter(r=>r.due>0).length, cancelled:rows.length-active.length };
}

export async function invoiceRegister(db) {
  const [web, jobs, pos] = await Promise.all([
    Order.find({ invoiceNumber: { $exists: true }, orderId: { $exists: true } })
      .select("+invoice invoiceNumber orderId paidPaise payments.amount payments.method status madeToOrder items.fulfilment createdAt customer")
      .lean(),
    db.query(`SELECT id AS "jobId",source,kind,contact,phone,"createdAt" AT TIME ZONE 'UTC' AS "createdAt",
      work->'invoice' AS invoice,work->>'orderId' AS "orderId",
      work->'payments' AS payments,work->>'stage' AS status FROM "Enquiry" WHERE work->'invoice' IS NOT NULL`),
    db.query(`SELECT i."saleId",i."invoiceNumber",i.snapshot AS invoice,s.status,
      s."createdAt" AT TIME ZONE 'UTC' AS "createdAt" FROM "Invoice" i JOIN "Sale" s ON s.id=i."saleId"`),
  ]);
  return [
    ...web.filter(o=>o.invoice).map(o=>({...o,source:"website",kind:o.madeToOrder
      ? o.items?.some(i=>i.fulfilment==="stock") ? "Mixed" : "On demand" : "Available"})),
    ...jobs.rows.filter(o=>o.invoice).map(o=>({...o,kind:o.kind==="bridal"?"Bridal":"Custom"})),
    ...pos.rows.filter(o=>o.invoice).map(o=>({...o,source:"showroom",kind:"POS"})),
  ].map(invoiceRow).sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
}
