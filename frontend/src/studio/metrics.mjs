export function matchesSupply(row, choice) {
  const o = row.web;
  if (!o) return choice === "make" && !!row.job;
  if (
    choice === "later" &&
    (row.later || o.parentEnquiry || o.deferred?.length)
  )
    return true;
  return o.items.some((item, index) => {
    const plan = item.fulfilment || o.consultationPlan?.[index];
    if (plan === "stock" && !o.orderId && !o.paymentRecorded)
      return choice === "stock" && !!item.available;
    if (plan) return plan === choice;
    if (o.orderId) return choice === (o.madeToOrder ? "make" : "stock");
    return choice === "stock" && item.available;
  });
}
export function highlights(tab, rows, now = Date.now()) {
  const labels = {
    enquiries: "Total enquiries",
    orders: "Total orders",
    custom: "Total custom orders",
    invoices: "Invoices",
    sales: "Sales",
    users: "Customers",
  };
  const count = (flag) => rows.filter(([, , , s]) => s === flag).length;
  const recent = rows.filter(
    ([, ms]) => ms > now - 86400000 && ms <= now,
  ).length;
  const stats = [
    [labels[tab] || "Records", rows.length],
    ["New · 24 hours", recent],
  ];
  if (tab !== "users") {
    if (tab === "enquiries")
      stats.push(["Pending", count("pending")],["Processed", count("processed") + count("sale")]);
    if (["orders", "custom"].includes(tab))
      stats.push(
        ["In progress", count("processed")],
        ["Delivered", count("delivered")],
      );
    stats.push(["Cancelled", count("cancelled")]);
    const sales = rows.filter(
      ([, , , stage, value]) => stage !== "cancelled" && value != null,
    );
    if(tab!=="enquiries") stats.push([
      "Sales · " + sales.length,
      new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }).format(sales.reduce((s, r) => s + r[4], 0) / 100),
    ]);
  }
  return stats;
}

// Enquiry status describes the conversion, not the production stage.
export function enquiryState(row) {
  if(String(row.status||"").toLowerCase()==="cancelled")return "Cancelled";
  if(row.job?.work?.invoice && row.job?.work?.orderId || row.web?.invoiceNumber && row.web?.orderId && row.web.status!=="Pending")return "Processed";
  return "Pending";
}
export function orderKind(row) {
  if(row.job)return row.job.kind==="bridal"?"Bridal":"Custom";
  if(row.web?.madeToOrder || row.web?.items?.some(i=>i.fulfilment==="make"))
    return row.web?.items?.some(i=>i.fulfilment==="stock")?"Mixed":"Made on demand";
  return "Available";
}
