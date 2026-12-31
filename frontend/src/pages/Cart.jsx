import RequestPiece from "../components/RequestPiece";
import Footer from "../components/Footer";
import { useBagAvailability } from "../storefront/useBagAvailability";
import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Minus, Plus, Trash2 } from "lucide-react";
import {checkBag} from "../storefront/Selection";
import Header from "../components/Header";
import PopupModal from "../components/PopupModal";
import { Photo } from "../atelier/Common";
import { useCurrency } from "../context/CurrencyContext";
import { hasDemo } from "../storefront/demo";
import { useCart } from "./CartContext";
import "../storefront/customer.css";

export default function Cart() {
  const { cart, mergeError, setQuantity, removeFromCart, clearCart } = useCart();
  const { currencySymbol, convertPrice, getLineMinorUnits, formatMinorUnits } = useCurrency();
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { ready, issue, refresh,soldOut } = useBagAvailability(cart);
  const total = cart.reduce((sum, item) => sum + getLineMinorUnits(item.price, item.quantity), 0);
  const count = cart.reduce((sum, item) => sum + (item.sellingUnit==="metre"?1:Number(item.quantity || 0)), 0);

  async function changeQuantity(item, delta) {
    setBusy(true);
    try {
      if(delta>0&&!localStorage.getItem("token")){
        const lines=cart.filter(x=>x.id===item.id).map(x=>x===item?{...x,quantity:x.quantity+delta}:x);
        await checkBag(lines);
      }
      if (!await setQuantity(item,Number((Number(item.quantity)+delta).toFixed(2)))) setError("Could not update your bag.");
    } catch(err) { setError(err.response?.data?.message||err.message||"Could not update your bag. Please try again."); }
    finally { setBusy(false); }
  }
  async function remove(item) {
    if (!await removeFromCart(item.id, item.size, item.colour || item.color,item.stitching)) {
      setError("Could not remove this piece. Please try again.");
    }
  }
  async function clear() {
    setConfirmClear(false);
    if (!await clearCart()) setError("Could not clear your bag. Please try again.");
  }

  return (
    <>
      <Header />
      <PopupModal isOpen={!!error} title="Unable to update bag" message={error} tone="warning" closeModal={() => setError("")} />
      <PopupModal isOpen={confirmClear} title="Clear your bag?" message="All items will be removed from your shopping bag." tone="warning" actionLabel="Clear bag" onAction={clear} closeModal={() => setConfirmClear(false)} />
      <main className="at kc-customer">
        <section className="at-intro">
          <div><Link to="/">Home</Link> / Shopping bag</div>
          <h1>Shopping bag</h1>
          <p>Review your selected pieces before continuing.</p>
        </section>
        <section className="at-gridwrap kc-customer-content">
          {mergeError&&<p role="alert">Your guest bag remains on this device. {mergeError}</p>}
          <div className="kc-customer-bar"><span>{count} {count === 1 ? "item" : "items"}</span><Link to="/products">Continue shopping</Link></div>
          {!cart.length ? (
            <div className="kc-customer-empty">
              <h2>Your bag is empty</h2>
              <p>Explore the collection and find something you love.</p>
              <Link className="at-btn" to="/products">Explore collection</Link>
            </div>
          ) : (
            <div className="kc-bag-layout">
              <div>
                {cart.map((item, index) => (
                  <article className="kc-bag-item" key={`${item.id}-${item.size || ""}-${item.colour || item.color || ""}-${index}`}>
                    <Link to={item.slug ? `/signature/${encodeURIComponent(item.slug)}` : `/product/${encodeURIComponent(item.id)}`} className="kc-bag-image"><Photo src={item.img} alt={item.title} /></Link>
                    <div className="kc-bag-details">
                      <h2>{hasDemo([item]) && "Demo · "}{item.title}</h2>
                      {item.stitching && <p><b>Stitching requested</b> · quoted separately</p>}
                      {item.size && <p>Size: {item.size}</p>}
                      {(item.colour || item.color) && <p>Colour: {item.colour || item.color}</p>}
                      <p>{currencySymbol}{convertPrice(item.price)} {item.sellingUnit==="metre"?"/ m":"each"}</p>
                      {soldOut?.item===item&&<RequestPiece product={soldOut.product} size={item.size} colour={item.colour||item.color} quantity={item.quantity} stitching={item.stitching}/>}
                      {item.sellingUnit==="metre" ? <label className="kc-length">Length (m)
                        <input key={item.quantity} type="number" step=".01" min=".01" max="999" required disabled={busy} defaultValue={item.quantity}
                          onBlur={e=>{const input=e.target, next=Number(input.value), valid=input.validity.valid;input.value=item.quantity;
                            if (!valid) return setError("Enter a length from 0.01 to 999 m with up to two decimal places.");
                            if(next!==item.quantity)changeQuantity(item,next-item.quantity)}}
                          onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}/>
                      </label> : <div className="kc-quantity">
                        <button type="button" aria-label={`Decrease quantity of ${item.title}`} disabled={busy || item.quantity <= 1} onClick={() => changeQuantity(item, -1)}><Minus size={15} /></button>
                        <span>Qty {item.quantity}</span>
                        <button type="button" aria-label={`Increase quantity of ${item.title}`} disabled={busy} onClick={() => changeQuantity(item, 1)}><Plus size={15} /></button>
                      </div>}
                    </div>
                    <div className="kc-bag-end"><strong>{currencySymbol}{formatMinorUnits(getLineMinorUnits(item.price, item.quantity))}</strong><button type="button" disabled={busy} aria-label={`Remove ${item.title} from bag`} onClick={() => remove(item)}><Trash2 size={17} /> Remove</button></div>
                  </article>
                ))}
                <button className="kc-text-button" type="button" disabled={busy} onClick={() => setConfirmClear(true)}>Clear bag</button>
              </div>
              <aside className="kc-order-card">
                <h2>Order summary</h2>
                <div><span>Items ({count})</span><strong>{currencySymbol}{formatMinorUnits(total)}</strong></div>
                <div className="kc-order-total"><span>Estimated total</span><strong>{currencySymbol}{formatMinorUnits(total)}</strong></div>
                <p>Delivery, availability and final pricing will be confirmed by our team.</p>
                {hasDemo(cart) ? <p role="status">Remove demo pieces before ordering.</p>
                  : issue ? <p role="alert">{issue} <button className="cf-link" onClick={refresh}>Retry</button></p>
                  : !ready && <p role="status">Checking prices and stock…</p>}
                {ready && !busy ? <Link className="at-btn" to="/checkout">Review order</Link>
                  : <button type="button" className="at-btn" disabled>Review order</button>}
              </aside>
            </div>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
