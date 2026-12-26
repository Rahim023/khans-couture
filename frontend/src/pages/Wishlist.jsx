import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Heart } from "lucide-react";
import Header from "../components/Header";
import PopupModal from "../components/PopupModal";
import { Foot, Photo } from "../atelier/Common";
import { useCurrency } from "../context/CurrencyContext";
import { hasDemo } from "../storefront/demo";
import { useWishlist } from "./WishlistContext";
import "../storefront/customer.css";

export default function Wishlist() {
  const { wishlist, loading, removeFromWishlist } = useWishlist();
  const { currencySymbol, convertPrice } = useCurrency();
  const [error, setError] = useState("");
  async function remove(item) {
    if (!await removeFromWishlist(item.id)) setError("Could not remove this piece. Please try again.");
  }

  return (
    <>
      <Header />
      <PopupModal isOpen={!!error} title="Unable to update wishlist" message={error} tone="warning" closeModal={() => setError("")} />
      <main className="at kc-customer">
        <section className="at-intro">
          <div><Link to="/">Home</Link> / Wishlist</div>
          <h1>Wishlist</h1>
          <p>Your saved pieces, all in one place.</p>
        </section>
        <section className="at-gridwrap kc-customer-content">
          <div className="kc-customer-bar"><span>{loading ? "Loading pieces…" : `${wishlist.length} ${wishlist.length === 1 ? "piece" : "pieces"}`}</span><Link to="/products">Explore collection</Link></div>
          {!loading && !wishlist.length ? (
            <div className="kc-customer-empty">
              <h2>No saved pieces yet</h2>
              <p>Save the designs you love to find them here later.</p>
              <Link className="at-btn" to="/products">Explore collection</Link>
            </div>
          ) : (
            <div className="at-grid kc-wishlist-grid">
              {wishlist.map((item) => {
                const path = item.slug ? `/signature/${encodeURIComponent(item.slug)}` : `/product/${encodeURIComponent(item.id)}`;
                return (
                  <article key={item.id}>
                    <div className="at-photo">
                      <Link to={path} aria-label={`View ${item.title}`}><Photo src={item.img} alt={item.title} /></Link>
                      <button className="at-heart" type="button" aria-label={`Remove ${item.title} from wishlist`} onClick={() => remove(item)}><Heart size={18} fill="currentColor" /></button>
                    </div>
                    <h2><Link to={path}>{hasDemo([item]) && "Demo · "}{item.title}</Link></h2>
                    <p>{currencySymbol}{convertPrice(item.price)}</p>
                    <Link className="kc-product-link" to={path}>View &amp; choose options</Link>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
      <Foot />
    </>
  );
}
