import {useShop} from "../business/shop";
import React, { useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import {SocialLinks} from "../components/Footer";

import { useCurrency } from "../context/CurrencyContext";
import "./atelier.css";
export function Foot() {
  const shop=useShop();
  return (
    <footer className="at-foot">
      <div>
        <Link to="/">{shop.name.toUpperCase()}</Link>
        <p>{shop.address}</p>
        {shop.mapsUrl && <a href={shop.mapsUrl} target="_blank" rel="noopener noreferrer">Visit our store</a>}
      </div>
      <nav>
        <Link to="/custom-order?guide=1">Size guide</Link>
        <Link to="/shipping">Shipping</Link>
        <Link to="/returns">Returns &amp; exchanges</Link>
        <Link to="/our-story">Our story</Link>
        <Link to="/contact">Contact us</Link>
        <SocialLinks/>
      </nav>
      <small>
        © {shop.name} {new Date().getFullYear()} · Developed by Abdul Rahim　 ·　{" "}
        <Link to="/terms">Terms of use</Link>　 ·　 <Link to="/faq">FAQs</Link>
      </small>
    </footer>
  );
}
export function Dialog({ title, close, children, kind = "" }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current,
      prev = document.body.style.overflow;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={"at-dialog " + kind}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <button
          type="button"
          className="at-close"
          aria-label="Close"
          onClick={close}
        >
          <X />
        </button>
        {children}
      </div>
    </dialog>
  );
}
export function usePrice() {
  const { currency, convertPrice } = useCurrency();
  return (p) =>
    Number(p.price) > 0
      ? (p.priceFrom ? "Starting from " : "") +
        new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency,
          minimumFractionDigits: 0,
        }).format(Number(convertPrice(p.price))) + (p.sellingUnit==="metre" ? " / m" : "")
      : "Price on request";
}
export function Photo({ src, alt = "", ...props }) {
  return (
    <img
      {...props}
      src={src || "/kc/monogram.png"}
      alt={alt}
      onError={(e) => {
        const el = e.currentTarget;
        if (!el.src.endsWith("/kc/monogram.png")) {
          el.src = "/kc/monogram.png";
          el.classList.add("at-missing");
          el.alt = "Image unavailable";
        }
      }}
    />
  );
}
