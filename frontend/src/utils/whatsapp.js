import {currentShop} from "../business/shop";
export const validateWhatsAppNumber = (number) =>
  /^\d{7,15}$/.test(String(number || "").replace(/\D/g, ""));

export const getWhatsAppNumber = () =>
  String(currentShop().whatsapp || "").replace(/\D/g, "");

export const getPublicSiteUrl = () => {
  const configured = String(import.meta.env?.VITE_PUBLIC_SITE_URL || "").trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, "");
  }
  return "";
};

export const getCustomerName = (user) => {
  if (!user) return "";
  return String(
    user.fullName ||
    user.name ||
    user.username ||
    user.customerName ||
    ""
  ).trim();
};

export const getCountryAndCurrency = (country = "India") => {
  if (country === "Canada") return { country: "Canada", currency: "CAD", symbol: "CA$" };
  if (country === "USA") return { country: "USA", currency: "USD", symbol: "US$" };
  return { country: "India", currency: "INR", symbol: "₹" };
};

const inrToMinorUnits = (priceINR, country = "India") => {
  const numericPrice = Number(priceINR || 0);
  if (!Number.isFinite(numericPrice)) return 0;
  let converted;
  if (country === "Canada") converted = numericPrice * (1/currentShop().cad);
  else if (country === "USA") converted = numericPrice * (1/currentShop().usd);
  else converted = numericPrice;
  return Math.round(converted * 100);
};

