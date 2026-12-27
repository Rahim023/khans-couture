import test from "node:test";
import assert from "node:assert/strict";
import User from "../models/User.js";
import Sequence from "../models/Sequence.js";
import { repairCustomer } from "../services/customerRepair.js";

function fixture(customerId) {
  const row = { id: "local", customerId, phone: "14165550123" };
  const audit = [];
  const db = {
    async query(sql, args) {
      if (sql.includes("FOR UPDATE")) return { rows: [row] };
      if (sql.startsWith("UPDATE")) {
        assert.equal(args[2], row.id);
        row.customerId = args[0];
        row.mongoUserId = args[1];
      }
      if (sql.includes('INSERT INTO "AuditLog"')) audit.push(args);
      return { rows: [] };
    },
  };
  return {
    row,
    audit,
    repair: (data) => repairCustomer(db, "pos:local", data, "staff"),
  };
}

test("only a legacy number can be assigned once, keeping its original record key", async (t) => {
  t.mock.method(Sequence, "findByIdAndUpdate", async () => ({ value: 15 }));
  t.mock.method(User, "exists", async () => false);
  const { repair, row, audit } = fixture("POS-legacy");
  const request = { current: row.customerId, action: "assign" };
  assert.match((await repair(request)).customerId, /0015$/);
  assert.equal(row.id, "local");
  assert.equal(audit.length, 1);
  await assert.rejects(repair(request));
  await assert.rejects(repair({ ...request, current: row.customerId }));
  assert.equal(audit.length, 1);
});

test("matching phones require explicit confirmation and a verified account", async (t) => {
  const { repair, row, audit } = fixture("KC-10001");
  const web = {
    _id: "a".repeat(24),
    phone: "4165550123",
    country: "Canada",
    emailVerified: false,
    customerId: "KC-10002",
  };
  t.mock.method(User, "findById", () => ({
    select: () => ({ lean: async () => web }),
  }));
  const request = {
    action: "link",
    current: row.customerId,
    phone: row.phone,
    webKey: web._id,
    webCode: web.customerId,
  };
  await assert.rejects(repair(request));
  request.confirmed = true;
  await assert.rejects(repair(request));
  web.emailVerified = true;
  await assert.rejects(repair({ ...request, phone: "14165550124" }));
  assert.equal(audit.length, 0);
  await repair(request);
  assert.equal(row.mongoUserId, web._id);
  assert.equal(row.customerId, web.customerId);
  assert.equal(audit.length, 1);
  await assert.rejects(repair(request));
});
