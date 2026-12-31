import { useMember } from "../access/Member";
import { SiteImage } from "../media/Media";
import BackButton from "./BackButton";
import {useShop} from "../business/shop";
import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Search,
  UserRound, ClipboardList, Package, LayoutDashboard, MessageCircle, LogOut,
  ShoppingBag,
  Heart,
  Menu,
  X,
  ChevronDown,
} from "lucide-react";
import { useCart } from "../pages/CartContext";
import { useWishlist } from "../pages/WishlistContext";
import { useCurrency } from "../context/CurrencyContext";
import SupportChat from "./SupportChat";
import SearchModal from "./SearchModal.jsx";
import CountrySelect from "./CountrySelect";
import { Announcement } from "../storefront/Announcement";
import { collections } from "../storefront/brand";
import "../storefront/storefront.css";

export function Monogram() {
  return (
    <SiteImage slot="logo"
      src={useShop().logo || "/kc/monogram.png"}
      width="302"
      height="138"
      alt=""
      onError={(e) => {
        if (e.currentTarget.getAttribute("src") !== "/kc/monogram.png")
          e.currentTarget.src = "/kc/monogram.png";
      }}
    />
  );
}
function Currency({ id }) {
  const { country, setCountry } = useCurrency();
  return (
    <CountrySelect id={id} value={country} onChange={setCountry} countries={["India", "Canada", "USA"]} currency />
  );
}
export default function Header({ searchItems }) {
  const shop=useShop();
  const { cart } = useCart(),
    { wishlist } = useWishlist();
  const total = cart.reduce((n, item) => n + (item.sellingUnit==="metre"?1:Number(item.quantity || 1)), 0);
  const [panel, setPanel] = useState("");
  const { pathname } = useLocation();
  const ref = useRef(null);
  const { token, requireLogin } = useMember();
  const signed = !!token;
  let user = null;
  try {
    user = JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    user = null;
  }
  const isAdmin = signed && (user?.isAdmin || user?.role === "admin");
  const mobile = panel === "mobile";
  const openMenu = mobile || panel === "collections" || panel === "account" || panel === "search";
  useEffect(() => setPanel(""), [pathname]);
  useEffect(() => {
    function escape(e) {
      if (e.key === "Escape") setPanel("");
    }
    function outside(e) {
      if (!ref.current?.contains(e.target)) setPanel("");
    }
    document.addEventListener("keydown", escape);
    if (openMenu) document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", outside);
    };
  }, [openMenu]);
  function toggle(name) {
    setPanel(panel === name ? "" : name);
  }
  return (
    <>
      <header ref={ref} className="kc-top">
        <Announcement />
        <nav
          className="kc-nav"
          aria-label="Storefront"
          onClick={(e) => {
            if (e.target.closest("a")) setPanel("");
          }}
        >
          <div className="kc-mobile">
            {pathname !== "/" && <BackButton />}
            <button
              aria-label="Menu"
              aria-expanded={mobile}
              onClick={() => toggle("mobile")}
            >
              {mobile ? <X /> : <Menu />}
            </button>
            <button aria-label="Search" aria-expanded={panel === "search"} onClick={() => toggle("search")}>
              <Search />
            </button>
          </div>
          <div className="kc-desktop">
            {pathname !== "/" && (
              <>
                <BackButton />
                <Link to="/">Home</Link>
              </>
            )}
            <button
              aria-expanded={panel === "collections"}
              onClick={() => toggle("collections")}
            >
              Collections <ChevronDown size={14} />
            </button>
            <Link to="/bridals">Bridal</Link>
            <Link to="/luxury-pret">Luxury Prêt</Link>
            <Link to="/custom-order">Custom Order</Link>
          </div>
          <Link className="kc-wordmark" to="/">
            <Monogram />
            {shop.name.toUpperCase()}
          </Link>
          <div className="kc-tools">
            <div className="kc-desktop">
              <Currency id="desktop-country" />
              <button aria-label="Search" aria-expanded={panel === "search"} onClick={() => toggle("search")}>
                <Search />
              </button>
            </div>
              <button
                aria-label="Account"
                aria-expanded={panel === "account"}
                onClick={() => toggle("account")}
              >
                <UserRound />
              </button>
            <Link aria-label={"Wishlist, " + wishlist.length} to="/wishlist">
              <Heart />
              {wishlist.length > 0 && <sup>{wishlist.length}</sup>}
            </Link>
            <Link aria-label={"Shopping bag, " + total} to="/cart">
              <ShoppingBag />
              {total > 0 && <sup>{total}</sup>}
            </Link>
          </div>
          {openMenu && panel !== "search" && (
            <div className={"kc-fly " + panel}>
              {panel !== "account" && (
                <>
                  {mobile && pathname !== "/" && <Link to="/">Home</Link>}
                  <Link to="/products">All pieces</Link>
                  {collections.map(([s, path]) => (
                    <Link key={path} to={path}>
                      {s}
                    </Link>
                  ))}
                  <Link to="/custom-order">Custom Order</Link>
                </>
              )}
              {panel !== "collections" && (
                <>
                  <Link className="kc-profile-link" to={signed ? "/account" : "/login"}>
                    <UserRound size={18} aria-hidden="true"/>
                    {signed ? "My account" : "Sign in"}
                  </Link>
                  <Link className="kc-profile-link" to="/my-atelier"><ClipboardList size={18} aria-hidden="true"/>My enquiries</Link>
                  <Link className="kc-profile-link" to="/orders"><Package size={18} aria-hidden="true"/>My orders</Link>
                  {isAdmin && <Link className="kc-profile-link" to="/admin"><LayoutDashboard size={18} aria-hidden="true"/>Admin dashboard</Link>}
                  <button className="kc-profile-link" onClick={() => requireLogin() && setPanel("chat")}><MessageCircle size={18} aria-hidden="true"/>Chat with us</button>
                  {signed && (
                    <button className="kc-profile-link"
                      onClick={() => {
                        localStorage.removeItem("token");
                        window.dispatchEvent(new Event("kc-session"));
                        localStorage.removeItem("user");
                        window.location.assign("/login");
                      }}
                    >
                      <LogOut size={18} aria-hidden="true"/>Sign out
                    </button>
                  )}
                  {mobile && <Currency id="mobile-country" />}
                </>
              )}
            </div>
          )}
          {panel === "search" && <SearchModal catalogueItems={searchItems} onClose={() => setPanel("")} />}
        </nav>
      </header>
      {signed && panel === "chat" && <SupportChat onClose={() => setPanel("")} />}
    </>
  );
}
