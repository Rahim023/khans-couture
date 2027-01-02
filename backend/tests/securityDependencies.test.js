import test from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import ExcelJS from "exceljs";
import User from "../models/User.js";

test("password pre-save hook still hashes once and validates existing password", async t => {
  // Use a mocked transport at the collection boundary, not a real database.
  const user = new User({
    username: "Test Customer", email: "test@example.invalid", password: "local-test-password",
    phone: "1234567890", postalCode: "A1A1A1", country: "Canada",
  });
  t.mock.method(User.collection, "insertOne", async () => ({ acknowledged: true, insertedId: user._id }));
  t.mock.method(User.collection, "updateOne", async () => ({ acknowledged: true, matchedCount: 1, modifiedCount: 1 }));
  await user.save();
  assert.notEqual(user.password, "local-test-password");
  assert.equal(await user.matchPassword("local-test-password"), true);
  const hashed = user.password;
  user.username = "Renamed Customer";
  await user.save();
  assert.equal(user.password, hashed);
});

test("invoice workbook still reads and writes using patched dependency tree", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Sales");
  sheet.addRow(["Invoice", "Billed"]);
  sheet.addRow(["KC-INV-0001", 750.25]);
  const data = await workbook.xlsx.writeBuffer();
  const restored = new ExcelJS.Workbook();
  await restored.xlsx.load(data);
  assert.equal(restored.getWorksheet("Sales").getCell("B2").value, 750.25);
});

test("mail library renders transactional email without network access", async () => {
  const mail = nodemailer.createTransport({ streamTransport: true, buffer: true, disableFileAccess: true, disableUrlAccess: true });
  const result = await mail.sendMail({
    from: "store@example.invalid", to: "customer@example.invalid",
    subject: "Order confirmation", text: "Thank you for your order.",
  });
  assert.match(result.message.toString(), /Thank you for your order/);
});
