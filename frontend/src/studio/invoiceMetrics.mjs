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

// Channel and fulfilment are independent of the issued invoice number.
// The legacy backend names remain recognized during a rolling deployment.
export const invoiceTypes = {
  showroom: ["Stock sale", "Custom order", "Bridal"],
  website: ["Stock sale", "Custom order", "Bridal", "On demand", "Mixed"],
};
export function invoiceType(row) {
  return ({ POS:"Stock sale", Available:"Stock sale", Custom:"Custom order" })[row.kind] || row.kind || "Unclassified";
}
export function invoiceTypeOptions(channel) {
  return invoiceTypes[channel] || [...new Set([...invoiceTypes.showroom,...invoiceTypes.website])];
}
export function matchesInvoice(row, filters, sales = false) {
  const channel = sales ? "showroom" : filters.channel;
  const day = row.day || (row.date ? new Date(row.date).toLocaleDateString("sv-SE",{timeZone:"Asia/Kolkata"}) : "");
  return (!channel || row.source===channel) &&
    (!filters.kind || invoiceType(row)===filters.kind) &&
    (!filters.status || invoiceStatus(row)===filters.status) &&
    (!filters.from || !!day && day>=filters.from) &&
    (!filters.to || !!day && day<=filters.to) &&
    [row.number,row.legacyNumber,row.name,row.orderId,row.customerId,row.phone].join(" ").toLowerCase()
      .includes(filters.search?.trim().toLowerCase() || "");
}
