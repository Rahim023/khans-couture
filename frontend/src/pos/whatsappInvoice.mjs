export function invoiceChat(d, money, date) {
  const buyer = d.buyer;
  if (
    d.cancelled ||
    !buyer?.customerId ||
    buyer.customerId === "KC-WLK" ||
    buyer.type === "Walk-in"
  )
    return null;
  const raw = String(buyer.phone || "").trim();
  const digits = raw.replace(/\D/g, "").replace(/^00/, "");
  const phone =
    digits.length === 10 && !raw.startsWith("+") ? "91" + digits : digits;
  if (!/^[1-9]\d{9,14}$/.test(phone)) return null;
  const heading = [
    d.shop?.name || "Khan’s Couture",
    "Invoice " + d.number,
    date(d.date),
    "Bill to " + buyer.name,
  ];
  const totals = [
    "Total " + money(d.total),
    "Net paid " + money(d.paid),
    "Balance " + money(d.due),
  ];
  const lines = d.lines.map(
    (l) =>
      [l.name, l.option, l.sku].filter(Boolean).join(" · ") +
      " × " +
      l.qty +
      " — " +
      money(l.net),
  );
  if (d.stitching) lines.push("Stitching " + money(d.stitching));
  if (d.extra) lines.push("Other charges " + money(d.extra));
  if (d.billDiscount) lines.push("Bill discount − " + money(d.billDiscount));
  if (d.tax) lines.push("Tax " + money(d.tax));
  const message = [
    ...heading,
    ...lines,
    ...totals,
    "Thank you for shopping with us.",
  ].join("\n");
  const needsPdf =
    encodeURIComponent(message).length > 1650 ||
    !!d.activity?.some((a) => a.type !== "payment");
  const text = needsPdf
    ? [...heading, ...totals, "The full invoice is available as a PDF."].join(
        "\n",
      )
    : message;
  return {
    phone,
    needsPdf,
    url: "https://wa.me/" + phone + "?text=" + encodeURIComponent(text),
  };
}
