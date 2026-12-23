import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import CustomizeModal from "../components/CustomizeModal";

export default function CustomCouture() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(true);

  return (
    <div className="min-h-screen bg-[#fff9f2]">
      <Header />
      <section className="mx-auto max-w-6xl px-5 pb-16 pt-32 text-[#242020] sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#b89556]">Made for you</p>
        <h1 className="mt-4 max-w-3xl font-serif text-5xl leading-tight text-[#470707] sm:text-7xl">
          Custom Couture
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-8 text-[#5f5552]">
          Share your design, measurements and preferred finish. Our team will review the enquiry and contact you to confirm the quotation.
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-8 rounded-full bg-[#470707] px-7 py-3.5 font-semibold text-white transition hover:bg-[#650f22]"
        >
          Start a couture enquiry
        </button>
      </section>
      {open && (
        <CustomizeModal onClose={() => {
          setOpen(false);
          navigate("/", { replace: true });
        }} />
      )}
      <Footer />
    </div>
  );
}
