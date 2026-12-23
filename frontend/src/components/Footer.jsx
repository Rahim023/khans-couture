import React from "react";
import { Link } from "react-router-dom";
import { Instagram, MapPin, MessageCircle } from "lucide-react";

export default function Footer() {
  return (
    <footer className="bg-[#23110b] px-5 py-14 text-[#efe6d0] sm:px-8">
      <div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Link to="/" className="font-serif text-3xl text-[#d7bea3]">Khan's Couture</Link>
          <p className="mt-4 max-w-sm text-sm leading-7 text-[#efe6d0]/70">Fashion as unique as you are.</p>
          <div className="mt-5 flex gap-3">
            <a href={import.meta.env.VITE_INSTAGRAM_URL || "https://instagram.com"} target="_blank" rel="noreferrer" aria-label="Instagram" className="grid h-10 w-10 place-items-center rounded-full border border-[#efe6d0]/20">
              <Instagram size={17} />
            </a>
          </div>
        </div>
        <div>
          <h2 className="mb-4 text-xs font-bold uppercase tracking-[0.2em] text-[#d7bea3]">Collections</h2>
          <ul className="space-y-3 text-sm">
            <li><Link to="/bridals">Bridals</Link></li>
            <li><Link to="/ready-to-wear">Ready to Wear</Link></li>
            <li><Link to="/unstitched">Unstitched</Link></li>
            <li><Link to="/luxury-pret">Luxury Pret</Link></li>
            <li><Link to="/custom-order">Custom Couture</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="mb-4 text-xs font-bold uppercase tracking-[0.2em] text-[#d7bea3]">Client care</h2>
          <ul className="space-y-3 text-sm">
            <li><Link to="/account">My account</Link></li>
            <li><Link to="/wishlist">Wishlist</Link></li>
            <li><Link to="/cart">Shopping bag</Link></li>
            <li><Link to="/shipping">Shipping</Link></li>
            <li><Link to="/returns">Returns</Link></li>
            <li><Link to="/faq">FAQ</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="mb-4 text-xs font-bold uppercase tracking-[0.2em] text-[#d7bea3]">Visit</h2>
          <p className="flex gap-2 text-sm leading-6"><MapPin size={17} className="mt-1 shrink-0" /> Nawanshahr, Punjab, India</p>
          <p className="mt-4 flex gap-2 text-sm"><MessageCircle size={17} /> WhatsApp enquiry</p>
          <Link to="/contact" className="mt-5 inline-block border-b border-[#d7bea3] pb-1 text-sm">Contact the showroom</Link>
        </div>
      </div>
      <div className="mx-auto mt-12 flex max-w-7xl flex-col gap-3 border-t border-[#efe6d0]/15 pt-6 text-xs text-[#efe6d0]/60 sm:flex-row sm:justify-between">
        <span>© {new Date().getFullYear()} Khan's Couture</span>
        <div className="flex gap-5"><Link to="/terms">Terms</Link><Link to="/faq">Privacy & FAQ</Link></div>
      </div>
    </footer>
  );
}
