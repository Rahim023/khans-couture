export const origin = "https://khanscouture.com";
const brand = "Khan’s Couture";
export const pages = {
  "/": ["Khan’s Couture | Bridal Wear & Custom Stitching in Nawanshahr", "Explore hand-embroidered suits, bridal lehengas and ready-to-wear Indian outfits. Visit Khan’s Couture in Nawanshahr, Punjab for custom stitching and fittings."],
  "/contact": ["Visit our Nawanshahr showroom", "Find Khan’s Couture in Nawanshahr, Punjab. Check opening hours and get directions for a bridal consultation or custom fitting."],
  "/products": ["Indian suits, lehengas and occasion wear", "Browse the Khan’s Couture collection, from unstitched suits to embroidered occasion wear, and enquire about sizing and availability."],
  "/bridals": ["Bridal lehengas in Nawanshahr", "Explore bridal wear and hand embroidery at Khan’s Couture. Discuss your wedding outfit, fabric and fitting with our Nawanshahr atelier."],
  "/ready-to-wear": ["Ready-to-wear Indian outfits", "Explore ready-to-wear suits and Indian outfits from Khan’s Couture. Check colours and sizes for your next occasion."],
  "/unstitched": ["Unstitched suits and fabrics", "Choose an unstitched suit or fabric and enquire about custom stitching at our Nawanshahr showroom."],
  "/luxury-pret": ["Luxury Prêt | Embroidered evening wear", "Discover embroidered evening wear and occasion outfits from the Khan’s Couture Luxury Prêt collection."],
  "/our-story": ["Our story | From Bareilly to Nawanshahr", "How our family’s tailoring workshop in Bareilly grew into Khan’s Couture in Punjab, with a focus on hand embroidery and fit."],
  "/shipping": ["Shipping and delivery", "Read about shipping, delivery timelines and how to confirm arrangements for your Khan’s Couture order."],
  "/returns": ["Returns and exchanges", "Check the return and exchange policy for your Khan’s Couture purchase."],
  "/faq": ["Frequently asked questions", "Find answers about ordering, sizing, custom stitching and delivery at Khan’s Couture."],
};
export function metadata(path, product, image, failed = false) {
  path = path.replace(/\/+$/, "") || "/";
  const detail = /^\/(product|signature)\/[^/]+$/.test(path);
  const page = pages[path];
  if (product?.isDemo) return {title:brand,robots:"noindex,follow"};
  if (!page && !(detail && product?.title)) {
    return {title:brand, robots:detail && !failed ? "index,follow" : "noindex,follow"};
  }
  const url = origin + path;
  const title = page ? page[0] : String(product.title);
  const description = page ? page[1] : String(product.description || title + " at Khan’s Couture, Nawanshahr. Enquire about availability and sizing.").replace(/\s+/g," ").slice(0,180);
  let photo;
  if (image) try {
    const parsed = new URL(image,origin);
    if (parsed.protocol === "https:" && !parsed.username && !parsed.password) photo=parsed.href;
  } catch { /* A missing image should not block the product page. */ }
  const store = {
    "@context":"https://schema.org", "@type":"ClothingStore", "@id":origin+"/#store",
    name:brand, url:origin+"/", image:origin+"/kc/hero.webp",
    address:{"@type":"PostalAddress",addressLocality:"Nawanshahr",addressRegion:"Punjab",addressCountry:"IN"},
    sameAs:["https://www.instagram.com/khans.couture_/"]
  };
  let schema = path === "/" || path === "/contact" ? store : undefined;
  const price = Number(product?.price);
  if (detail && !product.priceFrom && Number.isFinite(price) && price > 0) {
    const available = product.inventoryMode === "postgres"
      ? product.variants?.some(v=>v.stock>0) : product.stock>0;
    schema = {
      "@context":"https://schema.org","@type":"Product",name:title,url,description,image:photo,
      offers:{"@type":"Offer",url,price,priceCurrency:"INR",
        availability: "https://schema.org/" + (available ? "InStock" : "OutOfStock")}
    };
  }
  return {title:path === "/" ? title : title+" | "+brand, description, url, schema,
    image:photo || origin+"/kc/hero.webp", robots:"index,follow,max-image-preview:large"};
}

// Generate identical head elements for direct visits and client-side navigation.
export function headTags(meta) {
  const tags = [["meta",{name:"robots",content:meta.robots}]];
  if (!meta.url) return tags;
  tags.push(["link",{rel:"canonical",href:meta.url}],["meta",{name:"description",content:meta.description}]);
  for (const key of ["title","description","url","image"]) {
    tags.push(["meta",{property:"og:"+key,content:meta[key]}]);
  }
  if (meta.schema) tags.push(["script",{type:"application/ld+json"},JSON.stringify(meta.schema).replaceAll("<","\\u003c")]);
  return tags;
}
export function applyHead(...args) {
  const meta = metadata(...args);
  document.title = meta.title;
  document.head.querySelectorAll("[data-kc-search]").forEach(node=>node.remove());
  for(const [name,attributes,value] of headTags(meta)) {
    const node = document.createElement(name);
    node.setAttribute("data-kc-search","");
    for (const [key,val] of Object.entries(attributes)) node.setAttribute(key,val);
    if (value) node.textContent=value;
    document.head.append(node);
  }
}
