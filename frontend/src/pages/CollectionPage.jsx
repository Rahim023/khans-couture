import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Heart, Search, SlidersHorizontal } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import ProductCardV2 from "../components/ProductCardV2";
import SectionHeading from "../components/SectionHeading";
import { EmptyState, Skeleton } from "../components/UI";
import { api } from "../services/api";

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
        rows.push(...(Array.isArray(data)?data:data.products||[]));
      }
      if(active)setItems(rows);
    }
    load().catch(() => active && setItems([]))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [mode, collection, sort]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((item) =>
      [item.title, item.name, item.category, item.brand]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle))
    );
  }, [items, query]);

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
        <div className="kc-collection-toolbar">
          <label className="kc-search-field">
            <Search size={17} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search this collection" />
          </label>
          <div className="kc-sort-control">
            <SlidersHorizontal size={16} />
            <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort collection">
              <option value="featured">Featured</option>
              <option value="newest">New arrivals</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
              <option value="name">Name</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="kc-collection-grid">
            {[0, 1, 2, 3].map((item) => <Skeleton key={item} className="kc-product-skeleton" />)}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No pieces found"
            description="Try another search or clear the current filters."
            action={<button type="button" onClick={() => setQuery("")} className="kc-button kc-button-primary">Clear search</button>}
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
      <Footer />
    </div>
  );
}
