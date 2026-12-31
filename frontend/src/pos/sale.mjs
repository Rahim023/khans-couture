export const emptySale = () => ({
  lines: [],
  customer: "walk",
  name: "",
  phone: "",
  stitching: "",
  extra: "",
  discount: "",
  tax: "",
  notes: "",
  payments: { Cash: "", UPI: "", Card: "" },
});

export function catalogue(products) {
  return products
    .filter(
      (p) =>
        !p.isDemo &&
        (!p.status || p.status === "published") &&
        p.salesChannels?.showroom !== false,
    )
    .flatMap((p) =>
      (p.balances || [])
        .filter((b) => b.id && b.sku)
        .map((b) => ({
          id: b.id,
          sku: b.sku,
          name: p.title,
          code: p.productCode,
          image: p.img,
          option: [b.size, b.colour].filter(Boolean).join(" / "),
          price: p.price,
          sellingUnit: p.sellingUnit,
          collections: p.collections || [],
          available:
            Math.max(0, Math.round((Number(b.quantity) - Number(b.reserved))*100)/100) ||
            0,
        })),
    );
}

// All amounts in a calculated bill are integer paise.
export function paise(value) {
  if (value === "") return 0;
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(String(value)))
    throw Error(
      "Enter a positive amount or zero with up to two decimal places.",
    );
  return Math.round(Number(value) * 100);
}
export function bill(sale, rows) {
  const current = new Map(rows.map((row) => [row.id, row]));
  const lines = sale.lines.map((line) => {
    const row = current.get(line.id);
    if (
      !row ||
      row.sku !== line.sku ||
      row.option !== line.option ||
      Number(row.price) !== Number(line.price)
    )
      throw Error(line.sku + " changed. Remove it and add it again.");
    if (
      !Number.isFinite(line.qty) || (row.sellingUnit==="metre" ? !/^\d+(\.\d{1,2})?$/.test(String(line.qty)) : !Number.isInteger(line.qty)) ||
      line.qty <= 0 ||
      line.qty > row.available
    )
      throw Error(
        line.sku + " has " + row.available + " available. Adjust the quantity.",
      );
    const unit = paise(row.price),
      gross = Math.round(unit * Math.round(line.qty*100)/100),
      discount = paise(line.discount);
    if (!unit || !Number.isSafeInteger(gross))
      throw Error("Check the price and quantity for " + line.sku + ".");
    if (discount > gross)
      throw Error("Discount exceeds the line total for " + line.sku + ".");
    return { ...line, gross, net: gross - discount };
  });
  const sum = (k) => lines.reduce((v, l) => v + l[k], 0);
  const gross = sum("gross"),
    net = sum("net"),
    fees = paise(sale.stitching) + paise(sale.extra);
  const discount = paise(sale.discount),
    rate = paise(sale.tax);
  if (rate > 10000) throw Error("Tax rate must be between 0 and 100%.");
  if (discount > net + fees) throw Error("Bill discount exceeds the subtotal.");
  const base = net + fees - discount;
  if (!Number.isSafeInteger(base * 10000))
    throw Error("Bill amount too large.");
  const tax = Math.round((base * rate) / 10000),
    total = base + tax;
  const paid = Object.values(sale.payments).reduce((n, v) => n + paise(v), 0);
  if (paid > total)
    throw Error("Payment exceeds the total. Adjust the payment amounts.");
  return {
    lines,
    gross,
    fees,
    discount: gross - net + discount,
    tax,
    total,
    paid,
    due: total - paid,
  };
}
