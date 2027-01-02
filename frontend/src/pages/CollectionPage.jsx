import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Search, ChevronDown } from "lucide-react";
import Header from "../components/Header";
import ProductCardV2 from "../components/ProductCardV2";
import SectionHeading from "../components/SectionHeading";
import { EmptyState, Skeleton } from "../components/UI";
import { api } from "../services/api";
import "../atelier/atelier.css";

const COPY = {
  bridals: {
    eyebrow: "The Bridal Edit",
    title: "For the moments that become heirlooms",
    intro: "An intimate presentation of ceremonial silhouettes, hand-finished detail and made-to-order bridal artistry.",
    heroClass: "kc-collection-hero-bridals",
  },
  "ready-to-wear": {
    eyebrow: "Modern heirlooms",
    title: "Ready, considered, effortless",
    intro: "Refined suits and separates for every day, celebrations and everything between.",
    heroClass: "kc-collection-hero-ready",
  },
  unstitched: {
    eyebrow: "Fabric · Detail · Possibility",
    title: "Begin with beautiful cloth",
    intro: "Explore textile-led edits with room to tailor, embroider and make the piece your own.",
    heroClass: "kc-collection-hero-unstitched",
  },
  "luxury-pret": {
    eyebrow: "Designer stories",
    title: "An expression of quiet luxury",
    intro: "Distinctive silhouettes and carefully considered finishes for a polished contemporary wardrobe.",
    heroClass: "kc-collection-hero-luxury",
  },
};

export default function CollectionPage({ mode = "products", collection = null }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("featured");
  const [category,setCategory]=useState("");
  const [availability,setAvailability]=useState("");
  const copy = COPY[collection] || {
    eyebrow: mode === "signature" ? "The Signature Edit" : "Khan's Couture",
    title: mode === "signature" ? "Signature pieces" : "The complete collection",
    intro: "A considered selection of clothing, colour and craft.",
    heroClass: "kc-collection-hero-ready",
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    async function load(){
      const rows=[];
      if(mode!=="signature"||collection==="luxury-pret"){
        for(let page=1;active;page++){
          const {data}=await api.get("/products",{params:{collection:collection||undefined,sort,page,limit:100}});
          rows.push(...(Array.isArray(data)?data:data.products));
          if(!(page<data.pagination?.pages))break;
        }
      }
      if(mode==="signature"){
        const {data}=await api.get("/signatures",{params:{sort}});
        rows.push(...(Array.isArray(data)?data:data.products||[]).map(row=>({...row,signature:true})));
      }
      if(active)setItems(rows);
    }
    load().catch(() => active && setItems([]))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [mode, collection, sort]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter(item=>{
      const stock=item.inventoryMode==="postgres"?!!item.variants?.some(v=>Number(v.stock)>0):Number(item.stock)>0;
      return (!category||category===item.category)&&(!availability||(availability==="stock"?stock:!stock))&&(!needle||[item.title,item.name,item.category,item.brand,item.productCode,item.sku,item.fabric?.top||item.fabric,...(item.colours||item.colors||[])].join(" ").toLowerCase().includes(needle));
    });
  }, [items, query, category, availability]);
  function reset(){setQuery("");setCategory("");setAvailability("");}

  const isBridal = collection === "bridals";
  const isReady = collection === "ready-to-wear";
  const isUnstitched = collection === "unstitched";
  const isLuxury = collection === "luxury-pret";

  return (
    <div className={`kc-collection kc-collection-${collection || "complete"}`}>
      <Header />
      <section className={`kc-collection-hero ${copy.heroClass}`}>
        <div className="kc-collection-hero-pattern" aria-hidden="true" />
        <motion.div
          className="kc-collection-hero-copy"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, ease: "easeOut" }}
        >
          <p className="kc-eyebrow">{copy.eyebrow}</p>
          <h1>{copy.title}</h1>
          <p>{copy.intro}</p>
        </motion.div>
        {isBridal && <div className="kc-bridal-frame" aria-hidden="true" />}
        {isLuxury && <div className="kc-luxury-mask" aria-hidden="true" />}
      </section>

      <main className="kc-collection-main">
        <div className="kc-shop-toolbar kc-signature-toolbar">
          <label className="kc-shop-search"><Search size={18}/><input type="search" aria-label="Search this collection" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search designs, fabrics, colours…"/></label>
          <label className="kc-shop-sort"><span>Garment</span><select aria-label="Garment type" value={category} onChange={e=>setCategory(e.target.value)}><option value="">All garments</option>{[...new Set(items.map(i=>i.category).filter(Boolean))].sort().map(c=><option key={c}>{c}</option>)}</select><ChevronDown size={16}/></label>
          <label className="kc-shop-sort"><span>Availability</span><select aria-label="Availability" value={availability} onChange={e=>setAvailability(e.target.value)}><option value="">All pieces</option><option value="stock">In stock</option><option value="demand">Made on demand</option></select><ChevronDown size={16}/></label>
          <label className="kc-shop-sort"><span>Sort by</span><select value={sort} onChange={e=>setSort(e.target.value)} aria-label="Sort collection"><option value="featured">Featured</option><option value="newest">New arrivals</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="name">Name</option></select><ChevronDown size={16}/></label>
        </div>
        <div className="kc-shop-results"><span role="status">{loading?"Loading designs…":filtered.length+" of "+items.length+" designs"}</span>{(query||category||availability)&&<button onClick={reset}>Clear filters</button>}</div>

        {loading ? (
          <div className="kc-collection-grid">
            {[0, 1, 2, 3].map((item) => <Skeleton key={item} className="kc-product-skeleton" />)}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No pieces found"
            description="Try another search or clear the current filters."
            action={<button type="button" onClick={reset} className="kc-button kc-button-primary">Clear filters</button>}
          />
        ) : (
          <>
            {isBridal && (
              <div className="kc-bridal-story">
                <SectionHeading eyebrow="Crafted for celebration" title="Ceremony, in every detail" description="Bridal enquiries can be tailored through a personal consultation." />
              </div>
            )}
            {isUnstitched && (
              <div className="kc-unstitched-note">
                <span>Fabric · Shirt · Dupatta</span>
                <p>Custom stitching is available separately after fabric selection.</p>
              </div>
            )}
            <div className={`kc-collection-grid ${isReady ? "kc-grid-ready" : ""} ${isLuxury ? "kc-grid-luxury" : ""}`}>
              {filtered.map((item, index) => (
                <motion.div
                  key={item._id || item.id || index}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.12 }}
                  transition={{ duration: 0.45, delay: Math.min(index * 0.035, 0.25) }}
                  className={isLuxury && index % 5 === 0 ? "kc-luxury-feature" : ""}
                >
                  <ProductCardV2 product={item} variant={isBridal ? "bridal" : isUnstitched ? "textile" : isLuxury ? "luxury" : "ready"} />
                </motion.div>
              ))}
            </div>
          </>
        )}

        {isBridal && (
          <aside className="kc-bridal-consult">
            <div><p className="kc-eyebrow">Bridal consultation</p><h2>Shape the piece around your ceremony.</h2></div>
            <button type="button" className="kc-button kc-button-gold" onClick={() => window.location.assign("/custom-order")}>
              Begin enquiry <ArrowRight size={17} />
            </button>
          </aside>
        )}
        {isUnstitched && (
          <aside className="kc-unstitched-consult">
            <p>Selected a fabric?</p>
            <button type="button" className="kc-button kc-button-outline" onClick={() => window.location.assign("/custom-order")}>Request custom stitching</button>
          </aside>
        )}
      </main>
    </div>
  );
}
