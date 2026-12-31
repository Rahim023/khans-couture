import { validAmount, precision, selection } from "../services/units.js";
import Cart from "../models/Cart.js";
import Product from "../models/Products.js";
import Signature from "../models/Signature.js";
import { visibility, visibleSavedItems } from "../services/demoCatalogue.js";
import { withStock } from "../services/inventory.js";
import {
  normalizeProduct,
  normalizeSignature,
} from "../utils/normalizeProduct.js";

const text = (v) => (typeof v === "string" ? v.trim() : "");
const colour = (x) => text(x.colour || x.color);
const same = (a, b) =>
  String(a.productId) === String(b.productId) &&
  text(a.size) === text(b.size) &&
  colour(a) === colour(b) && !!a.stitching === !!b.stitching;
function check(ok, message) {
  if (!ok) throw Object.assign(new Error(message), { cartConflict: true });
}
async function lookup(ids) {
  const products = await Product.find({
    _id: { $in: ids },
    $and: [visibility()],
    status: { $nin: ["draft", "archived"] },
    "salesChannels.online": { $ne: false },
  }).lean();
  const live = products.length
    ? await withStock(products.map((p) => normalizeProduct(p)))
    : [];
  const hex = ids.filter((id) => /^[a-f0-9]{24}$/i.test(id));
  const special = hex.length
    ? await Signature.find({ _id: { $in: hex }, isDemo: { $ne: true } }).lean()
    : [];
  return new Map(
    [
      ...special.map((p) => ({ ...normalizeSignature(p), signature: true })),
      ...live,
    ].map((p) => [String(p._id), p]),
  );
}
function prepare(lines, picks, products, change) {
  for (const pick of picks) {
    const id = text(pick?.productId),
      size = text(pick?.size),
      shade = colour(pick || {});
    const qty = pick?.quantity;
    check(
      id && validAmount(qty,"metre") && qty > 0,
      "Invalid item or quantity.",
    );
    const old = lines.find((row) => same(row, pick));
    if (change) {
      check(
        old && old.quantity === pick.previous,
        "Bag changed. Refresh and try again.",
      );
      if (qty < old.quantity) {
        check(validAmount(qty,old.sellingUnit),"Check quantity.");
        old.quantity = qty;
        continue;
      }
    }
    const p = products.get(id);
    check(
      p && Number(p.price) > 0,
      "A selected piece is no longer available at a listed price.",
    );
    const variant = p.variants?.find(
      (v) => text(v.size) === size && colour(v) === shade,
    );
    const tracked = p.inventoryMode === "postgres";
    const requiresSize =
      !!p.sizes?.length &&
      (tracked ||
        !(
          p.stitchingType === "unstitched" ||
          p.collections?.includes("unstitched") ||
          ["unstitched", "discover"].includes(p.section)
        ));
    if (!tracked) {
      check(
        (!requiresSize && !size) || p.sizes?.includes(size),
        "Choose an available size for " + p.title + ".",
      );
      const shades = p.colours?.length ? p.colours : p.colors;
      check(
        !shades?.length ? !shade : shades.includes(shade),
        "Choose an available colour for " + p.title + ".",
      );
    }
    const quantity = change ? qty : precision((old?.quantity || 0) + qty);
    const other = lines
          .filter((i) => i !== old && String(i.productId) === id && (!tracked || (text(i.size)===size && colour(i)===shade)))
          .reduce((n, i) => n + i.quantity, 0);
    check(
      validAmount(quantity,p.sellingUnit) &&
        quantity <= 999 && precision(quantity + other) <= Number(tracked ? variant?.stock : p.stock),
      "Not enough stock for " +
        p.title +
        ". Check the quantity already in your bag.",
    );
    const line = {
      productId: id,
      ...selection(p,pick,check),
      title: p.title,
      img: p.img || p.images?.[0]?.url,
      price: Number(p.price),
      size,
      colour: shade,
      quantity,
      requiresSize,
      sku: variant?.sku || p.sku || p.productCode || "",
      slug: p.signature ? p.slug || "" : "",
    };
    if (old) Object.assign(old, line);
    else lines.push(line);
  }
  return lines;
}
export async function saveSelection(req, res) {
  try {
    const change = req.method === "PATCH",
      picks = change ? [req.body] : req.body?.items;
    check(
      Array.isArray(picks) && picks.length > 0 && picks.length <= 100,
      "Select between 1 and 100 pieces.",
    );
    const user = req.user.id;
    const current = await Cart.findOne({ user }).lean();
    const reducing = change && req.body?.quantity < req.body?.previous;
    const products = reducing
      ? new Map()
      : await lookup(picks.map((p) => text(p?.productId)));
    const items = prepare(
      (current?.items || []).map((i) => ({ ...i })),
      picks,
      products,
      change,
    );
    // One write for the entire selection. Never replace another tab's edits.
    const next = current
      ? await Cart.findOneAndUpdate(
          { _id: current._id, user, updatedAt: current.updatedAt },
          { $set: { items } },
          { new: true, runValidators: true },
        )
      : await Cart.create({ _id:user,user,items });
    check(next, "Your bag changed. Refresh before trying again.");
    res.json({ success:true,items: visibleSavedItems(next.items) });
  } catch (err) {
    if(err.code===11000)return res.status(409).json({message:"Your bag changed. Refresh before trying again."});
    res
      .status(err.cartConflict ? 409 : 500)
      .json({
        message: err.cartConflict
          ? err.message
          : "Cannot update the bag right now.",
      });
  }
}
