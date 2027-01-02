import { useMember } from "../access/Member";
import { Score } from "../reviews/Reviews";
import React, { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { Heart, ImageOff } from "lucide-react";
import { useCurrency } from "../context/CurrencyContext";
import { useWishlist } from "../pages/WishlistContext";
import { catalogue, primaryImage } from "./catalogue";

import { api } from "../services/api";
import { useShop } from "../business/shop";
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
              src={src}
              alt=""
              onError={() => setBroken(true)}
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
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);
  const [version, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    catalogue(controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted)
          setItems(
            rows.filter(
              (p) =>
                p._id &&
                !["draft", "archived"].includes(p.status) &&
                p.salesChannels?.online !== false,
            ),
          );
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [version]);
  return { items, failed, retry: () => refresh((v) => v + 1) };
}
export default function Featured({ items, failed, retry, ratings }) {
  const [active, setActive] = useState("New arrivals");
  const rail = useRef(null);
  const [ranked,setRanked] = useState([]);
  const shop=useShop();
  useEffect(()=>{
    const c=new AbortController();
    api.get("/bestsellers",{signal:c.signal}).then(({data})=>{if(Array.isArray(data))setRanked(data)}).catch(()=>{});
    return ()=>c.abort();
  },[]);
  const edits=featuredEdits(items,shop,ranked);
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
          ) : items ? (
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
