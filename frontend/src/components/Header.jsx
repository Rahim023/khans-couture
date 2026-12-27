import {useShop} from "../business/shop";
import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Search,
  UserRound,
  ShoppingBag,
  Heart,
  Menu,
  X,
  ChevronDown,
  ArrowLeft,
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
    <img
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
export default function Header() {
  const shop=useShop();
  const { cart } = useCart(),
    { wishlist } = useWishlist();
  const total = cart.reduce((n, item) => n + Number(item.quantity || 1), 0);
  const [panel, setPanel] = useState("");
  const { pathname } = useLocation();
  const ref = useRef(null);
  const signed = !!localStorage.getItem("token");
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
              <Link to="/" aria-label="Back to home">
                <ArrowLeft size={19} />
              </Link>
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
              <button
                aria-label="Account"
                aria-expanded={panel === "account"}
                onClick={() => toggle("account")}
              >
                <UserRound />
              </button>
            </div>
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
                  <Link to={signed ? "/account" : "/login"}>
                    {signed ? "My account" : "Sign in"}
                  </Link>
                  <Link to="/orders">My orders</Link>
                  {isAdmin && <Link to="/admin">Admin dashboard</Link>}
                  <button onClick={() => setPanel("chat")}>Chat with us</button>
                  {signed && (
                    <button
                      onClick={() => {
                        localStorage.removeItem("token");
                        window.dispatchEvent(new Event("kc-session"));
                        localStorage.removeItem("user");
                        window.location.assign("/login");
                      }}
                    >
                      Sign out
                    </button>
                  )}
                  {mobile && <Currency id="mobile-country" />}
                </>
              )}
            </div>
          )}
          {panel === "search" && <SearchModal onClose={() => setPanel("")} />}
        </nav>
      </header>
      {panel === "chat" && <SupportChat onClose={() => setPanel("")} />}
    </>
  );
}
