import {visibility} from "../services/demoCatalogue.js";
import {withStock} from "../services/inventory.js";
import Product from "../models/Products.js";
import { normalizeProduct, normalizeSection } from "../utils/normalizeProduct.js";

const formatProduct = (product) => normalizeProduct(product);

export const getAllProducts = async (req, res) => {
  try {
    const { western, indian, men, women, wedding, signature, discover, section, collection, category, sort, page, limit } = req.query;

    const filter = {
      $and: [visibility()],
      status: { $nin: ["draft", "archived"] },
      "salesChannels.online": { $ne: false },
    };

    if (western === "true") filter.Western = true;
    if (indian === "true") filter.Indian = true;
    if (men === "true") filter.Men = true;
    if (women === "true") filter.Women = true;
    if (wedding === "true") filter.Wedding = true;
    if (signature === "true") filter.Signature = true;
    if (discover === "true") filter.Discover = true;
    if (collection) filter.collections = collection;
    if (category) filter.category = category;

    const normalizedSection = section ? normalizeSection(section) : null;
    if (normalizedSection) {
      const sectionMatch = { $or: [{ section: normalizedSection }, { sections: normalizedSection }, { Wedding: normalizedSection === "wedding" }, { Signature: normalizedSection === "signature" }, { Discover: normalizedSection === "discover" }, { kurti: normalizedSection === "kurti" }] };
      Object.assign(filter, sectionMatch);
    }

    let query = Product.find(filter);
    if (sort === "price-asc") query = query.sort({ price: 1 });
    else if (sort === "price-desc") query = query.sort({ price: -1 });
    else if (sort === "name") query = query.sort({ title: 1 });
    else if (sort === "newest") query = query.sort({ createdAt: -1 });
    else if (sort === "featured") query = query.sort({ "merchandising.isFeatured": -1, trending: -1 });

    const safeLimit = Math.min(Math.max(Number(limit) || 24, 1), 100);
    const safePage = Math.max(Number(page) || 1, 1);
    const [products, total] = await Promise.all([
      query.skip((safePage - 1) * safeLimit).limit(safeLimit).lean(),
      Product.countDocuments(filter),
    ]);
    return res.json({
      products: await withStock(products.map(formatProduct)),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        pages: Math.ceil(total / safeLimit),
      },
    });
  } catch (err) {
    console.error("❌ Error in getAllProducts:", err);
    return res.status(500).json({ message: "Server Error" });
  }
};

export const getTrendingProducts = async (req, res) => {
  try {
    const products = await Product.find({
      trending: true,
      $and: [visibility()],
      status: { $nin: ["draft", "archived"] },
      "salesChannels.online": { $ne: false },
    }).lean();
    return res.json(await withStock(products.map(formatProduct)));
  } catch (err) {
    console.error("❌ Error in getTrendingProducts:", err);
    return res.status(500).json({ message: "Server Error" });
  }
};

export const getProductById = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await Product.findOne({
      _id: id,
      $and: [visibility()],
      status: { $nin: ["draft", "archived"] },
      "salesChannels.online": { $ne: false },
    }).lean();

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    return res.json((await withStock([formatProduct(product)]))[0]);
  } catch (err) {
    console.error("❌ Error in getProductById:", err);
    return res.status(500).json({ message: "Server Error" });
  }
};
