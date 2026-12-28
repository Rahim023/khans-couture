import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useShop } from "../business/shop";
import "../storefront/care.css";

export default function OurStory() {
  const shop = useShop();
  return (
    <>
      <Header />
      <main className="kc-story">
        <section className="kc-story-cover">
          <div>
            <span className="kc-kicker">Our story</span>
            <h1>
              From Bareilly
              <br />
              to <em>Nawanshahr</em>
            </h1>
            <p>
              Our family started with a tailoring workshop in Bareilly called SK
              Boutique. Today, we bring that same craft to Khan’s Couture in
              Punjab.
            </p>
          </div>
          <img
            src="/kc/embroidery.webp"
            alt="A close look at hand embroidery on the frame"
            fetchPriority="high"
          />
        </section>
        <section className="kc-story-chapter">
          <img
            src="/kc/pattern.webp"
            alt="Marking out a garment pattern"
            loading="lazy"
          />
          <div>
            <span className="kc-kicker">In the workroom</span>
            <h2>Where a fitting begins</h2>
            <p>
              At SK Boutique, we learned how much a few centimetres can change.
              A sleeve sits differently when you raise your arm. A hem that
              falls perfectly in flats may need another look with wedding heels.
            </p>
            <p>
              That’s why we like to start with a conversation. Tell us how you
              want to wear your dupatta, the neckline you keep coming back to,
              or what you would change about a suit you already love.
            </p>
            <Link to="/custom-order">
              Start a custom design <ArrowRight size={18} />
            </Link>
          </div>
        </section>
        <section className="kc-story-chapter">
          <img
            src="/kc/fabric.webp"
            alt="Fabrics selected for a suit"
            loading="lazy"
          />
          <div>
            <span className="kc-kicker">The collection</span>
            <h2>Cloth, colour and handwork</h2>
            <p>
              Our tailors and embroidery artisans work with the same silhouette
              in mind. Before stitching begins, we consider where a border will
              meet the cuff and how much weight the fabric can carry.
            </p>
            <p>
              Come to our showroom to compare an unstitched suit with a
              ready-to-wear piece, or bring your ideas for a bridal outfit. If
              you’re choosing from afar, send us a reference and your occasion
              date.
            </p>
            <Link to="/products">
              Explore the collection <ArrowRight size={18} />
            </Link>
          </div>
        </section>
        <section className="kc-story-visit">
          <span className="kc-kicker">Visit our showroom</span>
          <h2>{shop.address}</h2>
          {shop.hours && <p>{shop.hours}</p>}
          <Link to="/contact">
            Plan your visit <ArrowRight size={18} />
          </Link>
        </section>
      </main>
      <Footer />
    </>
  );
}
