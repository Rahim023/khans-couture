import test from "node:test";
import assert from "node:assert/strict";
import { phoneKey, validPhone, walkIn } from "../services/customerIdentity.js";
import { searchCustomers } from "../services/posSearch.js";

test("customer phone comparison respects dialing codes and local markets", () => {
  assert.equal(phoneKey("98765 43210"), phoneKey("+91 98765-43210"));
  assert.equal(phoneKey("4165550100", "Canada"), phoneKey("0014165550100"));
  assert.notEqual(
    phoneKey("4165550100", "USA"),
    phoneKey("4165550100", "India"),
  );
  assert.equal(phoneKey("+44 7700 900123", "India"), "447700900123");
  assert.equal(phoneKey("07700900123", "UK"), "447700900123");
  assert.equal(validPhone("abc"), false);
  assert.equal(validPhone(""), false);
  assert.equal(validPhone("123"), false);
});

test("walk-in identity is reused without contact details and never overwrites a conflicting record", async () => {
  let row;
  const db = {
    async query(sql, params) {
      assert.equal(params[0], "KC-WLK");
      if (sql.startsWith("INSERT")) {
        assert.equal(row, undefined);
        row = {
          id: params[0],
          customerId: params[0],
          name: "Walk-in customer",
        };
      }
      return { rows: row ? [row] : [] };
    },
  };
  const a = await walkIn(db);
  assert.equal(a.source, "Showroom");
  assert.equal(a.phone, "");
  assert.deepEqual(a, await walkIn(db));
  row.phone = "1234567890";
  await assert.rejects(walkIn(db), /conflicts/);
});

test("POS searches by visible ID without losing the internal selection key", async () => {
  const db = {
    query: async () => ({
      rows: [{ _id: "pos:x", customerId: "KC-10001", username: "Ali" }],
    }),
  };
  const users = {
    find: () => ({
      select: () => ({
        lean: async () => [
          { _id: "web", customerId: "KC-10002", username: "Rani" },
        ],
      }),
    }),
  };
  for (const [q, id] of [
    ["kc-10001", "pos:x"],
    ["KC-10002", "web"],
  ]) {
    const result = await searchCustomers(db, users, q);
    assert.equal(result.length, 1);
    assert.equal(result[0]._id, id);
    assert.equal(result[0].customerId, q.toUpperCase());
  }
});
