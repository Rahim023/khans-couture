import {hasDemo} from "../storefront/demo";
import React from "react";
import Header from "../components/Header";
import { useCart } from "./CartContext";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Trash2, ShoppingCart, ArrowRight, MessageCircle, Copy } from "lucide-react";

// ⭐ Currency context import
import { useCurrency } from "../context/CurrencyContext";
import Footer from "../components/Footer";
import PopupModal from "../components/PopupModal";
import { buildCartOrderMessage, copyOrderMessage, openWhatsApp, validateWhatsAppNumber, getWhatsAppNumber, getPublicSiteUrl, getCustomerName } from "../utils/whatsapp";
import { API_BASE_URL } from "../services/api";

export default function Cart() {
  const { cart, removeFromCart, clearCart } = useCart();
  const navigate = useNavigate();
  const [cartError, setCartError] = React.useState("");
  const [showCartError, setShowCartError] = React.useState(false);
  const [cartWhatsAppMessage, setCartWhatsAppMessage] = React.useState("");
  const [copiedCartMessage, setCopiedCartMessage] = React.useState(false);

  const { convertPrice, country, getConvertedMinorUnits, getLineMinorUnits, formatMinorUnits } = useCurrency();

  // ⭐ Currency symbols
  const currencySymbol =
    country === "Canada" ? "CA$" :
    country === "USA" ? "US$" :
    "₹";

  // ⭐ Total in converted amount (INR → CAD/USD/INR)
  const totalMinorUnits = cart.reduce(
    (sum, item) => sum + getLineMinorUnits(item.price, item.quantity),
    0
  );
  const totalConverted = formatMinorUnits(totalMinorUnits);
  const totalItemQuantity = cart.reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0
  );

  const handleContinueOnWhatsApp = async () => {
    if(hasDemo(cart)){setCartError("Remove demo items before continuing on WhatsApp.");setShowCartError(true);return}
    const invalidItem = cart.find((item) =>
      !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1
    );
    if (invalidItem) {
      setCartError("Every cart item must have a valid quantity.");
      setShowCartError(true);
      return;
    }
    if (cart.some((item) => !item.title || !Number.isFinite(Number(item.price)))) {
      setCartError("One or more cart items are missing product information. Please remove and re-add the affected item.");
      setShowCartError(true);
      return;
    }
    setCartError("");

    const apiBase = API_BASE_URL.replace(/\/api$/, "");
    const refreshedItems = await Promise.all(cart.map(async (item) => {
      const productId = item.productId || item.id || item._id;
      if (!productId) return item;
      try {
        let response = await fetch(`${apiBase}/api/products/${encodeURIComponent(productId)}`);
        if (!response.ok) response = await fetch(`${apiBase}/api/signatures/${encodeURIComponent(productId)}`);
        if (!response.ok && item.slug) {
          response = await fetch(`${apiBase}/api/signatures/slug/${encodeURIComponent(item.slug)}`);
        }
        if (!response.ok) return item;
        const authoritative = await response.json();
        return {
          ...item,
          title: authoritative.title || item.title,
          price: authoritative.price ?? item.price,
          stock: authoritative.stock,
          slug: authoritative.slug || item.slug,
          sku: authoritative.sku || authoritative.skuCode || authoritative.productCode || authoritative.code || item.sku || "",
          sizeOptions: Array.isArray(authoritative.sizes) ? authoritative.sizes : [],
          requiresSize:
            item.requiresSize ||
            (Array.isArray(authoritative.sizes) && authoritative.sizes.length > 0),
        };
      } catch {
        return item;
      }
    }));

    const unavailableItem = refreshedItems.find((item) => Number.isFinite(Number(item.stock)) && Number(item.stock) <= 0);
    if (unavailableItem) {
      setCartError(`${unavailableItem.title} is currently unavailable. Remove it or leave it in the cart and request it through its product page.`);
      setShowCartError(true);
      return;
    }

    const missingSizeItem = refreshedItems.find((item) =>
      item.requiresSize &&
      !String(item.size || "").trim()
    );
    if (missingSizeItem) {
      setCartError(`Please select a size for ${missingSizeItem.title} before continuing on WhatsApp.`);
      setShowCartError(true);
      return;
    }

    let storedUser = null;
    try {
      storedUser = JSON.parse(localStorage.getItem("user") || "null");
    } catch {
      storedUser = null;
    }
    const message = buildCartOrderMessage({
      items: refreshedItems,
      country,
      origin: getPublicSiteUrl(),
      customerName: getCustomerName(storedUser),
    });
    setCartWhatsAppMessage(message);
    if (!validateWhatsAppNumber(getWhatsAppNumber())) {
      setCartError("The business WhatsApp number is missing or invalid. Please add VITE_WHATSAPP_NUMBER and try again.");
      setShowCartError(true);
      return;
    }
    openWhatsApp(message);
  };

  const handleCopyCartMessage = async () => {
    try {
      await copyOrderMessage(cartWhatsAppMessage);
      setCopiedCartMessage(true);
    } catch {
      setCopiedCartMessage(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-mist font-sansTrend">
      <PopupModal
        isOpen={showCartError}
        title="Complete your cart"
        message={cartError}
        closeModal={() => setShowCartError(false)}
        redirectTo=""
      />
      {/* 🔹 Global Header */}
      <Header />

      {/* Hero Section */}
      <div className="bg-gradient-to-r from-brand-navy via-brand-purple to-brand-charcoal py-16 text-center border-b-4 border-brand-gold">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-center gap-3 mb-4"
        >
          <ShoppingCart size={40} className="text-brand-gold" />
          <h1 className="text-4xl md:text-5xl font-serifFancy font-bold text-brand-ivory">
            Your Shopping Cart
          </h1>
        </motion.div>
        <p className="text-brand-gold/80 text-lg mt-2">Review and checkout your items</p>
      </div>

      <section className="py-16 px-6 md:px-20 flex-1 bg-brand-mist">
        {/* ✅ Empty Cart Condition */}
        {cart.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center py-20"
          >
            <ShoppingCart size={80} className="mx-auto text-brand-gold/40 mb-6" />
            <p className="text-2xl font-semibold text-brand-navy mb-6">
              Your cart is empty
            </p>
            <p className="text-brand-charcoal/70 mb-8">Start shopping and add your favorite items</p>
            <Link
              to="/"
              className="inline-block px-8 py-3 bg-gradient-to-r from-brand-navy to-brand-purple text-brand-gold rounded-full font-semibold hover:shadow-lg hover:shadow-brand-gold/30 transition-all"
            >
              Continue Shopping
            </Link>
          </motion.div>
        ) : (
          <div className="max-w-5xl mx-auto">
            {/* ⭐ Cart Items */}
            <div className="space-y-4 mb-8">
              {cart.map((item, idx) => (
                <motion.div
                  key={`${item.id}-${item.size || "no-size"}-${item.colour || item.color || "no-colour"}-${idx}`}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className="flex items-center justify-between bg-white rounded-2xl p-6 shadow-md hover:shadow-lg transition-all border border-brand-gold/20 hover:border-brand-gold"
                >
                  <div className="flex items-center gap-6 flex-1">
                    <div className="relative group">
                      <img
                        src={item.img}
                        alt={item.title}
                        className="w-24 h-24 object-cover rounded-xl shadow-md group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-semibold text-lg text-brand-navy font-serifFancy">{hasDemo([item]) && "Demo · "}{item.title}</h3>
                      {item.size && (
                        <p className="text-sm text-brand-charcoal/70">Size: <span className="font-semibold text-brand-gold">{item.size}</span></p>
                      )}
                      <p className="text-brand-gold font-bold text-lg mt-2">
                        {currencySymbol} {convertPrice(item.price)} × {item.quantity} = {currencySymbol} {formatMinorUnits(getLineMinorUnits(item.price, item.quantity))}
                      </p>
                    </div>
                  </div>

                  {/* Remove Button */}
                  <button
                    onClick={() => removeFromCart(item.id, item.size, item.colour || item.color)}
                    className="p-3 bg-red-100 text-red-600 rounded-full hover:bg-red-600 hover:text-white transition-all duration-300 ml-4"
                    title="Remove from cart"
                  >
                    <Trash2 size={20} />
                  </button>
                </motion.div>
              ))}
            </div>

            {/* ⭐ Cart Summary */}
            {cartError && (
              <div className="mb-4 rounded-xl border border-red-300 bg-red-50 px-5 py-3 text-red-700 font-semibold">
                {cartError}
              </div>
            )}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-gradient-to-r from-brand-navy to-brand-purple rounded-2xl p-8 text-brand-ivory shadow-xl mb-8"
            >
              <div className="flex justify-between items-center mb-6">
                <span className="text-lg">Subtotal:</span>
                <span className="text-2xl font-bold text-brand-gold">{currencySymbol} {totalConverted}</span>
              </div>
              <div className="border-t border-brand-gold/30 pt-4 mb-6">
                <div className="flex justify-between items-center">
                  <span className="text-lg">Total Items:</span>
                  <span className="text-xl font-semibold">{totalItemQuantity} item{totalItemQuantity > 1 ? 's' : ''}</span>
                </div>
              </div>
              <div className="flex justify-between items-center">
                <h2 className="text-2xl font-bold font-serifFancy">
                  Total: {currencySymbol} {totalConverted}
                </h2>

                <div className="flex gap-4">
                  <button
                    onClick={clearCart}
                    className="px-6 py-3 bg-brand-charcoal/20 text-brand-ivory rounded-full hover:bg-red-600 transition-all font-semibold"
                  >
                    Clear Cart
                  </button>

                  <button
                    onClick={handleContinueOnWhatsApp}
                    className="px-8 py-3 bg-brand-gold text-brand-navy font-bold rounded-full hover:shadow-lg hover:shadow-brand-gold/50 transition-all flex items-center gap-2 group"
                  >
                    <MessageCircle size={20} />
                    Continue on WhatsApp
                    <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                  </button>
                  {cartWhatsAppMessage.length > 1500 && (
                    <button
                      type="button"
                      onClick={handleCopyCartMessage}
                      className="flex items-center gap-2 rounded-full border-2 border-brand-gold px-6 py-3 font-bold text-brand-ivory"
                    >
                      <Copy size={20} />
                      {copiedCartMessage ? "Message copied" : "Copy order message"}
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </section>

      <Footer />
    </div>
  );
}
