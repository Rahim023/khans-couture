import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { api } from "../services/api";
import { collections, instagram } from "../storefront/brand";
import { getWhatsAppNumber, validateWhatsAppNumber } from "../utils/whatsapp";

function Newsletter() {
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
      <Link to="/">KHAN’S COUTURE</Link>
      <p>New collections and notes from our atelier.</p>
      <div>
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
      </div>
      <p role="status">{status}</p>
    </form>
  );
}
export default function Footer() {
  const phone = getWhatsAppNumber();
  return (
    <footer className="kc-bottom">
      <div>
        <Newsletter />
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
          <Link to="/shipping">Shipping</Link>
          <Link to="/returns">Returns &amp; exchanges</Link>
          <Link to="/orders">Order enquiry</Link>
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
          <Link to="/contact">
            Nawanshahr, Punjab
            <br />
            India
          </Link>
          <a href={instagram} target="_blank" rel="noreferrer">
            @khans.couture_
          </a>
          {validateWhatsAppNumber(phone) ? (
            <a href={"https://wa.me/" + phone}>WhatsApp enquiry</a>
          ) : (
            <Link to="/contact">Contact us</Link>
          )}
        </div>
      </div>
      <div>
        <span>© {new Date().getFullYear()} Khan’s Couture</span>
        <span>
          <Link to="/faq">FAQs</Link>　·　<Link to="/terms">Terms</Link>
        </span>
      </div>
    </footer>
  );
}
