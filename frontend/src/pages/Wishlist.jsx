import Footer from "../components/Footer";
import React, { useState } from "react";
import { Link } from "react-router-dom";
import { WishCard } from "../storefront/Selection";
import Header from "../components/Header";
import PopupModal from "../components/PopupModal";

import { useWishlist } from "./WishlistContext";
import "../storefront/customer.css";

export default function Wishlist() {
  const { wishlist, loading, removeFromWishlist } = useWishlist();
  const [error, setError] = useState("");
  const [added,notify]=useState(false);
  async function remove(id,quiet=false) {
    const ok=await removeFromWishlist(id);
    if(!ok&&!quiet)setError("Could not remove this piece. Please try again.");
    if(ok&&quiet)notify(true);
    return ok;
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
          {added&&<p role="status">Added to your bag. <Link className="cf-link" to="/cart">Review bag</Link></p>}
          {!loading && !wishlist.length ? (
            <div className="kc-customer-empty">
              <h2>No saved pieces yet</h2>
              <p>Save the designs you love to find them here later.</p>
              <Link className="at-btn" to="/products">Explore collection</Link>
            </div>
          ) : (
            <div className="at-grid kc-wishlist-grid">
              {wishlist.map(item=><WishCard key={item.id} item={item} remove={remove}/>)}
            </div>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
