import { visibleSavedItems } from "../services/demoCatalogue.js";
import { saveSelection } from "./cartSelection.js";
import Cart from "../models/Cart.js";

export const getCart = async (req, res) => {
  try {
    const userId = req.user.id;

    let cart = await Cart.findOne({ user: userId });
    if (!cart) return res.json({ items: [] });

    // Return a consistent shape: { items: [...] }
    return res.json({ items: visibleSavedItems(cart.items) });
  } catch (err) {
    res.status(500).json({ message: "Unable to update the shopping bag. Refresh and try again." });
  }
};

// Older clients send a single item. Apply the same catalogue and stock checks.
export const addToCart = (req,res) => {
  const productId=String(req.body?.productId??"").trim();
  const quantity=Number(req.body?.quantity??1);
  if(!productId || !Number.isSafeInteger(quantity) || quantity<1)
    return res.status(400).json({message:"Check product and quantity."});
  return saveSelection({method:"POST",user:req.user,body:{items:[{...req.body,productId,quantity}]}},res);
};

export const removeFromCart = async (req, res) => {
  try {
    const userId = req.user.id;
    const productId = req.params.id;
    const { size, colour, color } = req.query;
    const selectedColour = String(colour || color || "");

    const cart = await Cart.findOne({ user: userId });
    if (!cart) return res.json({ items: [] });

    // If size provided, remove only the matching productId+size
    if (size || selectedColour || req.query.stitching !== undefined) {
      cart.items = cart.items.filter(
        (i) =>
          !(
            i.productId === productId &&
            (req.query.stitching === undefined || !!i.stitching === (req.query.stitching === "true")) &&
            (!size || String(i.size || "") === String(size)) &&
            (!selectedColour || String(i.colour || i.color || "") === selectedColour)
          )
      );
    } else {
      // Fallback: remove items matching productId
      cart.items = cart.items.filter((i) => i.productId !== productId);
    }

    await cart.save();
    return res.json({ success: true, items: visibleSavedItems(cart.items) });
  } catch (err) {
    res.status(500).json({ message: "Unable to update the shopping bag. Refresh and try again." });
  }
};

export const clearCart = async (req, res) => {
  try {
    const userId = req.user.id;

    await Cart.findOneAndUpdate({ user: userId }, { items: [] });

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ message: "Unable to update the shopping bag. Refresh and try again." });
  }
};
