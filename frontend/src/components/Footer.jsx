import { useMember } from "../access/Member";
import {FaInstagram,FaWhatsapp,FaFacebookF} from "react-icons/fa";
import {useShop} from "../business/shop";
import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, MapPin, ArrowUpRight } from "lucide-react";
import { api } from "../services/api";
import { collections } from "../storefront/brand";
import { validateWhatsAppNumber } from "../utils/whatsapp";

function Newsletter() {
  const { token, state } = useMember();
  const shop=useShop();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    try {
      const { data } = await api.post("/newsletter/subscribe", {
        email: form.elements.email.value.trim(),
      });
      setStatus(data.message || "Thank you for subscribing.");
      form.reset();
    } catch (error) {
      setStatus(error.response?.data?.message || "Please try again later.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <Link to="/">{shop.name.toUpperCase()}</Link>
      <p>New collections and notes from our atelier.</p>
      {!token ? <Link to="/login" state={state}>Sign in to subscribe</Link> : <div>
        <input
          placeholder="Email address"
          aria-label="Email address"
          type="email"
          name="email"
          required
        />
        <button disabled={busy} aria-label="Subscribe to newsletter">
          <ArrowRight />
        </button>
      </div>}
      <p role="status">{status}</p>
    </form>
  );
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
        <div>
          <h2>Contact</h2>
          <Link to="/contact">{shop.address}</Link>
          {shop.mapsUrl && <a className="kc-location" href={shop.mapsUrl} target="_blank" rel="noopener noreferrer"><MapPin size={16}/>Visit our store<ArrowUpRight size={15}/></a>}
          {shop.hours&&<p>{shop.hours}</p>}
          {token && shop.phone&&<a href={"tel:"+shop.phone.replace(/[^+0-9]/g,"")}>{shop.phone}</a>}
          {token && shop.email&&<a href={"mailto:"+shop.email}>{shop.email}</a>}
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
