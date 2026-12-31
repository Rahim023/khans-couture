import { rateLimit } from "express-rate-limit";
import protect, { requireAdmin } from "../middleware/authMiddleware.js";
import express from "express";
import Subscriber from "../models/NewsletterSubscriber.js";
import {
  brand,
  campaignInput,
  deliver,
  designs,
  jobs,
  render,
  subscribe,
} from "../services/newsletter.js";

const router = express.Router();
const limit = rateLimit({ windowMs: 600000, limit: 15 });
const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    res
      .status(503)
      .json({
        message:
          "Newsletter unavailable. Check the latest status before retrying.",
      });
  }
};

const disable = (filter) =>
  Subscriber.updateOne(filter, {
    $set: { active: false, unsubscribedAt: new Date() },
  });
router.post(
  "/leave",
  limit,
  handle(async (req, res) => {
    const token = req.body?.token;
    if (typeof token !== "string" || !/^[a-f0-9-]{36}$/.test(token))
      return res.status(400).json({ message: "Invalid unsubscribe link." });
    const result = await disable({ token });
    if (!result.matchedCount)
      return res
        .status(410)
        .json({
          message:
            "This link has expired. Use your latest email or the website footer.",
        });
    res.json({
      message: "Unsubscribed. You will still receive account and order emails.",
    });
  }),
);
router.use(protect);
router.post(
  "/subscribe",
  limit,
  handle(async (req, res) => {
    if (req.user.emailVerified === false || req.body?.consent !== true)
      return res
        .status(400)
        .json({
          message: "Confirm your subscription with a verified account.",
        });
    await subscribe(req.user, req.body.signup === true ? "signup" : "footer");
    res.json({ message: "Subscribed to Khan’s Couture updates." });
  }),
);
router.post(
  "/unsubscribe",
  limit,
  handle(async (req, res) => {
    await disable({ email: req.user.email });
    res.json({ message: "Unsubscribed from promotional emails." });
  }),
);
router.use(requireAdmin);
router.get(
  "/admin",
  handle(async (req, res) => {
    const subscribers = await Subscriber.find()
      .select("email active consentedAt source createdAt")
      .sort({ createdAt: -1 })
      .lean();
    const campaigns = await jobs()
      .aggregate([
        { $sort: { createdAt: -1 } },
        { $limit: 10 },
        {
          $project: {
            subject: "$content.subject",
            createdAt: 1,
            total: 1,
            sent: 1,
            failed: 1,
            skipped: 1,
            pending: { $size: "$pending" },
            failures: 1,
          },
        },
      ])
      .toArray();
    res.json({ designs, subscribers, campaigns });
  }),
);
router.post(
  "/remove",
  handle(async (req, res) => {
    if (!/^[a-f0-9]{24}$/.test(req.body?.id)) return res.sendStatus(400);
    await disable({ _id: req.body.id });
    res.json({ ok: true });
  }),
);
router.post(
  "/preview",
  handle(async (req, res) => {
    const content = campaignInput(req.body);
    if (!content)
      return res
        .status(400)
        .json({
          message:
            "Check the fields. Use a website path beginning with / and a Cloudinary image upload URL or leave the image blank.",
        });
    res.json(render(content, await brand()));
  }),
);
router.post(
  "/send",
  rateLimit({ windowMs: 600000, limit: 10 }),
  handle(async (req, res) => {
    const { id, recipients } = req.body || {},
      content = campaignInput(req.body);
    if (
      !content ||
      typeof id !== "string" ||
      !/^[0-9a-f-]{36}$/.test(id) ||
      !Array.isArray(recipients) ||
      !recipients.length ||
      recipients.some((x) => typeof x !== "string" || !/^[a-f0-9]{24}$/.test(x))
    )
      return res.status(400).json({ message: "Check content and recipients." });
    const createdAt = new Date();
    const pending = await Subscriber.distinct("_id", {
      active: true,
      consentedAt: { $lte: createdAt },
      _id: { $in: recipients },
    });
    if (!pending.length)
      return res
        .status(409)
        .json({ message: "No subscribed recipients left." });
    const job = {
      content,
      createdAt,
      brand: await brand(),
      pending,
      total: pending.length,
      sent: 0,
      failed: 0,
      skipped: 0,
      author: req.user._id,
    };
    const result = await jobs().updateOne(
      { _id: id },
      { $setOnInsert: job },
      { upsert: true },
    );
    res.json({
      message: result.upsertedCount
        ? "Queued for " + pending.length + " subscribers."
        : "Already submitted. Check delivery status.",
    });
    void deliver();
  }),
);
export default router;
