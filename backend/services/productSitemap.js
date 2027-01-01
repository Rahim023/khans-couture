import Product from "../models/Products.js";
import { visibility } from "./demoCatalogue.js";

export async function productSitemap(req, res, next) {
  try {
    const products = await Product.find({
      $and: [visibility()],
      status: { $nin: ["draft", "archived"] },
      "salesChannels.online": { $ne: false },
      isDemo: { $ne: true },
    }).select("_id").lean();
    const paths = products
      .filter(({_id}) => _id && _id !== "." && _id !== "..")
      .map(({_id}) => "/product/" + encodeURIComponent(_id).replaceAll("'", "%27"));
    // Keep the feed valid even before the first product is published.
    if (!paths.length) paths.push("/products");
    const urls = paths.map(path => "<url><loc>https://khanscouture.com" + path + "</loc></url>");
    res.set("Cache-Control", "public, max-age=300").type("application/xml").send(
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls.join("\n") + "\n</urlset>"
    );
  } catch (error) {
    next(error);
  }
}
