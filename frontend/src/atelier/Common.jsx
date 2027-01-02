import { responsiveImage, retryOriginal } from "../media/images.mjs";
import React, { useRef, useEffect } from "react";
import { X } from "lucide-react";

import { useCurrency } from "../context/CurrencyContext";
import "./atelier.css";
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
export function Photo({ src, alt = "", imageKind = "card", ...props }) {
  const original = src || "/kc/monogram.png";
  return (
    <img
      loading="lazy"
      decoding="async"
      {...props}
      {...responsiveImage(original, imageKind)}
      alt={alt}
      onError={(e) => {
        const el = e.currentTarget;
        if (retryOriginal(el, original)) return;
        if (!el.src.endsWith("/kc/monogram.png")) {
          el.src = "/kc/monogram.png";
          el.classList.add("at-missing");
          el.alt = "Image unavailable";
        }
      }}
    />
  );
}
