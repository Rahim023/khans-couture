export const asList = (value) => Array.isArray(value) ? value.filter(Boolean) : [];

export function getProductOptions(product, colour = "", size = "", signature = false) {
  const variants = asList(product.variants);
  const tracked = product.inventoryMode === "postgres";
  const listedColours = asList(product.colours).length ? asList(product.colours) : asList(product.colors);
  const colours = listedColours.length ? listedColours : [...new Set(variants.map((item) => item.colour).filter(Boolean))];
  const sizes = asList(product.sizes).length ? asList(product.sizes) : [...new Set(variants.map((item) => item.size).filter(Boolean))];
  const unstitched = ["unstitched", "discover"].includes(String(product.section || product.category || "").toLowerCase());
  const sizeRequired = (tracked || !unstitched || signature) && sizes.length > 0;
  const variant = tracked ? variants.find((item) => (item.colour || "") === colour && (item.size || "") === size) : null;
  const stock = tracked
    ? variants.filter((item) => (item.colour || "") === colour && (!size || (item.size || "") === size)).reduce((sum, item) => sum + (Number(item.stock) || 0), 0)
    : Number(product.stock) || 0;
  return { variants, tracked, colours, sizes, sizeRequired, variant, stock };
}
