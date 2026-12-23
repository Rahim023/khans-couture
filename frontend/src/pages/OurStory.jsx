import React from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";

export default function OurStory() {
  return (
    <div className="min-h-screen bg-[#fff9f2]">
      <Header />
      <main>
        <section className="grid min-h-[560px] items-end overflow-hidden bg-[#470707] px-5 pb-16 pt-32 text-[#fff9f2] sm:px-8 lg:grid-cols-2 lg:px-16">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#b89556]">Family craft · Nawanshahr</p>
            <h1 className="mt-5 font-serif text-6xl leading-[.88] sm:text-8xl">A heritage shaped by hand</h1>
          </div>
          <p className="mt-8 max-w-xl text-lg leading-8 text-[#efe4d3]/80 lg:ml-auto">Khan's Couture represents the continuing relationship between SK Boutique's family tailoring tradition and a modern, personal wardrobe.</p>
        </section>
        <section className="mx-auto grid max-w-6xl gap-10 px-5 py-20 lg:grid-cols-[1fr_1fr] sm:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-[#b89556]">The craft</p>
            <h2 className="mt-4 font-serif text-5xl leading-none text-[#470707]">Cloth becomes personal</h2>
          </div>
          <div className="space-y-5 leading-8 text-[#5f5552]">
            <p>Our approach is grounded in hand embroidery, careful tailoring and fabric selection. Each garment is considered through fit, movement and the occasion it will serve.</p>
            <p>Specific family histories and dates are presented only after approved source information is available. No unverified awards, statistics or testimonials are published here.</p>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
