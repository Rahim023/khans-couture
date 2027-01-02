import { useMember } from "../access/Member";
import "../storefront/storefront.css";
import {FaInstagram,FaWhatsapp,FaFacebookF} from "react-icons/fa";
import {useShop} from "../business/shop";
import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { MapPin, ArrowUpRight, Clock3, Phone, Mail } from "lucide-react";
import { api } from "../services/api";
import { collections } from "../storefront/brand";
import { validateWhatsAppNumber } from "../utils/whatsapp";

function Newsletter() {
  const { token, state } = useMember();
  const location=useLocation();
  const signInState=["/login","/signup"].includes(location.pathname)?location.state:state;
  const shop=useShop();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function change(join) {
    setBusy(true);
    try {
      const {data}=await api.post(join?"/newsletter/subscribe":"/newsletter/unsubscribe",{consent:join});
      setStatus(data.message);
    } catch(error) { setStatus(error.response?.data?.message || "Please try again later."); }
    finally {setBusy(false)}
  }
  return <form className="kc-subscribe" onSubmit={e=>e.preventDefault()}>
    <Link to="/">{shop.name.toUpperCase()}</Link>
    <p>New collections, invitations and offers by email. Unsubscribe anytime.</p>
    {!token ? <Link to="/login" className="kc-subscribe-link" state={signInState}>Sign in to subscribe or unsubscribe</Link> :
    <p>{[true,false].map(join=><button key={String(join)} type="button" disabled={busy} style={{width:"auto",background:"transparent",color:"inherit",padding:"8px 15px 8px 0",textDecoration:"underline"}} onClick={()=>change(join)}>{join?"Subscribe":"Unsubscribe"}</button>)}</p>}
    <p role="status">{status}</p>
  </form>;
}
export function LeaveNewsletter(){
  const [status,say]=useState(""),[busy,wait]=useState(false);
  async function leave(){
    wait(true);
    try{const {data}=await api.post("/newsletter/leave",{token:window.location.hash.slice(1)});say(data.message)}
    catch(e){say(e.response?.data?.message || "Please try again later.")}
    finally{wait(false)}
  }
  return <main style={{textAlign:"center",padding:"12vh 24px",color:"#501a29"}}>
    <h1 style={{font:"36px Georgia"}}>Khan’s Couture</h1><p style={{margin:"25px auto"}}>Stop receiving collection updates, offers and invitations.</p>
    <button disabled={busy} className="at-btn" onClick={leave}>Unsubscribe</button><p role="status">{status}</p><Link to="/">Return home</Link>
  </main>
}
export default function Footer() {
  const { token } = useMember();
  const shop=useShop();
  return (
    <footer className="kc-bottom">
      <div>
        <div className="kc-house-news"><Newsletter /><SocialLinks /></div>
        <div>
          <h2>Shop</h2>
          {collections.map(([title, url]) => (
            <Link key={url} to={url}>
              {title}
            </Link>
          ))}
          <Link to="/custom-order">Custom Order</Link>
        </div>
        <div>
          <h2>Customer care</h2>
          <Link to="/account">My account</Link>
          <Link to="/custom-order?guide=1">Size guide</Link>
          <Link to="/shipping">Shipping</Link>
          <Link to="/returns">Returns &amp; exchanges</Link>
          <Link to="/orders">My orders</Link>
          <Link to="/faq">FAQs</Link>
        </div>
        <div>
          <h2>Our house</h2>
          <Link to="/our-story">Our story</Link>
          <a href="/#craftsmanship">Craftsmanship</a>
          <Link to="/contact">Visit the showroom</Link>
        </div>
        <div className="kc-contact-block">
          <h2>Contact</h2>
          <address>
            <div>
              <MapPin aria-hidden size={16}/>
              <span>
                <Link to="/contact">{shop.address}</Link>
                {shop.mapsUrl && <a className="kc-location" href={shop.mapsUrl} target="_blank" rel="noopener noreferrer">Visit our store <ArrowUpRight aria-hidden size={15}/></a>}
              </span>
            </div>
            {shop.hours && <div><Clock3 aria-hidden size={16}/><span>{shop.hours}</span></div>}
            {token && shop.phone && <a href={"tel:"+shop.phone.replace(/[^+0-9]/g,"")}><Phone aria-hidden size={16}/><span>{shop.phone}</span></a>}
            {token && shop.email && <a href={"mailto:"+shop.email}><Mail aria-hidden size={16}/><span>{shop.email}</span></a>}
          </address>
        </div>
      </div>
      <div>
        <span>© {new Date().getFullYear()} {shop.name}</span>
        <span>Developed by Abdul Rahim</span>
        <span>
          <Link to="/terms">Terms</Link>
        </span>
      </div>
    </footer>
  );
}

export function SocialLinks() {
  const { token } = useMember();
  const shop = useShop();
  const links = [
    ["Instagram", shop.instagram, FaInstagram],
    ["WhatsApp", token && validateWhatsAppNumber(shop.whatsapp) && "https://wa.me/" + shop.whatsapp.replace(/\D/g, ""), FaWhatsapp],
    ["Facebook", shop.facebook, FaFacebookF],
  ].filter(([, url]) => url);
  if (!links.length) return null;
  return (
    <span className="kc-networks" role="group" aria-label="Social media">
      {links.map(([title, url, Icon]) => (
        <a key={title} href={url} target="_blank" rel="noopener noreferrer">
          <Icon size={17} aria-hidden="true" />{title}
        </a>
      ))}
    </span>
  );
}
