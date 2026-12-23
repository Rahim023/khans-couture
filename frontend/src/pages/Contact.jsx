import React from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { Instagram, MapPin, MessageCircle } from "lucide-react";

export default function Contact() {
  return (
    <div className="min-h-screen bg-[#fff9f2]">
      <Header />
      <main className="mx-auto max-w-6xl px-5 pb-20 pt-32 sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.24em] text-[#b89556]">Nawanshahr showroom</p>
        <h1 className="mt-4 max-w-3xl font-serif text-6xl leading-none text-[#470707]">Let's begin a conversation</h1>
        <div className="mt-12 grid gap-8 lg:grid-cols-[.85fr_1.15fr]">
          <aside className="space-y-5">
            <a href={import.meta.env.VITE_WHATSAPP_NUMBER ? `https://wa.me/${import.meta.env.VITE_WHATSAPP_NUMBER}` : "https://wa.me/"} target="_blank" rel="noreferrer" className="flex gap-4 rounded-2xl border border-[#dfd2be] bg-white p-5">
              <MessageCircle className="text-[#650f22]" /><div><strong>WhatsApp</strong><p className="mt-1 text-sm text-[#756d69]">Open a product or consultation enquiry.</p></div>
            </a>
            <div className="flex gap-4 rounded-2xl border border-[#dfd2be] bg-white p-5">
              <MapPin className="text-[#650f22]" /><div><strong>Showroom</strong><p className="mt-1 text-sm text-[#756d69]">Nawanshahr, Punjab, India</p></div>
            </div>
            {import.meta.env.VITE_INSTAGRAM_URL && <a href={import.meta.env.VITE_INSTAGRAM_URL} target="_blank" rel="noreferrer" className="flex gap-4 rounded-2xl border border-[#dfd2be] bg-white p-5"><Instagram className="text-[#650f22]" /><div><strong>Instagram</strong><p className="mt-1 text-sm text-[#756d69]">View approved brand media.</p></div></a>}
          </aside>
          <form className="rounded-[28px] bg-white p-6 shadow-[0_20px_50px_rgba(36,32,32,.08)] sm:p-8" onSubmit={(event) => event.preventDefault()}>
            <label className="block text-sm font-semibold">Name<input className="mt-2 w-full rounded-xl border border-[#ddd1bd] px-4 py-3" /></label>
            <label className="mt-5 block text-sm font-semibold">Email<input type="email" className="mt-2 w-full rounded-xl border border-[#ddd1bd] px-4 py-3" /></label>
            <label className="mt-5 block text-sm font-semibold">Message<textarea className="mt-2 h-36 w-full rounded-xl border border-[#ddd1bd] px-4 py-3" /></label>
            <button type="submit" className="kc-button kc-button-primary mt-5">Submit enquiry</button>
          </form>
        </div>
      </main>
      <Footer />
    </div>
  );
}
