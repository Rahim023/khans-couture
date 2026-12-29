import { useMember } from "../access/Member";
import {openWhatsApp} from "../utils/whatsapp";
import PopupModal from "../components/PopupModal";
import {useShop} from "../business/shop";
import { Link } from "react-router-dom";
import React from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { Instagram, MapPin, MessageCircle } from "lucide-react";

export default function Contact() {
  const shop=useShop();
  const { token, state } = useMember();
  const [error,fail]=React.useState("");
  function send(e){
    e.preventDefault();
    const data=new FormData(e.currentTarget);
    if(!openWhatsApp([data.get("name"),data.get("email"),data.get("message")].filter(Boolean).join("\n")))fail("WhatsApp is unavailable. Please use the showroom contact details.");
  }
  return (
    <div className="min-h-screen bg-[#fff9f2]">
      <Header /><PopupModal isOpen={!!error} title="Cannot start chat" tone="warning" message={error} closeModal={()=>fail("")}/>
      <main className="mx-auto max-w-6xl px-5 pb-20 pt-32 sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.24em] text-[#b89556]">{shop.name} showroom</p>
        <h1 className="mt-4 max-w-3xl font-serif text-6xl leading-none text-[#470707]">Let's begin a conversation</h1>
        <div className="mt-12 grid gap-8 lg:grid-cols-[.85fr_1.15fr]">
          <aside className="space-y-5">
            {token&&shop.whatsapp&&<a href={"https://wa.me/"+shop.whatsapp} target="_blank" rel="noreferrer" className="flex gap-4 rounded-2xl border border-[#dfd2be] bg-white p-5">
              <MessageCircle className="text-[#650f22]" /><div><strong>WhatsApp</strong><p className="mt-1 text-sm text-[#756d69]">Open a product or consultation enquiry.</p></div>
            </a>}
            <div className="flex gap-4 rounded-2xl border border-[#dfd2be] bg-white p-5">
              <MapPin className="text-[#650f22]" /><div><strong>Showroom</strong><p className="mt-1 text-sm text-[#756d69]">{shop.address}<br/>{shop.hours}<br/>{shop.phone} {shop.email}</p></div>
            </div>
            {shop.instagram && <a href={shop.instagram} target="_blank" rel="noreferrer" className="flex gap-4 rounded-2xl border border-[#dfd2be] bg-white p-5"><Instagram className="text-[#650f22]" /><div><strong>Instagram</strong><p className="mt-1 text-sm text-[#756d69]">View approved brand media.</p></div></a>}
          </aside>
          {!token ? <div><Link className="kc-button kc-button-primary" to="/login" state={state}>Sign in to send a message</Link></div> : <form className="rounded-[28px] bg-white p-6 shadow-[0_20px_50px_rgba(36,32,32,.08)] sm:p-8" onSubmit={send}>
            <label className="block text-sm font-semibold">Name<input name="name" required maxLength={80} className="mt-2 w-full rounded-xl border border-[#ddd1bd] px-4 py-3" /></label>
            <label className="mt-5 block text-sm font-semibold">Email<input name="email" type="email" className="mt-2 w-full rounded-xl border border-[#ddd1bd] px-4 py-3" /></label>
            <label className="mt-5 block text-sm font-semibold">Message<textarea name="message" required maxLength={1200} className="mt-2 h-36 w-full rounded-xl border border-[#ddd1bd] px-4 py-3" /></label>
            <button type="submit" className="kc-button kc-button-primary mt-5">Continue to WhatsApp</button>
          </form>}
        </div>
      </main>
      <Footer />
    </div>
  );
}
