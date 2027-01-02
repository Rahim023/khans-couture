import React from "react";
import { Heart, Eye } from "lucide-react";
import { useNavigate } from "react-router-dom";
import RequestPiece from "./RequestPiece";
import { useCurrency } from "../context/CurrencyContext";

export default function ProductCardV2({ product, variant = "standard" }) {
  const navigate = useNavigate();
  const {currency,convertPrice}=useCurrency();
  const demand = !product.isDemo && (product.inventoryMode==="postgres" ? !product.variants?.some(v=>Number(v.stock)>0) : product.stock!=null&&Number(product.stock)<=0);
  const id = product._id || product.id;
  const image = product.images?.find((entry) => entry?.isPrimary)?.url
    || (typeof product.images?.[0]==="string"?product.images[0]:product.images?.[0]?.url)
    || product.img
    || "";
  const open = () => navigate(product.signature&&product.slug?`/signature/${encodeURIComponent(product.slug)}`:`/product/${encodeURIComponent(id)}`);

  return (
    <article className={`kc-product-card kc-product-card-${variant}`}>
      <button className="kc-product-media" type="button" onClick={open} aria-label={`View ${product.title}`}>
        {image ? <img src={image} alt={product.title || "Product"} loading="lazy" /> : <div className="kc-product-media-placeholder">Image unavailable</div>}
        <span className="kc-product-wishlist" aria-hidden="true"><Heart size={17} /></span>
      </button>
      <div className="kc-product-copy">
        <div>
          <p className="kc-product-category">{product.category || ""}</p>
          <h3>{product.isDemo && "Demo · "}{product.title || "Untitled piece"}</h3>
        </div>
        <button type="button" className="kc-product-view" onClick={open} aria-label={`View ${product.title}`}><Eye size={16} /> View</button>
      </div>
      <div className="kc-price-status kc-feature-price"><span className="kc-product-price">{Number(product.price)>0?new Intl.NumberFormat("en-IN",{style:"currency",currency,minimumFractionDigits:0}).format(Number(convertPrice(product.price))):"Price on request"}</span>{demand&&<span className="kc-demand-badge">Made on demand</span>}</div>
      {demand&&<RequestPiece product={product}/>}
    </article>
  );
}
