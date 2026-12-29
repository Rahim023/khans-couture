import test from "node:test";
import assert from "node:assert/strict";
import { performanceFor, hoursFor } from "./channels.mjs";
import { invoiceChat, whatsappUrl } from "../pos/whatsappInvoice.mjs";
test("POS and website revenue, profit, collections and current balances", () => {
  const day = "2026-12-27",
    time = "12:14:56";
  const d = {
    totals: { sales: 500, profit: 200, todaySales: 500, todayPaid: 250 },
    lines: [{ number: "POS", net: 500, day, time, qty: 1 }],
    receipts: [{ amount: 250 }],
    balances: [
      { kind: "POS", due: 250 },
      { kind: "Tailoring", due: 5000 },
    ],
    website: {
      sales: [{ number: "WEB", amount: 600, day, time, profit: 400 }],
      todaySales: 600,
      todayPaid: 50,
      receipts: [{ amount: 50 }],
      balances: [{ due: 550 }],
    },
  };
  const both = performanceFor(d, "Both");
  assert.deepEqual(
    [both.sales, both.paid, both.due, both.profit],
    [1100, 300, 800, 600],
  );
  assert.equal(performanceFor(d, "Website").sales, 600);
  assert.equal(performanceFor(d, "Showroom").sales, 500);
  const hours = hoursFor(
    [...both.salesRows, { day, time, net: -200, qty: -1 }],
    day,
  );
  assert.equal(hours[12].total, 1100);
  assert.equal(hours[12].orders, 2);
  d.website.sales[0].profit = null;
  assert.equal(performanceFor(d, "Both").profit, 200);
  assert.equal(performanceFor(d, "Both").missingCosts, 1);
  assert.equal(performanceFor(d, "Website").profit, null);
  assert.equal(performanceFor(d, "Showroom").profit, 200);
});
test("Walk-in and cancelled invoices never get WhatsApp links", () => {
  const buyer = { type:"Registered", customerId: "KC-101", name: "Guest", phone: "9876543210" };
  const data = {
    buyer,
    number: "KC-01",
    lines: [{ name: "Silk", sku: "A", qty: 1, net: 5000 }],
    total: 5000,
    paid: 3000,
    due: 2000,
  };
  const chat = invoiceChat(data, String, String);
  assert.equal(chat.phone, "919876543210");
  const token="a".repeat(43);
  const url=new URL(whatsappUrl({...chat,number:data.number,token},"https://khanscouture.com"));
  assert.equal(url.pathname,"/919876543210");
  assert.ok(url.searchParams.get("text").includes("https://khanscouture.com/invoice#"+token));
  assert.doesNotMatch(url.searchParams.get("text"),/Silk|Guest/);
  assert.equal(invoiceChat({ ...data, cancelled: true }, String, String), null);
  assert.equal(
    invoiceChat(
      { ...data, buyer: { ...buyer, customerId: "KC-WLK" } },
      String,
      String,
    ),
    null,
  );
});
