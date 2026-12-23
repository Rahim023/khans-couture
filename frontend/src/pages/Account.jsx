import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { api } from "../services/api";

export default function Account() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [orders, setOrders] = useState([]);

  useEffect(() => {
    try {
      setUser(JSON.parse(localStorage.getItem("user") || "null"));
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    if (!localStorage.getItem("token")) return;
    api.get("/orders/my-orders")
      .then((response) => setOrders(Array.isArray(response.data) ? response.data : []))
      .catch(() => setOrders([]));
  }, []);

  if (!user) {
    return (
      <div className="min-h-screen bg-[#fff9f2]">
        <Header />
        <main className="mx-auto max-w-xl px-5 pb-24 pt-32 text-center">
          <h1 className="font-serif text-5xl text-[#470707]">Your account</h1>
          <p className="mt-4 text-[#665e5a]">Sign in to view your orders and membership details.</p>
          <button type="button" onClick={() => navigate("/login")} className="mt-6 kc-button kc-button-primary">Sign in</button>
        </main>
        <Footer />
      </div>
    );
  }

  const customerId = user.customerId || "Pending";
  return (
    <div className="min-h-screen bg-[#f7f1e8]">
      <Header />
      <main className="mx-auto max-w-6xl px-5 pb-20 pt-32 sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.24em] text-[#b89556]">Private client area</p>
        <h1 className="mt-3 font-serif text-5xl text-[#470707]">Welcome, {user.username || "Guest"}</h1>

        <div className="mt-10 grid gap-6 lg:grid-cols-[360px_1fr]">
          <section className="relative overflow-hidden rounded-[28px] bg-[#470707] p-7 text-[#fff9f2] shadow-[0_24px_60px_rgba(71,7,7,.18)]">
            <div className="absolute -right-16 -top-16 h-40 w-40 rounded-full border border-[#b89556]/40" />
            <p className="text-xs uppercase tracking-[0.22em] text-[#d7c2a2]">Khan's Couture</p>
            <h2 className="mt-8 font-serif text-3xl">{user.username}</h2>
            <p className="mt-2 text-sm opacity-75">Member ID: {customerId}</p>
            <div className="mt-8 rounded-2xl bg-white p-3 w-fit">
              <QRCodeSVG value={String(customerId)} size={112} bgColor="#ffffff" fgColor="#470707" level="M" />
            </div>
            <p className="mt-5 text-xs uppercase tracking-[0.18em] text-[#d7c2a2]">Membership card</p>
          </section>

          <section className="grid gap-5 sm:grid-cols-2">
            <article className="rounded-2xl border border-[#e5dac8] bg-white p-6">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#9a805a]">Customer information</p>
              <dl className="mt-5 space-y-3 text-sm">
                <div><dt className="text-[#8a817c]">Email</dt><dd className="mt-1 font-semibold text-[#242020]">{user.email || "Not provided"}</dd></div>
                <div><dt className="text-[#8a817c]">Customer ID</dt><dd className="mt-1 font-semibold text-[#242020]">{customerId}</dd></div>
              </dl>
            </article>
            <article className="rounded-2xl border border-[#e5dac8] bg-white p-6">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#9a805a]">Recent orders</p>
              {orders.length === 0 ? (
                <p className="mt-5 text-sm text-[#756d69]">No orders have been recorded for this account.</p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {orders.slice(0, 5).map((order) => (
                    <li key={order._id} className="border-b border-[#eee6da] pb-3 text-sm">
                      <Link to={`/order-status/${order.orderId || order._id}`} className="font-semibold text-[#470707]">
                        {order.orderId || order._id}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </article>
            <article className="rounded-2xl border border-[#e5dac8] bg-white p-6">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#9a805a]">Tailoring</p>
              <p className="mt-5 text-sm text-[#756d69]">Custom enquiries and approved measurements appear here after an account lookup is linked.</p>
              <Link to="/custom-order" className="mt-4 inline-block font-semibold text-[#470707]">Start a custom enquiry</Link>
            </article>
            <article className="rounded-2xl border border-[#e5dac8] bg-white p-6">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#9a805a]">Membership benefits</p>
              <p className="mt-5 text-sm text-[#756d69]">Loyalty stamps and referral rewards will appear after confirmed qualifying purchases.</p>
            </article>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
