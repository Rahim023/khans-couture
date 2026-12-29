import test from "node:test";
import assert from "node:assert/strict";
import { checkTarget, lastCustomer, main } from "../scripts/resetTestData.js";

test("only local SQL and the development catalogue are eligible", () => {
  const check = (
    host = "localhost",
    databaseName = "KhansCouture_dev",
    env = {},
  ) => checkTarget(env, { host }, { databaseName });
  check();
  check("127.0.0.1");
  assert.throws(() => check("remote.example"), /local/);
  assert.throws(() => check("localhost", "KhansCouture"), /Expected MongoDB/);
  assert.throws(
    () => check(undefined, undefined, { NODE_ENV: "production" }),
    /development/,
  );
  assert.throws(
    () => check(undefined, undefined, { ENABLE_DEMO_DATA: "true" }),
    /DEMO/,
  );
});
test("customer numbers resume after the highest retained matching admin", () => {
  assert.equal(lastCustomer(["KC-10001", "KC-WLK", null], "KC-1"), 1);
  assert.equal(
    lastCustomer(["KC-10012", "KC-10001", "POS-999", "KC-10009"], "KC-1"),
    12,
  );
  assert.equal(lastCustomer(["KC-10012", "OWNER-0004"], "OWNER-"), 4);
  assert.equal(lastCustomer([], "KC-1"), 0);
});
test("unexpected arguments cannot start a reset", async () => {
  await assert.rejects(main(["--apply", "--force"]), /Usage/);
});
