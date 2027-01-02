import { createReadCache } from "../services/publicReadCache.js";
import {reviewPhoto} from "../services/reviewPhoto.js";
import express from "express";
import compression from "compression";
import { rateLimit } from "express-rate-limit";
import Review from "../models/Review.js";
import Product from "../models/Products.js";
import Signature from "../models/Signature.js";
import Order from "../models/orders.js";
import { previewItem } from "../services/demoCatalogue.js";
import { mode, database } from "../services/inventory.js";
import { protect, requireAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();
const publicReviews = createReadCache({ ttlMs: 10000, maxEntries: 8, maxPending: 6 });
const fields =
  "author photo productId title rating body verified status reply revision createdAt updatedAt";
const validId = (id) => typeof id === "string" && id.length <= 150;
const mongoId = (id) => typeof id === "string" && /^[a-f0-9]{24}$/i.test(id);
const states = ["pending", "published", "hidden"];
const clean = (s) => (typeof s === "string" ? s.trim() : "");
const run = (fn) => async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    await fn(req, res);
  } catch (e) {
    if (e.code === 11000)
      return res
        .status(409)
        .json({
          message: "You already reviewed this. Edit it under My reviews.",
        });
    res
      .status(503)
      .json({
        message: "Reviews are temporarily unavailable. Please try again.",
      });
  }
};
async function list(req, res, filter, publicList = false) {
  const page = Math.min(10000, Math.max(1, parseInt(req.query.page, 10) || 1));
  const limit = publicList ? 6 : 15;
  const load = async () => {
    const [items, total] = await Promise.all([
      Review.find(filter)
        .select(publicList ? "author photo title rating body verified reply createdAt" : fields)
        .sort({ updatedAt: -1, _id: -1 })
        .skip((page - 1) * limit).limit(limit).maxTimeMS(5000).lean(),
      Review.countDocuments(filter).maxTimeMS(5000),
    ]);
    return { items, total, page, pages: Math.ceil(total / limit) };
  };
  res.json(publicList ? await publicReviews.get(JSON.stringify([filter, page]), load) : await load());
}
const compressPublic = compression({ threshold: 1024, level: 4 });
router.get(
  "/summary",
  compressPublic,
  run(async (req, res) => {
    const rows = await publicReviews.get("summary", () => Review.aggregate([
      { $match: { status: "published" } },
      {
        $group: {
          _id: "$productId",
          count: { $sum: 1 },
          sum: { $sum: "$rating" },
          verified: { $sum: { $cond: ["$verified", 1, 0] } },
        },
      },
    ]).option({ maxTimeMS: 5000 }));
    res.json(rows);
  }),
);
router.get(
  "/",
  compressPublic,
  run(async (req, res) => {
    const filter = { status: "published" };
    if (req.query.productId !== undefined) {
      if (!validId(req.query.productId)) return res.sendStatus(400);
      filter.productId = req.query.productId;
    }
    await list(req, res, filter, true);
  }),
);
router.use(protect);
router.use((req, res, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) res.once("finish", () => {
    if (res.statusCode >= 200 && res.statusCode < 300) publicReviews.clear();
  });
  next();
});
router.get(
  "/mine",
  run((req, res) => {
    const filter = {user:req.user._id};
    if (req.query.piece !== undefined) {
      if (!validId(req.query.piece)) return res.sendStatus(400);
      filter.productId = req.query.piece === "__boutique__" ? "" : req.query.piece;
    }
    return list(req,res,filter);
  }),
);
router.get(
  "/admin",
  requireAdmin,
  run(async (req, res) => {
    if (!states.includes(req.query.status)) return res.sendStatus(400);
    const filter={status:req.query.status};
    const q=clean(req.query.search).slice(0,80);
    if(q){
      const pattern=new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"i");
      filter.$or=["author","title","body","productId"].map(key=>({[key]:pattern}));
    }
    if(req.query.rating){
      if(!/^[1-5]$/.test(req.query.rating))return res.sendStatus(400);
      filter.rating=Number(req.query.rating);
    }
    if(req.query.photos==="true")filter.photo={$type:"string",$ne:""};
    await list(req,res,filter);
  }),
);
router.patch(
  "/admin/:id",
  requireAdmin,
  run(async (req, res) => {
    const { revision, status, reply } = req.body || {};
    if (
      !mongoId(req.params.id) ||
      !Number.isSafeInteger(revision) ||
      !states.includes(status) ||
      typeof reply !== "string" ||
      reply.length > 600
    )
      return res
        .status(400)
        .json({ message: "Check the review status and reply." });
    const item = await Review.findOneAndUpdate(
      { _id: req.params.id, revision },
      {
        $set: { status, reply: clean(reply), moderatedBy: req.user._id },
        $inc: { revision: 1 },
      },
      { new: true },
    ).select(fields);
    if (!item)
      return res
        .status(409)
        .json({ message: "The review changed. Refresh before moderating." });
    res.json(item);
  }),
);
async function productTitle(id) {
  if (!id) return "Khan’s Couture";
  if (previewItem(id)) return null;
  const filter = {
    _id: id,
    isDemo: { $ne: true },
    status: { $nin: ["draft", "archived"] },
    "salesChannels.online": { $ne: false },
  };
  const product = await Product.findOne(filter).select("title").lean();
  if (product) return product.title;
  if (!mongoId(id)) return null;
  return (
    await Signature.findOne({ _id: id, isDemo: { $ne: true } })
      .select("title")
      .lean()
  )?.title;
}
async function delivered(user, id) {
  const query = { user, status: "Delivered" };
  if (id) query["items.productId"] = id;
  if (await Order.exists(query)) return true;
  if (id || mode() !== "postgres") return false;
  const result = await database().query(
    `SELECT 1 FROM "Customer" c JOIN "Enquiry" e ON e."customerId"=c.id
 WHERE c."mongoUserId"=$1 AND e."tailoringId" IS NOT NULL AND e.work->>'stage'='delivered' LIMIT 1`,
    [String(user)],
  );
  return result.rows.length > 0;
}
router.post(
  "/",
  rateLimit({ windowMs: 600000, limit: 25 }),
  run(async (req, res) => {
    const { rating, productId = "", id, revision } = req.body || {},
      body = clean(req.body?.body);
    const user = req.user._id;
    if (
      req.user.role === "admin" ||
      !req.user.emailVerified ||
      String(process.env.ADMIN_EMAILS || "")
        .split(",")
        .some((s) => s.trim().toLowerCase() === req.user.email?.toLowerCase())
    )
      return res
        .status(403)
        .json({ message: "Use a verified customer account to review." });
    if (
      !validId(productId) ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      !body ||
      body.length > 1200
    )
      return res
        .status(400)
        .json({
          message:
            "Choose 1–5 stars and write a review of up to 1,200 characters.",
        });
    const photo=reviewPhoto(req.body.photo);
    const author=clean(req.user.username).slice(0,80);
    if(!author || /@|\d{7}/.test(author))return res.status(400).json({message:"Set a profile name without an email or phone number before posting."});
    if(photo===null)return res.status(400).json({message:"Choose a valid product photo."});
    const title = await productTitle(productId);
    if (!title)
      return res
        .status(404)
        .json({ message: "This piece is unavailable for review." });
    const data = {
      author, photo, title,
      rating,
      body,
      verified: await delivered(user, productId),
      status: "pending",
      reply: "",
    };
    if (id !== undefined) {
      if (!mongoId(id) || !Number.isSafeInteger(revision))
        return res.sendStatus(400);
      const updated = await Review.findOneAndUpdate(
        { _id: id, user, productId, revision },
        { $set: data, $unset: { moderatedBy: 1 }, $inc: { revision: 1 } },
        { new: true },
      ).select(fields);
      if (!updated)
        return res
          .status(409)
          .json({ message: "Review changed. Refresh and try again." });
      return res.json(updated);
    }
    await Review.create({ ...data, productId, user });
    res.status(201).json({ status: "pending" });
  }),
);
router.delete(
  "/:id",
  run(async (req, res) => {
    if (!mongoId(req.params.id)) return res.sendStatus(400);
    const result = await Review.deleteOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!result.deletedCount) return res.sendStatus(404);
    res.sendStatus(204);
  }),
);
export default router;
