import {visibility,visibleSavedItems,previewItem,showDemos} from "../services/demoCatalogue.js";
import Wishlist from "../models/Wishlist.js";
import Product from "../models/Products.js";
import Signature from "../models/Signature.js";
import mongoose from "mongoose";
import { normalizeProduct, normalizeSignature } from "../utils/normalizeProduct.js";

/**
 * Helper: Format wishlist items for frontend
 */
const formatWishlistItems = (items) => {
  return visibleSavedItems(items).map(item => {
    const id = item.id ? (typeof item.id === 'string' ? item.id : item.id.toString()) : String(item._id || '');
    return {
      id: id,
      title: item.title,
      price: item.price,
      img: item.img,
    };
  });
};

/**
 * GET /wishlist
 * Returns user's wishlist
 */
export const getWishlist = async (req, res) => {
  try {
    const userId = req.user._id;

    const wishlist = await Wishlist.findOne({ user: userId });
    if (!wishlist) {
      return res.status(200).json({ 
        success: true, 
        items: [] 
      });
    }

    const formattedItems = formatWishlistItems(wishlist.items);
    res.status(200).json({ 
      success: true, 
      items: formattedItems 
    });
  } catch (err) {
    console.error("❌ getWishlist error:", err.name);
    res.status(500).json({ 
      success: false,
      message: "Server error fetching wishlist"
    });
  }
};

/**
 * POST /wishlist/add
 * Body: { productId }
 * Fetches product from DB, adds to wishlist if not exists
 */
export const addToWishlist = async (req, res) => {
  try {

    const productId = req.body?.productId;
    const userId = req.user._id;

    if (!productId || !["string", "number"].includes(typeof productId)) {
      return res.status(400).json({ 
        success: false,
        message: "❌ productId is required in request body" 
      });
    }

    // Find product by string _id using native query - check BOTH Product and Signature collections
    // Try to convert to ObjectId if valid MongoDB ID
    let searchId = productId;
    try {
      if (mongoose.Types.ObjectId.isValid(productId)) {
        searchId = new mongoose.Types.ObjectId(productId);
      }
    } catch {
      // Legacy catalogue keys can be plain strings.
      searchId = productId;
    }

    if(previewItem(productId)&&!showDemos())return res.status(404).json({message:"Sample unavailable"});
    let product = await Product.findOne({ _id: searchId, $and:[visibility()],status:{$nin:["archived","draft"]},"salesChannels.online":{$ne:false} });
    
    if (!product && mongoose.Types.ObjectId.isValid(productId)) {
      // Try Signature collection if not found in Product
      product = await Signature.findOne({ _id: searchId });
    }

    // If still not found, try searching by numeric 'id' field (for Signature documents)
    if (!product) {
      const numericId = Number(productId);
      if (!Number.isNaN(numericId)) {
        product = await Signature.findOne({ id: numericId });
      }
    }
    
    if (!product) {
      return res.status(404).json({ 
        success: false,
        message: "❌ Product not found in database" 
      });
    }

    // Get or create user's wishlist
    let wishlist = await Wishlist.findOne({ user: userId });
    if (!wishlist) {
      wishlist = new Wishlist({ user: userId, items: [] });
    }

    // Check if product already in wishlist (compare as strings)
    const exists = wishlist.items.some(
      item => String(item.id) === String(productId)
    );

    if (exists) {
      console.warn("⚠️ [addToWishlist] Product already in wishlist");
      const formattedItems = formatWishlistItems(wishlist.items);
      return res.status(200).json({ 
        success: true, 
        message: "⚠️ Product already in wishlist",
        items: formattedItems 
      });
    }

    // Add new product to wishlist with string _id
    const wishlistItemId = String(product._id);
    const normalizedProduct = product instanceof Signature
      ? normalizeSignature(product.toObject ? product.toObject() : product)
      : normalizeProduct(product.toObject ? product.toObject() : product);
    wishlist.items.push({
      id: wishlistItemId,
      title: normalizedProduct.title,
      price: normalizedProduct.price,
      img: normalizedProduct.img,
    });

    await wishlist.save();

    // Return formatted wishlist items
    const formattedItems = formatWishlistItems(wishlist.items);
    res.status(200).json({ 
      success: true, 
      message: "✅ Added to wishlist",
      items: formattedItems 
    });
  } catch (err) {
    console.error("❌ [addToWishlist] Error:", err.name);
    res.status(500).json({ 
      success: false,
      message: "Server error adding to wishlist"
    });
  }
};

/**
 * DELETE /wishlist/:id
 * Removes a product from wishlist
 */
export const removeWishlistItem = async (req, res) => {
  try {
    const userId = req.user._id;
    const productId = req.params.id;

    if (!productId) {
      return res.status(400).json({ 
        success: false,
        message: "❌ Product ID is required in URL" 
      });
    }

    let wishlist = await Wishlist.findOne({ user: userId });
    if (!wishlist) {
      return res.status(200).json({ 
        success: true, 
        items: [] 
      });
    }

    // Filter out the item to remove
    wishlist.items = wishlist.items.filter(
      item => String(item.id) !== productId
    );
    await wishlist.save();

    // Return formatted items
    const formattedItems = formatWishlistItems(wishlist.items);
    res.status(200).json({ 
      success: true, 
      items: formattedItems 
    });
  } catch (err) {
    console.error("❌ removeWishlistItem error:", err.name);
    res.status(500).json({ 
      success: false,
      message: "Server error removing from wishlist"
    });
  }
};
