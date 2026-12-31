import { precision } from "../services/units.js";
import Cart from "../models/Cart.js";

const variant = (i) =>
  JSON.stringify([
    String(i.productId),
    i.size || "",
    !!i.stitching,
    i.colour || i.color || "",
  ]);
export function remainder(items, submitted) {
  const remaining = new Map();
  for (const i of submitted)
    remaining.set(variant(i), precision((remaining.get(variant(i)) || 0) + i.quantity));
  return items.flatMap((item) => {
    const key = variant(item),
      wanted = remaining.get(key) || 0;
    if (!wanted) return [item];
    const take = Math.min(item.quantity, wanted);
    remaining.set(key, precision(wanted - take));
    return take === item.quantity
      ? []
      : [{ ...item, quantity: precision(item.quantity - take) }];
  });
}

// A checkout retry must not consume a later selection of the same variant.
export async function syncBag(order) {
  const user = order.user,
    ref = order.checkoutKey;
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await Cart.findOne({ user }).lean();
    if (!current || current.consumed?.includes(ref)) return true;
    if (current.createdAt && current.createdAt > order.createdAt) return true;
    const items = remainder(current.items, order.items);
    const result = await Cart.updateOne(
      {
        _id: current._id,
        user,
        updatedAt: current.updatedAt,
        consumed: { $ne: ref },
      },
      { $set: { items }, $push: { consumed: { $each: [ref], $slice: -100 } } },
    );
    if (result.matchedCount) return true;
  }
  return false;
}
