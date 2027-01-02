import { applyHead } from "../search.mjs";
import {validQuantity,Stitch,Length} from "../storefront/Cloth";
import { useMember } from "../access/Member";
import Reviews, { Score, useRatings } from "../reviews/Reviews";
import { useStockRefresh } from "../storefront/useStockRefresh";
import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Heart, Minus, Plus, ShoppingBag } from "lucide-react";
import Header from "../components/Header";
import LoginGuard from "../components/LoginGuard";
import PopupModal from "../components/PopupModal";
import WhatsAppOrderButton from "../components/WhatsAppOrderButton";
import { Photo } from "../atelier/Common";
import { useCurrency } from "../context/CurrencyContext";
import { publicApi } from "../services/api";
import { primaryImage } from "../storefront/catalogue";
import { asList, getProductOptions } from "../storefront/productOptions";
import { buildSingleProductMessage, buildOutOfStockRequestMessage, getPublicSiteUrl, getCustomerName } from "../utils/whatsapp";
import { useCart } from "./CartContext";
import { useWishlist } from "./WishlistContext";
import "../storefront/product.css";

export default function ProductPage({ signature = false }) {
  const { requireLogin } = useMember();
  const ratings=useRatings();
  const { id, slug } = useParams();
  const [product, setProduct] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [mainImage, setMainImage] = useState("");
  const [size, setSize] = useState("");
  const [colour, setColour] = useState("");
  const [stitching,setStitching]=useState(false);
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null);
  const { addToCart, showLoginModal: cartLogin, setShowLoginModal: setCartLogin } = useCart();
  const { wishlist, addToWishlist, removeFromWishlist, showLoginModal: wishlistLogin, setShowLoginModal: setWishlistLogin } = useWishlist();
  const { country, currencySymbol, convertPrice } = useCurrency();

  const version = useStockRefresh(!signature);
  const route = JSON.stringify([id, slug, signature]);
  const loaded = React.useRef(null);
  useEffect(() => {
    loaded.current = null;
    setProduct(null);
    setLoadError("");
    setQuantity(1);setStitching(false);
  }, [route]);
  useEffect(() => {
    const controller = new AbortController();
    const config = { signal: controller.signal };
    async function load() {
      try {
        let response;
        if (signature) {
          response = await publicApi.get(`/signatures/slug/${encodeURIComponent(slug)}`, config);
        } else {
          try {
            response = await publicApi.get(`/products/${encodeURIComponent(id)}`, config);
          } catch (error) {
            if (error.response?.status !== 404) throw error;
            response = await publicApi.get(`/signatures/${encodeURIComponent(id)}`, config);
          }
        }
        if (!response.data || typeof response.data !== "object") throw new Error("Invalid product response");
        if (controller.signal.aborted) return;
        const data = response.data;
        const { colours } = getProductOptions(data, "", "", signature);
        applyHead(window.location.pathname, data, primaryImage(data));
        setProduct(data);
        setLoadError("");
        if (loaded.current !== route) {
          loaded.current = route;
          setMainImage(primaryImage(data));
          setSize("");
          setColour(colours[0] || "");
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error.response?.status === 404) applyHead(window.location.pathname, null, null, true);
        setProduct(null);
        loaded.current = null;
        setLoadError("Could not confirm availability. Refresh to try again.");
      }
    }
    load();
    return () => controller.abort();
  }, [id, slug, signature, route, version]);

  const options = getProductOptions(product || {}, colour, size, signature);
  useEffect(() => {
    setQuantity(q => Math.min(q, options.stock || 1));
  }, [options.stock]);

  if (!product) {
    return <>
      <Header />
      <main className="at kc-product"><div className="kc-product-state">
        <p role={loadError ? "alert" : "status"}>{loadError || "Loading piece…"}</p>
        {loadError && <Link to="/products" className="at-btn">Explore collection</Link>}
      </div></main>
    </>;
  }

  const productId = product._id || product.id || product.productId;
  const { variants, tracked, colours, sizes, sizeRequired, variant, stock } = options;
  const available = stock > 0;
  const saved = wishlist.some((item) => String(item.productId || item.id || item._id) === String(productId));
  const images = [...new Set([primaryImage(product), ...asList(product.images).map((image) => primaryImage({ images: [image] }))].filter(Boolean))];
  const productURL = `${getPublicSiteUrl()}${signature ? `/signature/${encodeURIComponent(slug)}` : `/product/${encodeURIComponent(productId || "")}`}`;
  let user = null;
  try { user = JSON.parse(localStorage.getItem("user") || "null"); } catch { user = null; }
  const validOptions = available && (!sizeRequired || Boolean(size)) && validQuantity(product,quantity) && quantity <= stock;
  const message = validOptions ? buildSingleProductMessage({
    product, productId, selectedColour: colour, selectedSize: size, quantity, stitching, country, productURL, customerName: getCustomerName(user),
  }) : "";
  const requestMessage = buildOutOfStockRequestMessage({
    product:variant?.sku?{...product,sku:variant.sku}:product, productId, selectedColour: colour, selectedSize: size, quantity, stitching, country, productURL, customerName: getCustomerName(user),
  });

  function validate() {
    if (!available) { setPopup({ title: "Made on demand", message: "Request this design on WhatsApp." }); return false; }
    if (sizeRequired && !size) { setPopup({ title: "Select a size", message: "Please choose a size before continuing." }); return false; }
    if (!validQuantity(product,quantity) || quantity > stock) { setPopup({ title: "Check quantity", message: "Please select an available quantity." }); return false; }
    return true;
  }
  async function confirmEnquiry() {
    if (!validate()) return false;
    if (!tracked) return true;
    try {
      const { data } = await publicApi.get("/products/" + encodeURIComponent(productId));
      const latest = getProductOptions(data, colour, size);
      if (!latest.tracked || latest.stock < quantity || Number(data.price) !== Number(product.price)) {
        setProduct(data);
        setPopup({ title: "Check availability", message: "Stock or price changed. Review your selection and try again." });
        return false;
      }
      return true;
    } catch {
      setPopup({ title: "Unable to confirm stock", message: "Refresh and try again." });
      return false;
    }
  }
  async function add() {
    if (!validate()) return;
    setBusy(true);
    try {
      await addToCart({
        productId, title: product.title, price: product.price, img: primaryImage(product),
        quantity, stitching, size, colour, sku: variant?.sku || product.sku || product.skuCode || product.productCode || product.code || "",
        slug: signature ? product.slug || slug : "", requiresSize: sizeRequired,
      });
    } finally { setBusy(false); }
  }
  async function toggleWishlist() {
    setBusy(true);
    try {
      const success = saved
        ? await removeFromWishlist(productId)
        : await addToWishlist({ productId, title: product.title, price: product.price, img: primaryImage(product), slug: signature ? product.slug || slug : "" });
      if(saved)setPopup(success
        ? { title: saved ? "Removed from wishlist" : "Saved to wishlist", message: saved ? "This piece has been removed from your wishlist." : `${product.title} has been saved to your wishlist.`, redirectTo: saved ? "" : "/wishlist", actionLabel: "View wishlist" }
        : { title: "Unable to update wishlist", message: "Please try again." });
    } finally { setBusy(false); }
  }
  const fabric = typeof product.fabric === "string" ? product.fabric : Object.entries(product.fabric || {}).filter(([, value]) => typeof value === "string" && value.trim()).map(([key, value]) => `${key}: ${value}`).join(" · ");
  const details = [
    ["Product code", product.productCode || product.sku || product.code],
    ["Fabric", fabric],
    ["Occasion", asList(product.occasion).join(", ")],
    ["Includes", asList(product.includedPieces).filter((value) => typeof value === "string").join(", ")],
    ["Care", asList(product.careInstructions).filter((value) => typeof value === "string").join(" · ")],
  ].filter(([, value]) => value);

  return <>
    <Header />
    <main className="at kc-product">
      <nav className="kc-product-breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><Link to="/products">Collections</Link><span>/</span><span>{product.title}</span></nav>
      <div className="kc-product-layout">
        <section className="kc-product-gallery" aria-label="Product images">
          <div className="kc-product-main-image"><Photo src={mainImage} alt={product.title} imageKind="detail" loading="eager" fetchpriority="high" /></div>
          {images.length > 1 && <div className="kc-product-thumbnails">
            {images.map((image, index) => <button type="button" key={image} aria-label={`View image ${index + 1} of ${product.title}`} aria-pressed={mainImage === image} onClick={() => setMainImage(image)}><Photo src={image} alt="" imageKind="thumb" /></button>)}
          </div>}
        </section>
        <section className="kc-product-info">
          <p className="at-tag">{product.isDemo ? "Demo piece" : signature ? "Signature collection" : product.category || "Khan's Couture"}</p>
          <h1>{product.title}</h1>
          {!product.isDemo && <a href="#reviews" className="at-under">{ratings?.has(String(productId))?<Score stats={ratings.get(String(productId))}/>:"Customer reviews"}</a>}
          <p className="kc-product-price">{product.priceFrom && "Starting from "}{currencySymbol}{convertPrice(product.price)}{product.sellingUnit==="metre" && " / m"}</p>
          <p aria-live="polite" className={`kc-product-stock ${available ? "" : "unavailable"}`}>{available ? (sizeRequired && !size ? "Choose a size" : stock + (product.sellingUnit==="metre"?" m available":" available")) : "Made on demand"}</p>
          {!available && !product.isDemo && <p className="kc-demand-note">Request this design on WhatsApp to confirm fabric, price and delivery time.</p>}
          {import.meta.env.DEV && product.inventoryMode === "setup" && <p role="alert">Setup mode uses MongoDB stock. Restart the API in postgres mode to use showroom balances.</p>}
          {product.isDemo && <p className="kc-product-hint">Sample piece only. Ordering is unavailable.</p>}
          {product.description && <p className="kc-product-description">{product.description}</p>}

          {colours.length > 0 && <div className="kc-product-option">
            <p>Colour {colour && <span>— {colour}</span>}</p>
            <div className="kc-product-choices" onClickCapture={requireLogin}>{colours.map((option) => <button type="button" key={option} aria-pressed={colour === option} onClick={() => { setColour(option); if (tracked) setSize(""); setQuantity(1); }}>{option}</button>)}</div>
          </div>}
          {sizes.length > 0 && <div className="kc-product-option">
            <div className="kc-product-option-heading"><p>Size {!sizeRequired && <span>(optional)</span>}</p><Link to="/custom-order?guide=1">Size guide</Link></div>
            <div className="kc-product-choices" onClickCapture={requireLogin}>{sizes.map((option) => <button type="button" key={option} aria-pressed={size === option} title={tracked && !variants.some((item) => (item.colour || "") === colour && item.size === option && Number(item.stock) > 0) ? "Made on demand" : undefined} onClick={() => { setSize(option); setQuantity(1); }}>{option}</button>)}</div>
          </div>}
          <div className="kc-product-option">
            {product.sellingUnit==="metre" ? <Length value={quantity} change={setQuantity} stock={stock}/> : <><p>Quantity</p>
            <div className="kc-product-quantity" onClickCapture={requireLogin}><button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity((value) => Math.max(1, value - 1))}><Minus size={16} /></button><span aria-live="polite">{quantity}</span><button type="button" aria-label="Increase quantity" disabled={!available || (sizeRequired && !size) || quantity >= stock} onClick={() => setQuantity((value) => Math.min(stock, value + 1))}><Plus size={16} /></button></div>
            </>}
            <Stitch product={product} checked={stitching} change={setStitching}/>
          </div>
          <div className="kc-product-actions" onClickCapture={requireLogin}>
            {available && <button type="button" className="at-btn" disabled={busy} onClick={add}><ShoppingBag size={18} /> Add to bag</button>}
            <WhatsAppOrderButton disabled={!!product.isDemo || !validQuantity(product,quantity)} message={available ? message : requestMessage} label={available ? "Enquire on WhatsApp" : "Request on WhatsApp"} stockRequest={{productId:String(productId),size,colour,quantity,stitching,price:Number(product.price),unavailable:!available}}
              onBeforeOpen={available ? confirmEnquiry : undefined} className="at-btn line" />
            <button type="button" className="kc-product-save" aria-pressed={saved} disabled={busy} onClick={toggleWishlist}><Heart size={18} fill={saved ? "currentColor" : "none"} /> {saved ? "Remove from wishlist" : "Save to wishlist"}</button>
          </div>
          {details.length > 0 && <details className="kc-product-details" open><summary>Product details</summary><dl>{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></details>}
        </section>
      </div>
    </main>
    {!product.isDemo && productId && <Reviews key={productId} productId={String(productId)} stats={ratings?.get(String(productId))}/>}
    <PopupModal isOpen={!!popup} title={popup?.title} message={popup?.message} redirectTo={popup?.redirectTo} actionLabel={popup?.actionLabel} tone={popup?.title==="Removed from wishlist" ? "success" : "warning"} closeModal={() => setPopup(null)} />
    <LoginGuard isOpen={cartLogin || wishlistLogin} onClose={() => { setCartLogin(false); setWishlistLogin(false); }} />
  </>;
}
