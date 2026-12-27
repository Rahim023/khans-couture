import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { generateKeyPairSync } from "node:crypto";
import User from "../models/User.js";
import {
  googleLogin,
  verifyGoogle,
  resetDigest,
  resetPassword,
} from "../controllers/customerAccess.js";
import { generateToken } from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";
import { customerEnquiries } from "../services/atelier.js";

function response() {
  return {
    code: 200,
    status(code) {
      this.code = code;
      return this;
    },
    json(data) {
      this.body = data;
    },
  };
}
function setup(t) {
  const old = { ...process.env };
  process.env.GOOGLE_CLIENT_ID = "client.test";
  process.env.JWT_SECRET = "test-only";
  t.after(() => {
    for (const k of ["GOOGLE_CLIENT_ID", "JWT_SECRET"]) {
      if (old[k]) process.env[k] = old[k];
      else delete process.env[k];
    }
  });
}

test("Google validates server audience, issuer, email verification and existing account ownership", async (t) => {
  setup(t);
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const key = {
    ...publicKey.export({ format: "jwk" }),
    kid: "fixture",
    alg: "RS256",
    use: "sig",
  };
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url, "https://www.googleapis.com/oauth2/v3/certs");
    return {
      ok: true,
      headers: { get: () => null },
      json: async () => ({ keys: [key] }),
    };
  });
  const email = "buyer@example.test";
  const token = (extra = {}) =>
    jwt.sign(
      {
        sub: "customer",
        email,
        email_verified: true,
        iss: "https://accounts.google.com",
        aud: "client.test",
        ...extra,
      },
      privateKey,
      { algorithm: "RS256", keyid: "fixture", expiresIn: 300 },
    );
  for (const extra of [
    { aud: "wrong" },
    { iss: "https://example.test" },
    { email_verified: false },
  ])
    await assert.rejects(verifyGoogle(token(extra)));
  const credential = token();
  const user = new User({
    email,
    username: "buyer",
    emailVerified: true,
    role: "customer",
    password: await bcrypt.hash("Demo1234", 4),
  });
  t.mock.method(User, "findOne", (q) => ({
    select: async () => (q.email ? user : null),
  }));
  const res = response();
  await googleLogin({ body: { credential } }, res);
  assert.equal(res.body.link, true);
  assert.equal(res.body.token, undefined);
  await googleLogin({ body: { credential, password: "invalid" } }, res);
  assert.equal(res.code, 403);
  const linked = response();
  t.mock.method(User, "findOneAndUpdate", async (filter, data) => {
    assert.equal(filter.password, user.password);
    assert.equal(data.$set.googleSubject, "customer");
    return user;
  });
  await googleLogin({ body: { credential, password: "Demo1234" } }, linked);
  assert.equal(
    jwt.verify(linked.body.token, process.env.JWT_SECRET).id,
    String(user._id),
  );
  user.role = "admin";
  await googleLogin({ body: { credential, password: "Demo1234" } }, res);
  assert.equal(res.code, 403);
});

test("reset requires a live code, enforces five attempts, consumes it once and invalidates old sessions", async (t) => {
  setup(t);
  const email = "buyer@example.test",
    code = "123456",
    password = "Fresh1234";
  const old = generateToken("id");
  const user = {
    sessionVersion: 0,
    resetDigest: resetDigest(email, code),
    resetAttempts: 0,
  };
  t.mock.method(User, "updateOne", async (filter, update) => {
    assert.equal(filter.email, email);
    assert.equal(filter.emailVerified, true);
    assert.ok(filter.resetExpires.$gt instanceof Date);
    assert.equal(filter.resetAttempts.$lt, 5);
    if (user.resetAttempts >= 5 || !user.resetDigest)
      return { modifiedCount: 0 };
    if (filter.resetDigest.$ne) {
      if (filter.resetDigest.$ne === user.resetDigest)
        return { modifiedCount: 0 };
      user.resetAttempts += update.$inc.resetAttempts;
    } else {
      if (filter.resetDigest !== user.resetDigest) return { modifiedCount: 0 };
      user.password = update.$set.password;
      user.sessionVersion += update.$inc.sessionVersion;
      for (const k of Object.keys(update.$unset)) delete user[k];
    }
    return { modifiedCount: 1 };
  });
  const send = async (value) => {
    const res = response();
    await resetPassword({ body: { email, code: value, password } }, res);
    return res.code;
  };
  for (let i = 0; i < 5; i++) assert.equal(await send("000000"), 400);
  assert.equal(await send(code), 400);
  user.resetAttempts = 0;
  assert.equal(await send(code), 200);
  assert.equal(await send(code), 400);
  assert.ok(await bcrypt.compare(password, user.password));
  t.mock.method(User, "findById", () => ({ select: async () => user }));
  const res = response();
  await protect({ headers: { authorization: "Bearer " + old } }, res, () =>
    assert.fail("old token accepted"),
  );
  assert.equal(res.code, 401);
});

test("customer history is scoped to the linked identity and omits staff-only details", async () => {
  const db = {
    query: async (sql, args) => {
      assert.match(sql, /c\."mongoUserId"=\$1/);
      assert.deepEqual(args, ["buyer"]);
      return {
        rows: [
          {
            kind: "bridal",
            booked: true,
            work: {
              accepted: true,
              stage: "advance_received",
              quote: 900000,
              assigned: "Private",
              payments: [{ amount: 300000, method: "UPI", actor: "Private" }],
              history: [{ stage: "advance_received", note: "Private" }],
            },
          },
        ],
      };
    },
  };
  const [record] = await customerEnquiries(db, "buyer");
  assert.equal(record.confirmed, true);
  assert.equal(record.payments[0].amount, 300000);
  assert.equal(JSON.stringify(record).includes("Private"), false);
});
