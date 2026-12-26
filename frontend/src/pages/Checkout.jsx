import {hasDemo} from "../storefront/demo";
import React from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import PopupModal from "../components/PopupModal";
import WhatsAppOrderButton from "../components/WhatsAppOrderButton";
import { useCart } from "./CartContext";
import { useCurrency } from "../context/CurrencyContext";
import { buildCartOrderMessage, getPublicSiteUrl, getCustomerName } from "../utils/whatsapp";
import { motion } from "framer-motion";
import { ShoppingCart, Trash2, MessageCircle } from "lucide-react";

export default function Checkout() {
  const { cart, removeFromCart, clearCart } = useCart();
  const { convertPrice, country, currencySymbol, getLineMinorUnits, formatMinorUnits } = useCurrency();
  const [error, setError] = React.useState("");
  const [showError, setShowError] = React.useState(false);

  const totalMinorUnits = cart.reduce(
    (sum, item) => sum + getLineMinorUnits(item.price, item.quantity),
    0
  );
  const totalConverted = formatMinorUnits(totalMinorUnits);

  const totalItems = cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0);

  const message = React.useMemo(() => {
    let storedUser = null;
    try {
      storedUser = JSON.parse(localStorage.getItem("user") || "null");
    } catch {
      storedUser = null;
    }
    return buildCartOrderMessage({
      items: cart,
      country,
      origin: getPublicSiteUrl(),
      customerName: getCustomerName(storedUser),
    });
  }, [cart, country]);

  const handleReview = () => {
    if (cart.length === 0) {
      setError("Your cart is empty. Add an item before contacting the store.");
      setShowError(true);
      return false;
    }
    const invalidItem = cart.find(
      (item) => !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1
    );
    if (invalidItem) {
      setError("Every item must have a valid quantity.");
      setShowError(true);
      return false;
    }
    const missingSizeItem = cart.find(
      (item) =>
        (item.requiresSize || Boolean(item.slug)) &&
        !String(item.size || "").trim()
    );
    if (missingSizeItem) {
      setError(`Please select a size for ${missingSizeItem.title} before continuing.`);
      setShowError(true);
      return false;
    }
    return true;
  };

  return (
    <div className="min-h-screen bg-brand-mist font-sansTrend">
      <Header />
      <PopupModal
        isOpen={showError}
        title="Please check your order"
        message={error}
        closeModal={() => setShowError(false)}
        redirectTo=""
      />

      <div className="border-b-4 border-brand-gold bg-gradient-to-r from-brand-navy via-brand-purple to-brand-charcoal py-16 text-center">
        <div className="flex items-center justify-center gap-3">
          <MessageCircle size={40} className="text-brand-gold" />
          <h1 className="text-4xl font-serifFancy font-bold text-brand-ivory md:text-5xl">
            Review Your WhatsApp Order
          </h1>
        </div>
        <p className="mt-3 text-brand-gold/80">Review these items before contacting Khan&apos;s Couture</p>
      </div>

      <section className="px-6 py-16 md:px-20">
        {cart.length === 0 ? (
          <div className="py-20 text-center">
            <ShoppingCart size={80} className="mx-auto mb-6 text-brand-gold/40" />
            <p className="text-2xl font-semibold text-brand-navy">Your cart is empty</p>
          </div>
        ) : (
          <div className="mx-auto max-w-4xl">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-8 rounded-3xl border-2 border-brand-gold bg-white p-6 shadow-xl md:p-10"
            >
              <h2 className="mb-6 border-b-2 border-brand-gold/30 pb-4 text-3xl font-serifFancy font-bold text-brand-navy">
                Order Summary
              </h2>
              <div className="space-y-4">
                {cart.map((item, index) => (
                  <div
                    key={`${item.id}-${item.size || "no-size"}-${item.colour || item.color || "no-colour"}`}
                    className="flex items-center justify-between rounded-2xl border border-brand-gold/20 bg-gradient-to-r from-brand-ivory to-brand-mist p-5"
                  >
                    <div className="flex-1">
                      <p className="font-serifFancy text-lg font-semibold text-brand-navy">
                        {index + 1}. {item.title}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-4 text-sm text-brand-charcoal">
                        {item.size && <p>Size: <span className="font-bold text-brand-gold">{item.size}</span></p>}
                        {item.colour || item.color ? <p>Colour: <span className="font-bold text-brand-gold">{item.colour || item.color}</span></p> : null}
                        <p>Qty: <span className="font-bold text-brand-gold">{item.quantity}</span></p>
                      </div>
                    </div>
                    <div className="mx-4 text-right">
                      <p className="text-lg font-bold text-brand-gold">
                        {currencySymbol} {formatMinorUnits(getLineMinorUnits(item.price, item.quantity))}
                      </p>
                      <p className="text-xs text-brand-charcoal/70">Estimated price</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.id, item.size, item.colour || item.color)}
                      className="rounded-full bg-red-100 p-3 text-red-600 transition hover:bg-red-600 hover:text-white"
                      aria-label={`Remove ${item.title}`}
                    >
                      <Trash2 size={20} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-8 rounded-2xl bg-gradient-to-r from-brand-navy to-brand-purple p-6 text-brand-ivory">
                <div className="flex justify-between">
                  <span>Total Items:</span>
                  <span className="font-bold">{totalItems}</span>
                </div>
                <div className="mt-3 flex justify-between border-t border-brand-gold/30 pt-3">
                  <span className="text-2xl font-serifFancy font-bold">Estimated Total:</span>
                  <span className="text-3xl font-bold text-brand-gold">{currencySymbol} {totalConverted}</span>
                </div>
              </div>
            </motion.div>

            <div className="flex flex-col justify-between gap-4 md:flex-row">
              <button
                type="button"
                onClick={clearCart}
                className="rounded-full bg-red-600 px-8 py-3 font-bold text-white hover:bg-red-700"
              >
                Clear Cart
              </button>
              {hasDemo(cart)&&<p role="status">Remove demo products before ordering.</p>}
              <WhatsAppOrderButton
                message={message}
                label="Continue on WhatsApp"
                onBeforeOpen={handleReview}
                disabled={cart.length === 0 || hasDemo(cart)}
                className="flex items-center justify-center gap-2 rounded-full bg-[#25D366] px-8 py-3 font-bold text-white hover:bg-[#1DA851]"
              />
            </div>
          </div>
        )}
      </section>
      <Footer />
    </div>
  );
}
