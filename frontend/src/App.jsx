import { applyHead } from "./search.mjs";
import Footer, {LeaveNewsletter} from "./components/Footer";
import Member from "./access/Member";
import { MediaProvider } from "./media/Media";
import {watchShop} from "./business/shop";
import React, { useEffect } from "react";
import { BrowserRouter as Router, Routes, Route, useLocation, Navigate, Outlet } from "react-router-dom";

// 🔹 Context Providers
import ShoppingNotice from "./components/ShoppingNotice";
import { CartProvider } from "./pages/CartContext";
import { WishlistProvider } from "./pages/WishlistContext";
import { CurrencyProvider } from "./context/CurrencyContext";

// 🔹 Styles
import "slick-carousel/slick/slick.css";
import "slick-carousel/slick/slick-theme.css";

// 🔹 Pages
const SharedInvoice = React.lazy(() => import("./pos/SharedInvoice"));
const ProductPage = React.lazy(() => import("./pages/ProductPage"));
const SignatureProductPage = React.lazy(() => import("./pages/SignatureProductPage"));
import Recovery from "./components/Recovery";
import Home from "./pages/Home";
const Cart = React.lazy(() => import("./pages/Cart"));
const Checkout = React.lazy(() => import("./pages/Checkout"));
const OrderStatus = React.lazy(() => import("./pages/OrderStatus"));
const Wishlist = React.lazy(() => import("./pages/Wishlist"));
const Login = React.lazy(() => import("./pages/Login"));
const Signup = React.lazy(() => import("./pages/Signup"));

// ⭐ NEW IMPORTS ⭐
const ReturnPolicy = React.lazy(() => import("./pages/ReturnPolicy"));
const Shipping = React.lazy(() => import("./pages/Shipping"));
const FAQ = React.lazy(() => import("./pages/FAQ"));
const Contact = React.lazy(() => import("./pages/Contact"));
const Terms = React.lazy(() => import("./pages/Terms"));
const OurStory = React.lazy(() => import("./pages/OurStory"));
const AdminCustomOrders = React.lazy(() => import("./pages/AdminCustomOrders"));
const AdminOrders = React.lazy(() => import("./pages/AdminOrders"));
const AdminDashboard = React.lazy(() => import("./pages/AdminDashboard"));
const CollectionPage = React.lazy(() => import("./pages/CollectionPage"));
const Shop = React.lazy(() => import("./atelier/Shop"));
const ReviewPage = React.lazy(() => import("./reviews/ReviewPage"));
const Journal = React.lazy(() => import("./atelier/Journal"));
const Order = React.lazy(() => import("./atelier/Order"));
const Account = React.lazy(() => import("./pages/Account"));

function StorefrontLayout() {
  const {pathname}=useLocation();
  return <>
    <Outlet />
    <Footer key={pathname} />
  </>;
}

function PageRecovery({ children }) {
  const location = useLocation();
  return <Recovery resetKey={location.key}>{children}</Recovery>;
}

function ScrollToTop() {
  const { pathname, search, hash, key } = useLocation();
  React.useLayoutEffect(() => applyHead(pathname), [pathname]);

  useEffect(() => {
    // The catalogue restores the grid after its async product request.
    if (["/bridals","/luxury-pret","/unstitched","/ready-to-wear","/products"].includes(pathname)) return;
    const scrollToTop = () => {
      const target = hash && document.getElementById(hash.slice(1));
      if (target) return target.scrollIntoView();
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };

    scrollToTop();
    const frameId = window.requestAnimationFrame(scrollToTop);
    const timeoutId = window.setTimeout(scrollToTop, 50);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
    };
  }, [pathname, search, hash, key]);

  return null;
}

export default function App() {
  useEffect(watchShop,[]);
  return (
    <CurrencyProvider>
    <CartProvider>
      <WishlistProvider>
        <MediaProvider><Router>
          <ScrollToTop />
          <ShoppingNotice />
          <PageRecovery><React.Suspense fallback={<p role="status" className="p-6">Loading…</p>}><Routes>
            {/* The original full footer is mounted once for every storefront page. */}
            <Route element={<StorefrontLayout />}>
              <Route path="/unsubscribe" element={<LeaveNewsletter />} />
              <Route element={<Member />}>
                <Route path="/bridal-enquiry" element={<Order key="bridal" bridal />} />
                <Route path="/custom-order" element={<Order key="custom" />} />
                <Route path="/cart" element={<Cart />} />
                <Route path="/checkout" element={<Checkout />} />
                <Route path="/orders" element={<OrderStatus />} />
                <Route path="/reviews" element={<ReviewPage />} />
                <Route path="/my-atelier" element={<Journal />} />
                <Route path="/account" element={<Account />} />
                <Route path="/order-status/:orderId" element={<OrderStatus />} />
                <Route path="/order-status" element={<OrderStatus />} />
                <Route path="/wishlist" element={<Wishlist />} />
              </Route>

              <Route path="/" element={<Home />} />
              <Route path="/ready-to-wear" element={<Shop collection="ready-to-wear" />} />
              <Route path="/bridals" element={<Shop collection="bridals" />} />
              <Route path="/luxury-pret" element={<Shop collection="luxury-pret" />} />
              <Route path="/unstitched" element={<Shop collection="unstitched" />} />
              <Route path="/products" element={<Shop />} />
              <Route path="/product/:id" element={<ProductPage />} />
              <Route path="/signature-collection" element={<CollectionPage mode="signature" />} />
              <Route path="/signature-series" element={<CollectionPage mode="signature" />} />
              <Route path="/signature/:slug" element={<SignatureProductPage />} />

              <Route path="/payment/:orderId" element={<Navigate to="/cart" replace />} />
              <Route path="/payment-success/:orderId" element={<Navigate to="/cart" replace />} />

              <Route path="/returns" element={<ReturnPolicy />} />
              <Route path="/shipping" element={<Shipping />} />
              <Route path="/faq" element={<FAQ />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/our-story" element={<OurStory />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />

              <Route
                path="*"
                element={
                  <div className="flex items-center justify-center h-screen text-center">
                    <h1 className="text-3xl font-bold text-red-600">
                      404 – Page Not Found
                    </h1>
                  </div>
                }
              />
            </Route>

            {/* Do not add storefront navigation to business tools or printable invoices. */}
            <Route element={<Member />}>
              <Route path="/admin/custom-orders" element={<AdminCustomOrders />} />
              <Route path="/admin/orders" element={<AdminOrders />} />
              <Route path="/admin" element={<AdminDashboard />} />
            </Route>
            <Route path="/invoice" element={<SharedInvoice />} />
          </Routes></React.Suspense></PageRecovery>
        </Router></MediaProvider>
      </WishlistProvider>
    </CartProvider>
    </CurrencyProvider>
  );
}
