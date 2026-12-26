import { test } from "node:test";
import assert from "node:assert/strict";
import { searchCustomers } from "../services/posSearch.js";
const db = {
  query: async () => ({
    rows: [{ _id: "pos:x", username: "Zara Ali", phone: "98765 43210" }],
  }),
};
const User = {
  find(query) {
    assert.equal(query.role.$ne, "admin");
    return {
      select: () => ({
        lean: async () => [
          { _id: "123", username: "Noor   Khan", phone: "+1 (416) 555-0112" },
        ],
      }),
    };
  },
};
test("finds both sources by name, punctuation and mobile prefixes", async () => {
  for (const [input, id] of [
    ["  noor Khan ", "123"],
    ["4165550112", "123"],
    ["(416) 555", "123"],
    ["zara", "pos:x"],
    ["+91 98765-43210", "pos:x"],
  ]) {
    const results = await searchCustomers(db, User, input);
    assert.deepEqual(
      results.map((row) => row._id),
      [id],
    );
  }
});
test("empty and unknown searches do not return the entire directory", async () => {
  for (const q of ["", "  ", "nobody", ".*"])
    assert.deepEqual(await searchCustomers(db, User, q), []);
});
