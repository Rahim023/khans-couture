import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import Header from "../components/Header";
import PopupModal from "../components/PopupModal";
import LoginGuard from "../components/LoginGuard";
import { useCart } from "./CartContext";
import { useWishlist } from "./WishlistContext";
import { ArrowLeft, Heart, ShoppingBag } from "lucide-react";
import Footer from "../components/Footer";
import WhatsAppOrderButton from "../components/WhatsAppOrderButton";
import { buildSingleProductMessage, buildOutOfStockRequestMessage, getPublicSiteUrl, getCustomerName } from "../utils/whatsapp";

// ⭐ Currency Hook
import { useCurrency } from "../context/CurrencyContext";
import { api } from "../services/api";

export default function ProductPage() {
  const { id } = useParams(); 
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [loadError,setLoadError]=useState("");
  const [mainImage, setMainImage] = useState("");
  const [selectedSize, setSelectedSize] = useState("");
  const [selectedColour, setSelectedColour] = useState("");
  const [qty, setQty] = useState(1);

  const { addToCart, showLoginModal: cartLoginModal, setShowLoginModal: setCartLoginModal } = useCart();
  const { addToWishlist, showLoginModal: wishlistLoginModal, setShowLoginModal: setWishlistLoginModal } = useWishlist();
  const [showLoginModal, setShowLoginModal] = useState(false);

  const { convertPrice, country } = useCurrency();  // ⭐ Use currency hook

  const [showPopup, setShowPopup] = useState(false);
  const [popupMessage, setPopupMessage] = useState("");
  const [popupTitle, setPopupTitle] = useState("Perfect!");
  const [redirectTo, setRedirectTo] = useState("/");

  useEffect(() => {
    let active=true; setProduct(null);setQty(1);setLoadError("");
    async function loadProduct() {
      try {
        // First try to fetch from products endpoint
        let data = null;
        try {
          const res = await api.get(`/products/${encodeURIComponent(id)}`);
          data = res.data;
        } catch (error) {
          if(error.response?.status!==404)throw error;
          const res = await api.get(`/signatures/${encodeURIComponent(id)}`);
          data = res.data;
        }

        if (!data) {
          console.error("Product not found in either collection");
          return;
        }

        if(!active)return;
        setProduct(data);
        setMainImage(data.img);
        setSelectedSize("");
        setSelectedColour(data.colours?.[0] || data.colors?.[0] || "");
      } catch (err) {
        if(active)setLoadError("This piece is currently unavailable. Please try again later.");
      }
    }
    loadProduct();
    return ()=>{active=false};
  }, [id]);
  if(loadError)return <><Header/><p className="p-12 text-center" role="alert">{loadError}</p></>;

  if (!product)
    return (
      <div className="min-h-screen flex items-center justify-center">
        Loading...
      </div>
    );

  const openPopup = (msg, redirect) => {
    setPopupMessage(msg);
    setPopupTitle("Perfect!");
    setRedirectTo(redirect);
    setShowPopup(true);
  };
const isUnstitched = ["unstitched", "discover"].includes(String(product.section || product.category || "").toLowerCase());
const sizeOptions = Array.isArray(product.sizes) ? product.sizes : [];
const colourOptions = Array.isArray(product.colours) ? product.colours : Array.isArray(product.colors) ? product.colors : [];
const tracked=product.inventoryMode==="postgres";
const sizeRequired=(tracked||!isUnstitched)&&sizeOptions.length>0;
const variant=tracked?product.variants.find(v=>v.colour===selectedColour&&v.size===selectedSize):null;
const stock=tracked?product.variants.filter(v=>v.colour===selectedColour&&(!selectedSize||v.size===selectedSize)).reduce((sum,v)=>sum+v.stock,0):Number(product.stock);
const available=stock>0;

const handleAddToCart = async () => {
  if (!available) {
    setPopupMessage("This product is currently unavailable.");
    setPopupTitle("Out of stock");
    setRedirectTo("");
    setShowPopup(true);
    return;
  }
  if (sizeRequired && !selectedSize) {
    setPopupMessage("Please select a size before adding this item to your cart.");
    setPopupTitle("Size required");
    setRedirectTo("");
    setShowPopup(true);
    return;
  }
  if (!Number.isInteger(qty) || qty < 1 || qty > stock) {
    setPopupMessage("Please select a valid quantity.");
    setPopupTitle("Quantity required");
    setRedirectTo("");
    setShowPopup(true);
    return;
  }
  const productId = product?._id || product?.id || product?.productId;
  const result = await addToCart({
    productId,
    title: product.title,
    price: product.price,
    img: product.img,
    quantity: qty,
    size: selectedSize,
    colour: selectedColour,
    sku: variant?.sku || product.sku || product.skuCode || product.productCode || product.code || "",
    requiresSize: sizeRequired,
  });

  if (!result) {
    if (!localStorage.getItem("token")) setShowLoginModal(true);
    else {setPopupTitle("Unable to add");setPopupMessage("Check the quantity already in your bag and try again.");setRedirectTo("");setShowPopup(true)}
    return;
  }

  openPopup("Item added to cart", "/cart");
};

const handleAddToWishlist = async () => {
  const productId = product?._id || product?.id || product?.productId;
  const result = await addToWishlist({
    productId,
    title: product.title,
    price: product.price,
    img: product.img,
    quantity: qty,
    size: selectedSize,
  });

  if (!result) {
    if (!localStorage.getItem("token")) setShowLoginModal(true);
    return;
  }

  openPopup("Item added to wishlist", "/wishlist");
};

const validateOrderOptions = () => {
  if (!available) {
    setPopupMessage("This product is currently unavailable.");
    setPopupTitle("Out of stock");
    setRedirectTo("");
    setShowPopup(true);
    return false;
  }
  if (sizeRequired && !selectedSize) {
    setPopupMessage("Please select a size before continuing.");
    setPopupTitle("Size required");
    setRedirectTo("");
    setShowPopup(true);
    return false;
  }
  if (!Number.isInteger(qty) || qty < 1 || qty > stock) {
    setPopupMessage("Please select a valid quantity.");
    setPopupTitle("Quantity required");
    setRedirectTo("");
    setShowPopup(true);
    return false;
  }
  return true;
};

const productId = product?._id || product?.id || product?.productId;
const productURL = `${getPublicSiteUrl()}/product/${encodeURIComponent(productId || "")}`;
let storedUser = null;
try {
  storedUser = JSON.parse(localStorage.getItem("user") || "null");
} catch {
  storedUser = null;
}
const customerName = getCustomerName(storedUser);
const singleProductMessage = validateOrderOptionsForMessage()
  ? buildSingleProductMessage({
      product,
      productId,
      selectedColour,
      selectedSize,
      quantity: qty,
      country,
      productURL,
      customerName,
    })
  : "";

const specialRequestMessage = buildOutOfStockRequestMessage({
  product,
  productId,
  selectedColour,
  selectedSize,
  quantity: qty,
  productURL,
  customerName,
  country,
});

function validateOrderOptionsForMessage() {
  return available
    && (!sizeRequired || Boolean(selectedSize))
    && Number.isInteger(qty)
    && qty >= 1 && qty <= stock;
}

  // ⭐ Currency symbol based on selected country
  const currencySymbol =
    country === "Canada"
      ? "CA$"
      : country === "USA"
      ? "US$"
      : "₹";

  return (
    <div className="min-h-screen bg-brand-mist font-sansTrend">
      <Header />

      <div className="px-6 md:px-20 py-6">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 text-brand-navy hover:text-brand-gold transition-colors font-semibold"
        >
          <ArrowLeft size={20} /> Back to Shopping
        </button>
      </div>

      <section className="max-w-7xl mx-auto px-6 md:px-20 grid grid-cols-1 md:grid-cols-2 gap-12 py-8">
        
        {/* IMAGE SECTION */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
        >
          <motion.img
            key={mainImage}
            initial={{ opacity: 0, scale: 1.02 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45 }}
            src={mainImage}
            alt={product.title}
            className="w-full h-[600px] object-contain rounded-3xl shadow-2xl bg-white p-6 border-2 border-brand-gold/20"
          />
        </motion.div>

        {/* DETAILS SECTION */}
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="space-y-8"
        >
          {/* Title */}
          <div>
            {product.isDemo && <p className="font-semibold text-amber-800">Demo product · Sample stock only</p>}
            <h1 className="text-4xl md:text-5xl font-serifFancy font-bold text-brand-navy mb-2">{product.title}</h1>
            <div className="h-1 w-24 bg-gradient-to-r from-brand-gold to-brand-purple rounded-full"></div>
          </div>

          {/* ⭐ CONVERTED PRICE */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-gradient-to-r from-brand-gold/20 to-brand-purple/20 p-6 rounded-2xl border border-brand-gold/30"
          >
            <p className="text-sm text-brand-charcoal/70 mb-2">Price</p>
            <p className="text-4xl font-bold text-brand-gold">
              {currencySymbol} {convertPrice(product.price)}
            </p>
          </motion.div>

          {/* Description */}
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="text-lg text-brand-charcoal leading-relaxed"
          >
            {product.description}
          </motion.p>

          {/* STOCK + RATING */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="grid grid-cols-3 gap-4"
          >
            <div className="bg-white rounded-xl p-4 border border-brand-gold/20 text-center">
              <p className="text-xs text-brand-charcoal/70 mb-1">Stock</p>
              <p className="text-2xl font-bold text-brand-navy">{stock}</p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-brand-gold/20 text-center">
              <p className="text-xs text-brand-charcoal/70 mb-1">Rating</p>
              <p className="text-2xl font-bold text-brand-gold">⭐ {product.rating}</p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-brand-gold/20 text-center">
              <p className="text-xs text-brand-charcoal/70 mb-1">Reviews</p>
              <p className="text-2xl font-bold text-brand-navy">{product.reviewsCount || 0}</p>
            </div>
          </motion.div>

          {/* SIZE */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
          >
            {sizeOptions.length > 0 && (
              <>
            <label className="text-sm font-semibold text-brand-navy mb-3 block">
              {!sizeRequired ? "Preferred Size (optional)" : "Select Size"}
            </label>
            <div className="flex gap-3 flex-wrap">
              {sizeOptions.map((s) => (
                <motion.button
                  key={s}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {setSelectedSize(s);setQty(1)}}
                  className={`px-5 py-3 rounded-xl font-bold transition-all duration-300 border-2 ${
                    selectedSize === s
                      ? "bg-brand-gold text-brand-navy border-brand-gold shadow-lg shadow-brand-gold/30"
                      : "bg-white text-brand-navy border-brand-gold/30 hover:border-brand-gold"
                  }`}
                >
                  {s}
                </motion.button>
              ))}
            </div>
              </>
            )}
          </motion.div>

          {colourOptions.length > 0 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <label className="text-sm font-semibold text-brand-navy mb-3 block">Preferred Colour</label>
              <div className="flex gap-3 flex-wrap">
                {colourOptions.map((colour) => (
                  <button
                    key={colour}
                    type="button"
                    onClick={() => {setSelectedColour(colour);setQty(1)}}
                    className={`rounded-xl border-2 px-5 py-3 font-bold transition ${
                      selectedColour === colour
                        ? "border-brand-gold bg-brand-gold text-brand-navy"
                        : "border-brand-gold/30 bg-white text-brand-navy hover:border-brand-gold"
                    }`}
                  >
                    {colour}
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {/* QUANTITY */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
          >
            <label className="text-sm font-semibold text-brand-navy mb-3 block">Quantity</label>
            <div className="flex items-center gap-4">
              <button
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="px-4 py-3 rounded-full bg-brand-navy text-brand-ivory hover:bg-brand-purple transition font-bold"
              >
                −
              </button>
              <div className="px-8 py-3 bg-white rounded-full border-2 border-brand-gold text-center font-bold text-2xl text-brand-navy min-w-20">{qty}</div>
              <button
                disabled={qty>=stock} onClick={() => setQty((q) => Math.min(stock,q + 1))}
                className="px-4 py-3 rounded-full bg-brand-navy text-brand-ivory hover:bg-brand-purple transition font-bold"
              >
                +
              </button>
            </div>
          </motion.div>

          {/* BUTTONS */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className="flex flex-col gap-3 pt-4"
          >
            {available ? (
              <>
            <button
              onClick={handleAddToCart}
              className="px-6 py-4 rounded-full bg-brand-navy text-brand-gold font-bold hover:shadow-lg hover:shadow-brand-navy/30 transition flex items-center justify-center gap-2 group"
            >
              <ShoppingBag size={20} className="group-hover:scale-110 transition-transform" />
              Add to Cart
            </button>

            <WhatsAppOrderButton disabled={!!product.isDemo}
              message={singleProductMessage}
              label="Order on WhatsApp"
              onBeforeOpen={validateOrderOptions}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#25D366] px-6 py-4 font-bold text-white hover:bg-[#1DA851]"
            />

            <div className="flex gap-3">
              <button
                onClick={handleAddToWishlist}
                className="w-full px-4 py-4 rounded-full border-2 border-brand-gold text-brand-navy hover:bg-brand-gold hover:text-white transition font-bold flex items-center justify-center gap-2 group"
              >
                <Heart size={20} className="group-hover:fill-current transition-all" />
                Add to Wishlist
              </button>
            </div>
              </>
            ) : (
              <>
                <div className="rounded-2xl border-2 border-red-200 bg-red-50 px-5 py-4 text-center text-lg font-bold text-red-700">
                  Out of Stock
                </div>
                <WhatsAppOrderButton disabled={!!product.isDemo}
                  message={specialRequestMessage}
                  label="Request on Demand"
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-brand-gold px-6 py-4 font-bold text-brand-navy hover:shadow-lg"
                />
                <button
                  onClick={handleAddToWishlist}
                  className="w-full px-4 py-4 rounded-full border-2 border-brand-gold text-brand-navy hover:bg-brand-gold transition font-bold flex items-center justify-center gap-2"
                >
                  <Heart size={20} /> Add to Wishlist
                </button>
              </>
            )}
          </motion.div>

        </motion.div>
      </section>

      <PopupModal
        isOpen={showPopup}
        title={popupTitle}
        message={popupMessage}
        closeModal={() => setShowPopup(false)}
        redirectTo={redirectTo}
      />

      <LoginGuard
        isOpen={showLoginModal || cartLoginModal || wishlistLoginModal}
        onClose={() => {
          setShowLoginModal(false);
          if (setCartLoginModal) setCartLoginModal(false);
          if (setWishlistLoginModal) setWishlistLoginModal(false);
        }}
      />

            <Footer />
    </div>
  );
}
