import React from "react";
import { Heart, Eye } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function ProductCardV2({ product, variant = "standard" }) {
  const navigate = useNavigate();
  const id = product._id || product.id;
  const image = product.images?.find((entry) => entry.isPrimary)?.url
    || product.images?.[0]?.url
    || product.img
    || "";
  const open = () => navigate(`/product/${encodeURIComponent(id)}`);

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
      {Number(product.price) > 0 && <p className="kc-product-price">₹{Number(product.price).toLocaleString("en-IN")}</p>}
    </article>
  );
}
