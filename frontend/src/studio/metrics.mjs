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
      stats.push(["Processed", count("processed") + count("sale")]);
    if (["orders", "custom"].includes(tab))
      stats.push(
        ["In progress", count("processed")],
        ["Delivered", count("delivered")],
      );
    stats.push(["Cancelled", count("cancelled")]);
    const sales = rows.filter(
      ([, , , stage, value]) => stage !== "cancelled" && value != null,
    );
    stats.push([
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
