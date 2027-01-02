import mongoose from "mongoose";
import { randomUUID, timingSafeEqual, createHash } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import { database, mode } from "./inventory.js";
import { plan, reset, resetOptions, resetPhrase } from "../scripts/resetTestData.js";

let locked = false,
  writes = 0;
const previews = new Map();
const digest = (value) => createHash("sha256").update(value).digest();
// Single Render service. Drain mutations before touching either database.
export function maintenance(req, res, next) {
  if (locked)
    return res
      .status(503)
      .json({
        message: "Store maintenance in progress. Please try again later.",
      });
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    req.path !== "/admin/test-reset/apply"
  ) {
    writes++;
    res.once("finish", () => writes--);
    res.once("close", () => {
      if (!res.writableFinished) writes--;
    });
  }
  next();
}
export async function runStockRecovery(recover) {
  if (locked) return;
  writes++;
  try {
    await recover();
  } finally {
    writes--;
  }
}
async function snapshot(options) {
  const db = mongoose.connection.db;
  const names = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray()).map(
      (c) => c.name,
    ),
  );
  const preview = await plan(database(), db, undefined, names, options);
  return { db, names, preview };
}
const enabled = () =>
  mode() === "postgres" &&
  (process.env.KC_RESET_CODE?.trim().length || 0) >= 16;
export function resetRoutes(router) {
  router.post("/test-reset/preview", async (req, res) => {
    if (!enabled())
      return res
        .status(403)
        .json({
          message:
            "Reset disabled. Set KC_RESET_CODE on Render with at least 16 characters and enable PostgreSQL inventory.",
        });
    try {
      const options = resetOptions(req.body || {});
      const { db, preview } = await snapshot(options);
      const id = String(req.user._id);
      if (!preview.ids.includes(id)) throw Error();
      const nonce = randomUUID();
      previews.set(id, {
        nonce,
        options,
        expires: Date.now() + 300000,
        hash: digest(JSON.stringify(preview)),
      });
      res.json({
        nonce,
        counts: preview.counts,
        options,
        phrase: resetPhrase(options),
        retained: preview.retained,
        stock: preview.stock.map(r=>({sku:r.sku,quantity:r.quantity})),
        next: preview.next,
        admins: preview.ids.length,
        mongo: db.databaseName,
        postgres: (await database().query("select current_database() as name"))
          .rows[0].name,
      });
    } catch {
      res
        .status(409)
        .json({
          message:
            "Cannot verify database, reset options, or stock safety. If stock recovery is pending, wait and retry. No deletion started.",
        });
    }
  });
  router.post(
    "/test-reset/apply",
    rateLimit({
      windowMs: 900000,
      limit: 5,
      keyGenerator: (req) => String(req.user._id),
      message: { message: "Too many attempts. Wait 15 minutes." },
    }),
    async (req, res) => {
      const id = String(req.user._id),
        ticket = previews.get(id),
        { nonce, code, phrase } = req.body || {};
      if (
        !enabled() ||
        !ticket ||
        ticket.expires < Date.now() ||
        nonce !== ticket.nonce ||
        phrase !== resetPhrase(ticket.options) ||
        typeof code !== "string" ||
        !timingSafeEqual(digest(code), digest(process.env.KC_RESET_CODE))
      )
        return res
          .status(403)
          .json({
            message: "Check the code and confirmation, or refresh the preview.",
          });
      if (locked || writes)
        return res
          .status(409)
          .json({
            message: "Store is busy. Wait for pending changes before retrying.",
          });
      locked = true;
      previews.clear();
      let p,
        uncertain = false;
      try {
        const { db, preview, names } = await snapshot(ticket.options);
        if (!ticket.hash.equals(digest(JSON.stringify(preview))))
          return res
            .status(409)
            .json({ message: "Records changed. Review a new preview." });
        p = await database().connect();
        await reset(mongoose.connection.getClient(), p, db, names, preview);
        res.json({
          message: (ticket.options.scope==="keep-products"?"Reset verified. Products and SKUs retained. ":"Full reset verified. ") + "Next customer " + preview.next + ".",
        });
      } catch (error) {
        uncertain = !!error.commitUncertain;
        res
          .status(409)
          .json({
            message: uncertain
              ? "Store locked. Check both database commits before restarting."
              : "Reset stopped. Refresh the preview and verify records.",
          });
      } finally {
        p?.release();
        locked = uncertain;
      }
    },
  );
}
