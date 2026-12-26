import test from "node:test";
import assert from "node:assert/strict";
import {
  validateWhatsAppNumber,
  generateWhatsAppUrl,
  formatEstimatedPrice,
  buildSingleProductMessage,
  buildCartOrderMessage,
  buildOutOfStockRequestMessage,
  formatMinorUnits,
} from "./whatsapp.js";

test("validates country-code WhatsApp numbers", () => {
  assert.equal(validateWhatsAppNumber("919876543210"), true);
  assert.equal(validateWhatsAppNumber("+91 98765 43210"), true);
  assert.equal(validateWhatsAppNumber("123"), false);
  assert.equal(validateWhatsAppNumber(""), false);
});

test("generates encoded WhatsApp URLs", () => {
  const url = generateWhatsAppUrl("Hello, Khan's Couture! & नमस्ते", "919876543210");
  assert.match(url, /^https:\/\/wa\.me\/919876543210\?text=/);
  assert.ok(url.includes("Khan"));
  assert.ok(url.includes("%26"));
});

test("formats INR, CAD and USD estimates", () => {
  assert.equal(formatEstimatedPrice(5999, "India"), "INR 5,999.00");
  assert.equal(formatEstimatedPrice(5999, "Canada"), "CA$96.76");
  assert.equal(formatEstimatedPrice(5999, "USA"), "US$72.28");
});

test("uses the displayed USD rate in cart enquiries", () => {
  const message = buildCartOrderMessage({
    items: [{ id: "KC-001", title: "Suit", price: 5999, quantity: 2 }],
    country: "USA",
    origin: "",
  });
  assert.match(message, /2 × US\$72\.28 = \*US\$144\.56\*/);
  assert.match(message, /Estimated Total: US\$144\.56/);
});

test("rounds converted unit price before calculating a line total", () => {
  const unitMinor = Math.round((8999 / 62) * 100);
  const lineMinor = unitMinor * 3;
  assert.equal(unitMinor, 14515);
  assert.equal(lineMinor, 43545);
  assert.equal(formatMinorUnits(lineMinor, "Canada"), "CA$435.45");
});

test("sums rounded CAD line totals to the grand total", () => {
  const items = [
    { quantity: 1, price: 899 },
    { quantity: 1, price: 8999 },
    { quantity: 3, price: 8999 },
  ];
  const totalMinor = items.reduce(
    (sum, item) => sum + Math.round((item.price / 62) * 100) * item.quantity,
    0
  );
  assert.equal(formatMinorUnits(totalMinor, "Canada"), "CA$595.10");
});

test("builds a single-product message with special characters", () => {
  const message = buildSingleProductMessage({
    product: { title: "Zehra & Velvet Suit", price: 5999, category: "Luxury" },
    productId: "KC-001",
    selectedColour: "Maroon & Gold",
    selectedSize: "M",
    quantity: 2,
    country: "India",
    productURL: "https://example.com/product/KC-001",
  });
  assert.match(message, /Zehra & Velvet Suit/);
  assert.match(message, /\*Line Subtotal:\* INR 11,998\.00/);
  assert.match(message, /\*Colour:\* Maroon & Gold/);
  assert.match(message, /Product Link:/);
});

test("builds a combined cart message and handles an empty cart", () => {
  assert.equal(buildCartOrderMessage({ items: [] }), "");
  const message = buildCartOrderMessage({
    items: [
      { id: "KC-001", title: "Zehra Luxury Suit", size: "M", colour: "Maroon", quantity: 1, price: 5999 },
      { id: "KC-002", title: "Velvet Kurti", size: "L", color: "Black", quantity: 2, price: 1500 },
    ],
    country: "India",
    origin: "https://example.com",
  });
  assert.match(message, /1\. Zehra Luxury Suit/);
  assert.match(message, /2\. Velvet Kurti/);
  assert.match(message, /2 × INR 1,500\.00 = \*INR 3,000\.00\*/);
  assert.match(message, /📦 Total Quantity: 3/);
  assert.match(message, /💰 \*Estimated Total: INR 8,999\.00\*/);
});

test("builds an out-of-stock request and supports missing size", () => {
  const message = buildOutOfStockRequestMessage({
    product: { title: "Unstitched No. 4" },
    productId: "KC-004",
    selectedColour: "Ivory",
    quantity: 1,
    productURL: "https://example.com/product/KC-004",
  });
  assert.match(message, /SPECIAL ORDER REQUEST/);
  assert.match(message, /\*Preferred Colour:\* Ivory/);
  assert.doesNotMatch(message, /\*Preferred Size:\*/);
});
