import {validQuantity,Stitch,Length,canStitch} from "../storefront/Cloth";
import RequestPiece from "../components/RequestPiece";
import Footer from "../components/Footer";
import {useShop} from "../business/shop";
import { useBagAvailability } from "../storefront/useBagAvailability";
import React, { useMemo, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {api} from "../services/api";
import {displayAddress} from "../storefront/Profile";
import {checkBag} from "../storefront/Selection";
import Header from "../components/Header";
import PopupModal from "../components/PopupModal";
import WhatsAppOrderButton from "../components/WhatsAppOrderButton";
import { Photo } from "../atelier/Common";
import { useCurrency } from "../context/CurrencyContext";
import { hasDemo } from "../storefront/demo";
import { buildCartOrderMessage, getPublicSiteUrl, getCustomerName } from "../utils/whatsapp";
import { useCart } from "./CartContext";
import "../storefront/customer.css";

export default function Checkout() {
  const shop=useShop();
  const { cart, refreshBag } = useCart();
  const { country, currencySymbol, getLineMinorUnits, formatMinorUnits } = useCurrency();
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [addresses,setAddresses]=useState([]),[address,select]=useState("");
  const { ready, issue, refresh,soldOut } = useBagAvailability(cart);
  useEffect(()=>{
    if(localStorage.getItem("token"))api.get("/auth/profile").then(r=>setAddresses(r.data.addresses||[])).catch(()=>setAddresses([]))
  },[])
  const total = cart.reduce((sum, item) => sum + getLineMinorUnits(item.price, item.quantity), 0);
  const count = cart.reduce((sum, item) => sum + (item.sellingUnit==="metre"?1:Number(item.quantity || 0)), 0);
  const message = useMemo(() => {
    let user = null;
    try { user = JSON.parse(localStorage.getItem("user") || "null"); } catch { user = null; }
    const text = buildCartOrderMessage({ items: cart, country, origin: getPublicSiteUrl(), customerName: getCustomerName(user) });
    const summary=text && note.trim() ? `${text}\n\nCustomer note: ${note.trim()}` : text;
    return summary&&address?summary+"\nDelivery address: "+address:summary;
  }, [cart, country, note,address,shop]);

  const attempt=React.useRef(null);
  const [saved,setSaved]=useState(null);

  async function review() {
    if (!cart.length) { setError("Your bag is empty. Add a piece before contacting us."); return false; }
    if (cart.some((item) => !validQuantity(item,Number(item.quantity)))) {
      setError("Every item must have a valid quantity."); return false;
    }
    const missingSize = cart.find((item) => item.requiresSize && !String(item.size || "").trim());
    if (missingSize) { setError(`Please select a size for ${missingSize.title} before continuing.`); return false; }
    if (cart.some((item) => !item.title || !Number.isFinite(Number(item.price)) || Number(item.price) < 0)) {
      setError("Some product details are missing. Please remove and re-add the affected item."); return false;
    }
    try {
      await checkBag(cart);
      if(!localStorage.getItem("token")) return false;
      const items=cart.map(i=>({productId:String(i.productId||i.id||i._id||""),size:i.size||"",colour:i.colour||i.color||"",price:Number(i.price),stitching:!!i.stitching,quantity:Number(i.quantity)}));
      const fingerprint=JSON.stringify({items,note,address});
      if(attempt.current?.fingerprint!==fingerprint)attempt.current={fingerprint,key:crypto.randomUUID()};
      const token=localStorage.getItem("token");
      const {data}=await api.post("/orders/requests",{items,note,address,key:attempt.current.key,consume:true});
      if(token!==localStorage.getItem("token"))return false;
      setSaved({message,reference:data.reference,token,warning:!data.bagSynced});
      refreshBag().catch(()=>setSaved(s=>s&&({...s,warning:true})));
      return "Request "+data.reference+"\n"+message;
    } catch (e) {
      refresh();
      setError(e.response?.data?.message || (e.isAxiosError ? "Unable to confirm your request. Check My enquiries before retrying." : e.message));
      return false;
    }
  }

  return (
    <>
      <Header />
      <PopupModal isOpen={!!error} title="Please check your order" message={error} tone="warning" closeModal={() => setError("")} />
      <main className="at kc-customer">
        <section className="at-intro">
          <div><Link to="/">Home</Link> / <Link to="/cart">Shopping bag</Link> / Review</div>
          <h1>Review your order</h1>
          <p>Check your selection before contacting the boutique.</p>
        </section>
        <section className="at-gridwrap kc-customer-content">
          {saved && saved.token===localStorage.getItem("token") ? <div className="kc-request-saved" role="status">
            <small>Pending request · {saved.reference}</small>
            <h2>Your request is saved</h2>
            <p>Tap Send in WhatsApp to share the details with our boutique.</p>
            {saved.warning&&<p role="alert">Refresh your bag to check its contents. Do not submit this order again.</p>}
            <WhatsAppOrderButton message={"Request "+saved.reference+"\n"+saved.message} label="Reopen WhatsApp" className="at-btn"/>
            <Link className="cf-link" to={"/my-atelier?reference="+encodeURIComponent(saved.reference)}>Track request</Link>
            <Link className="cf-link" to="/products">Continue shopping</Link>
          </div> : <>
          <div className="kc-customer-bar"><span>{count} {count === 1 ? "item" : "items"}</span><Link to="/cart">Edit bag</Link></div>
          {!cart.length ? (
            <div className="kc-customer-empty"><h2>Your bag is empty</h2><p>Add a piece to start an enquiry.</p><Link className="at-btn" to="/products">Explore collection</Link></div>
          ) : (
            <div className="kc-bag-layout">
              <div>
                {cart.map((item, index) => (
                  <article className="kc-bag-item" key={`${item.id}-${item.size || ""}-${item.colour || item.color || ""}-${index}`}>
                    <div className="kc-bag-image"><Photo src={item.img} alt={item.title} /></div>
                    <div className="kc-bag-details">
                      <h2>{hasDemo([item]) && "Demo · "}{item.title}</h2>
                      {item.stitching && <p><b>Stitching requested</b> · quoted separately</p>}
                      {item.size && <p>Size: {item.size}</p>}
                      {(item.colour || item.color) && <p>Colour: {item.colour || item.color}</p>}
                      <p>Quantity: {item.quantity}{item.sellingUnit==="metre"?" m":""}</p>
                    </div>
                    <strong>{currencySymbol}{formatMinorUnits(getLineMinorUnits(item.price, item.quantity))}</strong>
                  </article>
                ))}
                {!!addresses.length&&<label className="cf-share">Delivery address for the request and WhatsApp (optional)<select value={address} onChange={e=>select(e.target.value)}><option value="">Do not share an address</option>{addresses.map((a,i)=><option value={displayAddress(a)} key={i}>{a.label} · {a.street}</option>)}</select>{address&&<span>{address}</span>}</label>}
                <label htmlFor="order-note" className="kc-note-label">Message to the boutique <span>(optional)</span></label>
                <textarea id="order-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} rows={4} placeholder="Share any questions or special requests" className="kc-order-note" />
              </div>
              <aside className="kc-order-card">
                <h2>Order summary</h2>
                <div><span>Items ({count})</span><strong>{currencySymbol}{formatMinorUnits(total)}</strong></div>
                <div className="kc-order-total"><span>Estimated total</span><strong>{currencySymbol}{formatMinorUnits(total)}</strong></div>
                <p>Delivery, availability and final pricing will be confirmed by our team. This is an enquiry, not a payment or confirmed order.</p>
                {hasDemo(cart) && <p role="status">Remove demo pieces before ordering.</p>}
                {issue?<p role="alert">{issue} <button className="cf-link" onClick={refresh}>Retry</button></p>:!hasDemo(cart)&&!ready&&<p role="status">Checking prices and stock…</p>}
                {soldOut&&<RequestPiece product={soldOut.product} colour={soldOut.item.colour||soldOut.item.color} size={soldOut.item.size} quantity={soldOut.item.quantity} stitching={soldOut.item.stitching}/>}
                <p>Continuing saves a request in My enquiries before WhatsApp opens.</p>
                <WhatsAppOrderButton message={message} label="Continue on WhatsApp" onBeforeOpen={review} disabled={hasDemo(cart)||!ready} className="at-btn" />
              </aside>
            </div>
          )}</>}
        </section>
      </main>
      <Footer />
    </>
  );
}
