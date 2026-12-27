import Reviews from "../reviews/Reviews";
import Footer from "../components/Footer";
import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import {Profile} from "../storefront/Profile";
import Header from "../components/Header";

import "../storefront/customer.css";
import { api } from "../services/api";
import { ArrowRight, ClipboardList, Heart, Package, ShoppingBag, ShieldCheck } from "lucide-react";

export default function Account() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState("");

  const [profileError, fail] = useState(false);
  const [attempt,retry]=useState(0);
  const signed=!!localStorage.getItem("token");
  useEffect(()=>{
    if(!signed)return;
    const c=new AbortController();
    fail(false);
    api.get("/auth/profile",{signal:c.signal}).then(({data})=>{
      const cached=JSON.parse(localStorage.getItem("user")||"{}")||{};
      setUser({...cached,...data});
    }).catch(()=>{if(!c.signal.aborted)fail(true)});
    return ()=>c.abort()
  },[signed,attempt]);
  function saved(data){
    const next={...user,...data};
    setUser(next);
    const {addresses,...cached}=next;
    localStorage.setItem("user",JSON.stringify(cached));
  }

  useEffect(() => {
    if (!localStorage.getItem("token")) { setOrdersLoading(false); return; }
    api.get("/orders/my-orders")
      .then((response) => setOrders(Array.isArray(response.data) ? response.data : []))
      .catch(() => setOrdersError("We couldn't load your orders. Please try again later."))
      .finally(() => setOrdersLoading(false));
  }, []);

  if (!user) {
    return (
      <>
        <Header />
        <main className="at kc-customer">
          <section className="at-intro">
            <div><Link to="/">Home</Link> / Account</div>
            <h1>Account</h1>
            {signed ? profileError ? <p role="alert">Could not load profile. <button className="cf-link" onClick={()=>retry(attempt+1)}>Try again</button></p> : <p>Loading profile…</p> : <><p>Sign in to view your orders and membership details.</p>
            <button type="button" onClick={() => navigate("/login")} className="at-btn mt-6">Sign in</button></>}
          </section>
        </main>
        <Footer />
      </>
    );
  }

  const customerId = user.customerId || "Pending";
  return (
    <>
      <Header />
      <main className="at kc-customer">
        <section className="at-intro">
          <div><Link to="/">Home</Link> / Account</div>
          <h1>Welcome, {user.username || "Guest"}</h1>
          <p>Your orders, saved pieces and account details, all in one place.</p>
        </section>

        <div className="at-gridwrap kc-customer-content">
        <nav aria-label="Account shortcuts" className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link to="/my-atelier" className="flex items-center gap-3 rounded-2xl border border-[#e5dac8] bg-white p-4 text-[#470707]"><ClipboardList size={20} /> My enquiries <ArrowRight size={16} className="ml-auto" /></Link>
          <Link to="/orders" className="flex items-center gap-3 rounded-2xl border border-[#e5dac8] bg-white p-4 text-[#470707]"><Package size={20} /> My orders <ArrowRight size={16} className="ml-auto" /></Link>
          {!user.isAdmin&&user.role!=="admin"&&<a href="#reviews" className="flex items-center gap-3 rounded-2xl border border-[#e5dac8] bg-white p-4 text-[#470707]">My reviews <ArrowRight size={16} className="ml-auto" /></a>}
          <Link to="/wishlist" className="flex items-center gap-3 rounded-2xl border border-[#e5dac8] bg-white p-4 text-[#470707]"><Heart size={20} /> Wishlist <ArrowRight size={16} className="ml-auto" /></Link>
          <Link to="/cart" className="flex items-center gap-3 rounded-2xl border border-[#e5dac8] bg-white p-4 text-[#470707]"><ShoppingBag size={20} /> Shopping bag <ArrowRight size={16} className="ml-auto" /></Link>
          {(user.isAdmin || user.role === "admin") && <Link to="/admin" className="flex items-center gap-3 rounded-2xl border border-[#e5dac8] bg-white p-4 text-[#470707]"><ShieldCheck size={20} /> Admin dashboard <ArrowRight size={16} className="ml-auto" /></Link>}
        </nav>

        <div className="mt-10 grid gap-6 lg:grid-cols-[360px_1fr]">
          <section className="bg-[#551927] p-7 text-[#fff9f2]">
            <p className="text-xs uppercase tracking-[0.22em] text-[#d7c2a2]">Khan's Couture</p>
            <h2 className="kc-account-name">{user.username || "Customer"}</h2>
            <p className="mt-2 text-sm opacity-75">Member ID: {customerId}</p>
            {user.customerId && <div className="mt-8 rounded-2xl bg-white p-3 w-fit">
              <QRCodeSVG value={String(customerId)} size={112} bgColor="#ffffff" fgColor="#470707" level="M" />
            </div>}
            {user.customerId && <p className="mt-5 text-xs uppercase tracking-[0.18em] text-[#d7c2a2]">Membership card</p>}
          </section>

          <section className="grid gap-5 sm:grid-cols-2">
            <Profile user={user} onSave={saved}/>
            <article className="rounded-2xl border border-[#e5dac8] bg-white p-6">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#9a805a]">Recent orders</p>
              {ordersLoading ? <p className="mt-5 text-sm text-[#756d69]">Loading orders...</p> : ordersError ? <p role="alert" className="mt-5 text-sm text-red-700">{ordersError}</p> : orders.length === 0 ? (
                <p className="mt-5 text-sm text-[#756d69]">No orders have been recorded for this account.</p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {orders.slice(0, 5).map((order) => (
                    <li key={order._id} className="border-b border-[#eee6da] pb-3 text-sm">
                      <Link to={`/order-status/${order._id || order.orderId}`} className="font-semibold text-[#470707]">
                        {order.orderId || order._id}
                      </Link>
                      <p className="mt-1 text-[#756d69]">{order.status || "Order received"}</p>
                    </li>
                  ))}
                </ul>
              )}
              <Link to="/orders" className="mt-4 inline-block text-sm font-semibold text-[#470707]">View all orders <ArrowRight className="inline" size={16}/></Link>
            </article>
            <Link to="/custom-order" className="cf-link">Start a custom enquiry <ArrowRight className="inline" size={16}/></Link>
          </section>
        </div>
        </div>
        {!user.isAdmin&&user.role!=="admin"&&<Reviews mine orders={orders}/>}
      </main>
      <Footer />
    </>
  );
}