export const formatMinorUnits = (minorUnits, country = "India") => {
  const { symbol } = getCountryAndCurrency(country);
  const major = (Number(minorUnits || 0) / 100).toFixed(2);
  if (country === "India") {
    return `INR ${Number(major).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `${symbol}${major}`;
};

export const formatEstimatedPrice = (priceINR, country = "India") => {
  return formatMinorUnits(inrToMinorUnits(priceINR, country), country);
};

export const generateWhatsAppUrl = (message, number = getWhatsAppNumber()) => {
  if (!validateWhatsAppNumber(number)) return "";
  return `https://wa.me/${number}?text=${encodeURIComponent(String(message || ""))}`;
};

export const buildSingleProductMessage = ({
  product,
  productId,
  selectedColour,
  selectedSize,
  quantity = 1, stitching=false,
  country = "India",
  productURL,
  customerName,
}) => {
  const countryInfo = getCountryAndCurrency(country);
  const unitMinor = inrToMinorUnits(product?.price, country);
  const lineMinor = unitMinor * Math.max(0, Number(quantity) || 0);
  const lines = [
    "*Assalamu Alaikum, Khan's Couture!*",
    "",
    "*🛍️ NEW ORDER ENQUIRY*",
    "",
  ];
  if (customerName) lines.push(`*Customer:* ${customerName}`);
  lines.push(
    `*Country:* ${countryInfo.country}`,
    `*Currency:* ${countryInfo.currency}`,
    "",
    `*Product:* ${product?.title || "Unknown product"}`
  );
  const code = product?.sku || product?.skuCode || product?.productCode || product?.code || productId;
  if (code) lines.push(`*Product Code:* ${code}`);
  if (product?.collection || product?.category || product?.section) {
    lines.push(`*Collection:* ${product.collection || product.category || product.section}`);
  }
  if (product?.fabric) lines.push(`*Fabric:* ${product.fabric}`);
  if (selectedColour) lines.push(`*Colour:* ${selectedColour}`);
  if (selectedSize) lines.push(`*Size:* ${selectedSize}`);
  lines.push(
    `*Quantity:* ${quantity}${product?.sellingUnit==="metre"?" m":""}${stitching?" · Stitching requested (quote separately)":""}`,
    `*Unit Price (estimated):* ${formatMinorUnits(unitMinor, country)}`,
    `*Line Subtotal:* ${formatMinorUnits(lineMinor, country)}`
  );
  if (productURL) lines.push("", `*Product Link:* ${productURL}`);
  lines.push(
    "",
    "Please confirm availability, final price and delivery details.",
    "",
    "*Thank you.*"
  );
  return lines.join("\n");
};

export const buildCartOrderMessage = ({
  items = [],
  country = "India",
  origin = getPublicSiteUrl(),
  customerName,
}) => {
  const validItems = items.filter((item) => item && Number(item.quantity) > 0);
  if (validItems.length === 0) return "";

  const countryInfo = getCountryAndCurrency(country);
  const lines = [
    "*Assalamu Alaikum, Khan's Couture!*",
    "",
    "*🛍️ NEW ORDER ENQUIRY*",
  ];
  if (customerName) lines.push("", `Customer: ${customerName}`);
  lines.push("", `Country: ${countryInfo.country}`, `Currency: ${countryInfo.currency}`, "", "━━━━━━━━━━━━━━━━");

  validItems.forEach((item, index) => {
    lines.push("", `*${String(index + 1).padStart(2, "0")}. ${item.title || item.name || "Unknown product"}*`);
    const productId = item.productId || item.id || item._id;
    const code = item.sku || item.skuCode || item.productCode || item.code || productId;
    if (code) lines.push(`Code: ${code}`);
    const size = String(item.size || "").trim();
    if (size && !["standard", "not applicable", "n/a", "none"].includes(size.toLowerCase())) {
      lines.push(`Size: ${size}`);
    }
    const colour = String(item.colour || item.color || "").trim();
    if (colour) lines.push(`Colour: ${colour}`);
    const quantity = Number(item.quantity);
    const unitMinor = inrToMinorUnits(item.price || 0, country);
    const lineMinor = unitMinor * quantity;
    if(item.stitching)lines.push("Stitching requested · quote separately");
    lines.push(`${quantity}${item.sellingUnit==="metre"?" m":""} × ${formatMinorUnits(unitMinor, country)} = *${formatMinorUnits(lineMinor, country)}*`);
    if (origin && productId) {
      const slug = item.slug
        ? `/signature/${encodeURIComponent(item.slug)}`
        : `/product/${encodeURIComponent(productId)}`;
      lines.push(`🔗 ${origin}${slug}`);
    }
  });

  const totalItems = validItems.reduce((sum, item) => sum + (item.sellingUnit==="metre"?1:Number(item.quantity)), 0);
  const estimatedGrandMinor = validItems.reduce(
    (sum, item) => sum + Math.round(inrToMinorUnits(item.price || 0, country) * Math.round(Number(item.quantity)*100)/100),
    0
  );
  lines.push(
    "",
    "━━━━━━━━━━━━━━━━",
    "",
    `📦 Total Quantity: ${totalItems}`,
    `💰 *Estimated Total: ${formatMinorUnits(estimatedGrandMinor, country)}*`,
    "",
    "Please confirm availability, final pricing",
    "and delivery details.",
    "",
    "Thank you!"
  );
  return lines.join("\n");
};

export const buildOutOfStockRequestMessage = ({
  product,
  productId,
  selectedColour,
  selectedSize,
  quantity = 1, stitching=false,
  productURL,
  customerName,
  country = "India",
}) => {
  const countryInfo = getCountryAndCurrency(country);
  const lines = [
    "*Assalamu Alaikum, Khan's Couture!*",
    "",
    "*📦 SPECIAL ORDER REQUEST*",
    "",
  ];
  if (customerName) lines.push(`*Customer:* ${customerName}`);
  lines.push(
    `*Country:* ${countryInfo.country}`,
    `*Currency:* ${countryInfo.currency}`,
    "",
    `*Product:* ${product?.title || "Unknown product"}`
  );
  const code = product?.sku || product?.skuCode || product?.productCode || product?.code || productId;
  if (code) lines.push(`*Product Code:* ${code}`);
  if (selectedColour) lines.push(`*Preferred Colour:* ${selectedColour}`);
  if (selectedSize) lines.push(`*Preferred Size:* ${selectedSize}`);
  lines.push(`*Quantity:* ${quantity}${product?.sellingUnit==="metre"?" m":""}${stitching?" · Stitching requested (quote separately)":""}`);
  if (productURL) lines.push("", `*Product Link:* ${productURL}`);
  lines.push(
    "",
    "Could you confirm whether this design can be recreated, along with its estimated price and delivery time?",
    "",
    "*Thank you.*"
  );
  return lines.join("\n");
};

export const copyOrderMessage = async (message) => {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(message);
    return true;
  }

  const textarea = document.createElement("textarea");
  textarea.value = message;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  document.body.removeChild(textarea);
  return copied;
};

export const openWhatsApp = (message) => {
  if (!validateWhatsAppNumber(getWhatsAppNumber())) return false;
  const url = generateWhatsAppUrl(message);
  window.location.assign(url);
  return true;
};
