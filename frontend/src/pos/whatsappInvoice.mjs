export function invoiceChat(d) {
  const buyer = d.buyer;
  if (
    d.cancelled ||
    !buyer?.customerId ||
    buyer.customerId === "KC-WLK" ||
    buyer.type !== "Registered"
  )
    return null;
  const raw = String(buyer.phone || "").trim();
  const digits = raw.replace(/\D/g, "").replace(/^00/, "");
  const phone =
    digits.length === 10 && !raw.startsWith("+") && !raw.startsWith("00")
      ? "91" + digits
      : digits;
  return /^[1-9]\d{9,14}$/.test(phone) ? { phone } : null;
}
export function whatsappUrl({ phone, number, token }, origin) {
  if (!/^[1-9]\d{9,14}$/.test(phone) || !token || !/^[-\w]{43}$/.test(token))
    throw Error("Could not prepare the invoice link.");
  const text = [
    "Thank you for shopping with Khan’s Couture.",
    "Download your invoice " + number + " (PDF)",
    origin + "/invoice#" + token,
    "This private link expires in 7 days. Please keep it to yourself.",
  ].join("\n");
  return "https://wa.me/" + phone + "?text=" + encodeURIComponent(text);
}
