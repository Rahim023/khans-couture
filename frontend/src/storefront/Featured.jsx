import { responsiveImage, retryOriginal } from "../media/images.mjs";
import { useMember } from "../access/Member";
import { Score } from "../reviews/Reviews";
import React, { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { Heart, ImageOff } from "lucide-react";
import { useCurrency } from "../context/CurrencyContext";
import { useWishlist } from "../pages/WishlistContext";
import { catalogue, primaryImage } from "./catalogue";

import { publicApi } from "../services/api";
import { featuredEdits } from "./edits.mjs";
function Piece({ product,ratings }) {
  const { currency, convertPrice } = useCurrency();
  const { wishlist, addToWishlist, removeFromWishlist } = useWishlist();
  const [broken, setBroken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const id = product._id;
  const saved = wishlist.some((item) =>
    [item.id, item.productId, item._id].includes(id),
  );
  const src = primaryImage(product);
  const { requireLogin } = useMember();
  async function toggle() {
    if (!requireLogin()) return;
    setBusy(true);
    try {
      const ok = saved
        ? await removeFromWishlist(id)
        : await addToWishlist({ ...product, img: src });
      setMessage(
        !ok && localStorage.getItem("token") ? "Please try again." : "",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="kc-piece">
      <Link to={"/product/" + encodeURIComponent(id)}>
        <div>
          {src && !broken ? (
            <img
              loading="lazy"
              decoding="async"
              {...responsiveImage(src)}
              alt=""
              onError={(e) => { if (!retryOriginal(e.currentTarget, src)) setBroken(true); }}
            />
          ) : (
            <ImageOff aria-label="Image unavailable" />
          )}
        </div>
        <h3>{product.isDemo && "Demo · "}{product.title || product.name}</h3>
        <Score stats={ratings?.get(String(id))}/>
        <span className="kc-price-status kc-feature-price"><span>{product.price != null
          ? new Intl.NumberFormat("en-IN", {
              style: "currency",
              currency,
              minimumFractionDigits: 0,
            }).format(Number(convertPrice(product.price))) + (product.sellingUnit==="metre" ? " / m" : "")
          : "Price on request"}</span>{!product.isDemo && (product.inventoryMode==="postgres" ? !product.variants?.some(v=>Number(v.stock)>0) : product.stock!=null&&Number(product.stock)<=0) && <span className="kc-demand-badge">Made on demand</span>}</span>
      </Link>
      <button
        aria-label={"Save " + product.title}
        aria-pressed={saved}
        onClick={toggle}
        disabled={busy}
      >
        <Heart size={18} fill={saved ? "currentColor" : "none"} />
      </button>
      {message && <p role="alert">{message}</p>}
    </article>
  );
}
export function useCatalogue() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [version, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    publicApi.get("/products/home", { signal: controller.signal })
      .then(({ data }) => {
        if (!data?.edits || !Number.isFinite(data.available)) throw Error("Invalid featured catalogue");
        return data;
      })
      .catch(async error => {
        if (controller.signal.aborted) throw error;
        // Compatibility during independent frontend/backend rollouts, and
        // back to paginated reads for very large catalogues.
        if (![404, 409].includes(error.response?.status)) throw error;
        const items = await catalogue(controller.signal);
        const ranked = await publicApi.get("/bestsellers", { signal: controller.signal })
          .then(r => r.data).catch(() => []);
        const settings = await publicApi.get("/business-settings", { signal: controller.signal })
          .then(r => r.data).catch(() => ({}));
        return {
          edits: featuredEdits(items, settings, ranked),
          available: items.filter(p => !p.isDemo && Number(p.stock) > 0).length,
        };
      })
      .then(value => {
        if (!controller.signal.aborted) setData(value);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [version]);
  return { data, failed, retry: () => refresh((v) => v + 1) };
}
export default function Featured({ data, failed, retry, ratings }) {
  const [active, setActive] = useState("New arrivals");
  const rail = useRef(null);
  const edits = data?.edits || { "New arrivals": [] };
  const current=edits[active]?active:"New arrivals";
  const rows=edits[current];
  return (
    <section className="kc-feature" id="featured">
      <h2>Featured pieces</h2>
      <div className="kc-filters">
        {Object.keys(edits).map((name) => (
          <button
            key={name}
            aria-pressed={name === current}
            onClick={() => {
              setActive(name);
              rail.current?.scrollTo?.(0, 0);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {rows?.length ? (
        <div ref={rail} className="kc-rail">
          {rows.map((p) => (
            <Piece ratings={ratings} product={p} key={p._id} />
          ))}
        </div>
      ) : (
        <div className="kc-unavailable" role="status">
          {failed ? (
            <button onClick={retry}>Couldn’t load pieces. Try again →</button>
          ) : data ? (
            "Our collection is being refreshed."
          ) : (
            "Loading pieces…"
          )}
        </div>
      )}
      <Link className="kc-more" to="/products">
        View all pieces →
      </Link>
    </section>
  );
}
