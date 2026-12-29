import { SiteImage, usePlacement } from "../media/Media";
import { motion, useReducedMotion } from "framer-motion";
import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowLeft } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useShop } from "../business/shop";
import "../storefront/care.css";

function Album() {
  const photos = usePlacement("storyGallery");
  const [current, move] = React.useState(0);
  const reduce = useReducedMotion();
  if (!photos?.length) return null;
  const index = current % photos.length;
  const photo = photos[index];
  return (
    <section className="kc-album" aria-label="Our story in photographs">
      <span className="kc-kicker">From our family album</span>
      <motion.figure
        key={index}
        initial={reduce ? false : { opacity: 0.35 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.55 }}
      >
        <SiteImage slot="storyGallery" entry={photo} loading="lazy" />
        <figcaption aria-live="polite">
          {index + 1} / {photos.length}　{photo.alt}
        </figcaption>
      </motion.figure>
      {photos.length > 1 && (
        <div>
          <button
            aria-label="Previous photograph"
            onClick={() => move((index + photos.length - 1) % photos.length)}
          >
            <ArrowLeft />
          </button>
          <button
            aria-label="Next photograph"
            onClick={() => move((index + 1) % photos.length)}
          >
            <ArrowRight />
          </button>
        </div>
      )}
    </section>
  );
}

export default function OurStory() {
  const shop = useShop();
  const reduce = useReducedMotion();
  const reveal = reduce
    ? {}
    : {
        initial: { opacity: 0, y: 28 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.12 },
        transition: { duration: 0.75, ease: [0.22, 1, 0.36, 1] },
      };
  return (
    <>
      <Header />
      <main className="kc-story">
        <motion.section className="kc-story-cover">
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
          <SiteImage
            slot="storyCover"
            src="/kc/embroidery.webp"
            alt="A close look at hand embroidery on the frame"
            fetchPriority="high"
          />
        </motion.section>
        <motion.section {...reveal} className="kc-story-chapter">
          <SiteImage
            slot="storyFit"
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
        </motion.section>
        <motion.section {...reveal} className="kc-story-chapter">
          <SiteImage
            slot="storyCloth"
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
        </motion.section>
        <Album />
        <motion.section {...reveal} className="kc-story-visit">
          <span className="kc-kicker">Visit our showroom</span>
          <h2>{shop.address}</h2>
          {shop.hours && <p>{shop.hours}</p>}
          <Link to="/contact">
            Plan your visit <ArrowRight size={18} />
          </Link>
        </motion.section>
      </main>
      <Footer />
    </>
  );
}
