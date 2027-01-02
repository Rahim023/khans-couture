export const isCancelled = r => String(r.status || "").toLowerCase() === "cancelled";
export function invoiceStatus(r) {
  if (isCancelled(r)) return "cancelled";
  if (String(r.status || "").toLowerCase() === "returned") return "returned";
  if (r.due == null) return "unknown";
  return r.due > 0 ? "outstanding" : "paid";
}
export function invoiceTotals(rows) {
  const active=rows.filter(r=>!isCancelled(r));
  const sum=k=>active.reduce((n,r)=>n+(r[k]??0),0);
  return {count:active.length,billed:sum("total"),received:sum("paid"),outstanding:sum("due"),
    unknown:active.filter(r=>r.total==null||r.paid==null||r.due==null).length,
    debtors:active.filter(r=>r.due>0).length,cancelled:rows.length-active.length};
}
export function selectedInvoices(d,channel) {
  return (d.invoices||[]).filter(r=>r.day>=d.start&&r.day<=d.end&&(channel==="Both"||r.source===channel.toLowerCase()));
}
