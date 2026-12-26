// Optional local integration run. Requires Playwright with Chromium,
// disposable mongod on 127.0.0.1:27991 and an unused local port 5000.
// Serve the frontend on http://127.0.0.1:5189 with VITE_API_URL=http://127.0.0.1:5000/api
// and VITE_WHATSAPP_NUMBER=14165550123. Run node tests/customer.browser.mjs from backend.
// Only synthetic records are written to a new random test database.
import mongoose from "mongoose";
import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import User from "../models/User.js";
import Order from "../models/orders.js";
import Product from "../models/Products.js";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
Object.assign(process.env, {
  NODE_ENV: "test",
  JWT_SECRET: randomUUID(),
  KC_INVENTORY_MODE: "mongo",
  ENABLE_EMAIL_AUTOMATION: "false",
});
let b, p;
try {
  await mongoose.connect("mongodb://127.0.0.1:27991/test_" + randomUUID(), {
    serverSelectionTimeoutMS: 3000,
  });
  const app = express();
  app.use(cors(), express.json());
  for (const [path, file] of Object.entries({
    orders: "order",
    auth: "auth",
    cart: "cart",
    products: "products",
    wishlist: "wishlist",
    signatures: "Signature",
  }))
    app.use(
      "/api/" + path,
      (await import("../routes/" + file + "Routes.js")).default,
    );
  app.listen(5000, "127.0.0.1");
  const profile = {
    username: "Aisha",
    email: "a@example.org",
    phone: "1234567890",
    postalCode: "123456",
    country: "India",
    customerId: "KC-110",
  };
  const user = await User.create({ ...profile, password: randomUUID() });
  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET);
  const products = ["Ivory Silk", "Rose Anarkali", "Jade Kurta"].map(
    (title, i) => ({
      _id: "kc-test-" + i,
      title,
      img: "/kc/" + ["ivory", "rose", "ready"][i] + ".webp",
      price: 1200 + i * 100,
      stock: 5,
      category: "Suit",
      section: "kurti",
      collections: ["ready-to-wear"],
      sizes: ["M", "L"],
      colours: i ? ["Rose", "Wine"] : ["Ivory"],
      status: "published",
    }),
  );
  await Product.collection.insertMany(products);
  for (const [i, status] of ["Delivered", "Processing"].entries())
    await Order.create({
      orderId: "KC-10" + i,
      user: user._id,
      customer: {
        name: "Aisha Khan",
        email: profile.email,
        phone: profile.phone,
      },
      shippingAddress: {
        firstName: "Aisha",
        lastName: "Khan",
        addressLine1: "14 Garden Road",
        city: "Bareilly",
        country: "India",
        postalCode: "243001",
      },
      items: [
        {
          productId: products[1]._id,
          title: products[1].title,
          img: products[1].img,
          quantity: 1,
          size: "M",
          price: 500,
        },
      ],
      totalINR: 500,
      status,
    });
  async function api(
    path,
    body,
    code = 200,
    method = body ? "POST" : "GET",
    auth = token,
  ) {
    const r = await fetch("http://127.0.0.1:5000/api/" + path, {
      method,
      headers: {
        Authorization: "Bearer " + auth,
        "Content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
    });
    const data = await r.json();
    assert.equal(r.status, code, path + " " + JSON.stringify(data));
    return data;
  }
  const item = {
    productId: products[0]._id,
    quantity: 1,
    size: "M",
    colour: "Ivory",
  };
  await api("orders", null, 403);
  await api("auth/profile", null, 401, "GET", "");
  await api("cart/selection", { items: [item] });
  await api(
    "cart/quantity",
    { ...item, previous: 2, quantity: 1 },
    409,
    "PATCH",
  );
  await api("cart/selection", { items: [item, { ...item, quantity: 7 }] }, 409);
  const bag = async () => (await api("cart")).items;
  assert.equal((await bag())[0].quantity, 1);
  await api("wishlist/add", { productId: products[2]._id });
  console.log("PASS auth, stale update and batch rollback");
  b = await chromium.launch({
    executablePath: process.env.KC_BROWSER_PATH || undefined,
  });
  p = await b.newPage({ viewport: { width: 1440, height: 1040 } });
  p.setDefaultTimeout(4000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url());
  });
  await p.route("**/*", (r) => {
    const url = new URL(r.request().url());
    if (url.hostname !== "127.0.0.1") return r.abort();
    if (url.pathname.includes("/assets/announcement"))
      return r.fulfill({ json: { visible: false } });
    return r.continue();
  });
  await p.addInitScript(
    ({ token, profile }) => {
      if (!sessionStorage.init) {
        localStorage.token = token;
        localStorage.user = JSON.stringify(profile);
        sessionStorage.init = "1";
      }
      window.open = (u) => {
        window.targetURL = u;
        return {};
      };
    },
    { token, profile },
  );
  const go = async (path) => p.goto("http://127.0.0.1:5189/" + path);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const see = (text) => p.getByText(text, { exact: true }).first().waitFor();
  const fit = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      p.url(),
    );
  await go("product/kc-test-0");
  await click("M");
  await click("Add to bag");
  await see("Added to your bag");
  await go("cart");
  await see("Qty 2");
  await click("Increase quantity of Ivory Silk");
  await see("Qty 3");
  await click("Decrease quantity of Ivory Silk");
  await see("Qty 2");
  await p.reload();
  await see("Qty 2");
  await click("Decrease quantity of Ivory Silk");
  await see("Qty 1");
  console.log("PASS signed quantity persistence");
  await go("orders");
  await see("Order again");
  await fit();
  if (process.env.KC_SCREENSHOTS)
    await p.screenshot({ path: "/tmp/tracking.png" });
  await p.getByLabel("Filter orders").selectOption("Delivered");
  await p.locator(".cf-row").click();
  await see("KC-100");
  await click("Order again");
  await p.getByLabel("Colour").selectOption("Wine");
  await p.getByLabel("Size").selectOption("M");
  await click("Add to bag");
  await see("Added to your bag");
  assert.deepEqual(
    (await bag()).map((x) => x.price),
    [1200, 1300],
  );
  console.log("PASS tracking, filter, current-price reorder");
  await p.setViewportSize({ width: 390, height: 844 });
  await go("order-status/KC-101");
  await see("Cancel order");
  await fit();
  if (process.env.KC_SCREENSHOTS)
    await p.screenshot({ path: "/tmp/trackmob.png", fullPage: true });
  await click("Cancel order");
  await p.getByLabel("Reason for cancellation").fill("Test cancellation");
  await p.locator("dialog .at-btn").click();
  await see("Delete cancelled order");
  await go("account");
  await click("Edit profile");
  await p.locator("input[name=username]").fill("Aisha Khan");
  await click("Save changes");
  await see("Changes saved.");
  await click("+ Add address");
  for (const [key, val] of Object.entries({
    label: "Home",
    recipient: "Aisha Khan",
    street: "14 Garden Road",
    city: "Bareilly",
    country: "India",
    postalCode: "243001",
  }))
    await p.locator("dialog input[name=" + key + "]").fill(val);
  await click("Save changes");
  await see("Changes saved.");
  await p.reload();
  await see("Welcome, Aisha Khan");
  await see("Edit");
  await fit();
  assert.equal((await api("auth/profile")).addresses.length, 1);
  console.log("PASS cancellation and account persistence");
  await go("wishlist");
  await see("In stock");
  await fit();
  await click("Move to bag");
  await p.getByLabel("Colour").selectOption("Rose");
  await p.getByLabel("Size").selectOption("L");
  await Product.collection.updateOne(
    { _id: products[2]._id },
    { $set: { stock: 0 } },
  );
  await click("Add to bag");
  await p.locator("dialog [role=alert]").waitFor();
  assert.equal((await api("wishlist")).items.length, 1);
  await Product.collection.updateOne(
    { _id: products[2]._id },
    { $set: { stock: 5 } },
  );
  await click("Add to bag");
  await see("No saved pieces yet");
  assert.equal((await bag()).length, 3);
  console.log("PASS wishlist transfer");
  await go("checkout");
  await p.locator(".cf-share select").selectOption({ index: 1 });
  await click("Continue on WhatsApp");
  assert(
    decodeURIComponent(await p.evaluate(() => window.targetURL)).includes(
      "Garden Road",
    ),
  );
  await fit();
  await Product.collection.updateOne(
    { _id: item.productId },
    { $set: { stock: 0 } },
  );
  await p.reload();
  await p.getByText(/is unavailable in this selection/).waitFor();
  assert(
    await p.getByRole("button", { name: "Continue on WhatsApp" }).isDisabled(),
  );
  console.log("PASS WhatsApp draft, checkout stock block");
  await p.evaluate(
    (i) => {
      localStorage.clear();
      localStorage.rt_guest_cart = JSON.stringify([i]);
    },
    { ...item, title: "Guest item", price: 1200, quantity: 2 },
  );
  await go("cart");
  await click("Decrease quantity of Guest item");
  await see("Qty 1");
  await p.reload();
  await see("Qty 1");
  await fit();
  await Product.collection.updateOne(
    { _id: item.productId },
    { $set: { stock: 5 } },
  );
  await click("Increase quantity of Guest item");
  await see("Qty 2");
  await p.evaluate((token) => {
    localStorage.token = token;
  }, token);
  await p.reload();
  await see("Qty 3");
  assert.equal((await bag())[0].quantity, 3);
  assert.deepEqual(errors, []);
  console.log("PASS mobile guest quantity, no browser exceptions");
} catch (e) {
  console.error(e);
  if (p) console.log((await p.locator("body").innerText()).slice(-600));
  process.exitCode = 1;
} finally {
  await b?.close();
  await mongoose.disconnect();
  process.exit(process.exitCode || 0);
}
