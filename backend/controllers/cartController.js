import {previewItem,showDemos,visibleSavedItems,visibility} from "../services/demoCatalogue.js";
import Product from "../models/Products.js";
import Signature from "../models/Signature.js";
import {mode,withStock} from "../services/inventory.js";
// ⭐⭐⭐ FINAL CART CONTROLLER (paste into controllers/cartController.js)
import Cart from "../models/Cart.js";

const normalizeProductId = (value) => {
  if (value === undefined || value === null) return "";
  return String(value).trim();
};

export const getCart = async (req, res) => {
  try {
    const userId = req.user.id;

    let cart = await Cart.findOne({ user: userId });
    if (!cart) return res.json({ items: [] });

    // Return a consistent shape: { items: [...] }
    return res.json({ items: visibleSavedItems(cart.items) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const addToCart = async (req, res) => {
  try {
    const userId = req.user.id;
    const { productId, title, price, img, quantity, size, colour, color, sku, slug, requiresSize } = req.body;
    const normalizedProductId = normalizeProductId(productId);

    if (!normalizedProductId) {
      return res.status(400).json({ message: "Product ID is required" });
    }

    if(previewItem(normalizedProductId)){
      if(!showDemos() || !await Product.exists({_id:normalizedProductId,$and:[visibility()],status:{$nin:["archived","draft"]},"salesChannels.online":{$ne:false}})){
        return res.status(404).json({message:"Sample unavailable"});
      }
    }
    let cart = await Cart.findOne({ user: userId });

    if (!cart) {
      cart = await Cart.create({
        user: userId,
        items: []
      });
    }

    const existing = cart.items.find(
      (item) =>
        String(item.productId) === normalizedProductId &&
        String(item.size || "") === String(size || "") &&
        String(item.colour || item.color || "") === String(colour || color || "")
    );

    if(mode()==="postgres"){
      const count=Number(quantity??1);
      if(!Number.isSafeInteger(count)||count<1)return res.status(400).json({message:"Invalid quantity"});
      const product=await Product.findById(normalizedProductId).lean();
      let available=0;
      if(product&&!product.isDemo&&product.salesChannels?.online!==false&&!["draft","archived"].includes(product.status)){
        const [live]=await withStock([product]);
        const variant=live.variants.find(v=>v.size===(size||"")&&v.colour===(colour||color||""));
        available=variant?.stock||0;
      }else if(!product&&/^[a-f0-9]{24}$/i.test(normalizedProductId)){
        const signature=await Signature.findOne({_id:normalizedProductId,isDemo:{$ne:true}}).lean();
        available=Number(signature?.stock)||0;
      }
      if((existing?.quantity||0)+count>available)return res.status(409).json({message:"Insufficient stock"});
    }

    if (existing) {
      existing.quantity += Number(quantity || 1);
      if (sku) existing.sku = String(sku);
      if (slug) existing.slug = String(slug);
      if (requiresSize !== undefined) existing.requiresSize = Boolean(requiresSize);
    } else {
      cart.items.push({
        productId: normalizedProductId,
        title,
        price,
        img,
        quantity: Number(quantity || 1),
        size,
        colour: String(colour || color || ""),
        sku: String(sku || ""),
        slug: String(slug || ""),
        requiresSize: Boolean(requiresSize),
      });
    }

    await cart.save();
    res.json({ success: true, items: visibleSavedItems(cart.items) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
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
    if (size || selectedColour) {
      cart.items = cart.items.filter(
        (i) =>
          !(
            i.productId === productId &&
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
    res.status(500).json({ message: err.message });
  }
};

export const clearCart = async (req, res) => {
  try {
    const userId = req.user.id;

    await Cart.findOneAndUpdate({ user: userId }, { items: [] });

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
