import { Hero, SiteImage, usePlacement } from "../media/Media";
import Reviews, { useRatings } from "../reviews/Reviews";
import {useShop} from "../business/shop";
import { api } from "../services/api";
import { Shirt, UsersRound, BadgeCheck, Truck } from "lucide-react";
import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ArrowLeft, ArrowRight } from "lucide-react";
import Header, { Monogram } from "../components/Header";
import Footer from "../components/Footer";
import Featured, { useCatalogue } from "../storefront/Featured";
import { collections } from "../storefront/brand";

const stages = [
  [
    "sketch",
    "The first sketch",
    "We sketch the neckline, sleeves and drape, leaving room for the motifs that will frame each detail.",
  ],
  [
    "fabric",
    "Choosing the fabric",
    "A fabric’s weight changes how a suit falls. We pair the cloth with a lining and dupatta that move with it.",
  ],
  [
    "pattern",
    "Cutting the pattern",
    "The tailor marks each measurement in chalk before cutting the panels, sleeves and neckline.",
  ],
  [
    "embroidery",
    "Hand embroidery",
    "On a stretched frame, our artisans build each motif stitch by stitch with fine thread, beads and metallic accents.",
  ],
  [
    "stitching",
    "Stitching the pieces",
    "The tailor joins the panels and aligns the borders so the embroidered pattern continues across the seams.",
  ],
  [
    "fitting",
    "The final fitting",
    "We check the fall of the hem, the fit of the sleeves and the finishing inside each seam.",
  ],
  [
    "wrap",
    "Packed with care",
    "We inspect the finished piece, fold it around the embroidery and wrap it for its journey to you.",
  ],
];
function Atelier() {
  const [index, setIndex] = useState(0);
  const [photo, title, text] = stages[index];
  const move = (delta) =>
    setIndex((i) => (i + delta + stages.length) % stages.length);
  return (
    <section id="craftsmanship" className="kc-atelier">
      <p className="kc-kicker">Inside the atelier</p>
      <h2>Our craftsmanship</h2>
      <div className="kc-process">
        <SiteImage slot={"craft-"+photo}
          key={photo}
          src={"/kc/" + photo + ".webp"}
          alt={title}
          loading="lazy"
        />
        <div>
          <div aria-live="polite" aria-atomic="true">
            <p className="kc-kicker">Step　0{index + 1}　/　07</p>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
          <div className="kc-controls">
            {stages.map(([key, name], i) => (
              <button
                key={key}
                aria-label={name}
                aria-pressed={index === i}
                onClick={() => setIndex(i)}
              />
            ))}
            <button aria-label="Previous step" onClick={() => move(-1)}>
              <ArrowLeft size={19} />
            </button>
            <button aria-label="Next step" onClick={() => move(1)}>
              <ArrowRight size={19} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
export default function Home() {
  const {instagram}=useShop();
  const gallery=usePlacement("gallery")??["embroidery","rose","unstitched","kesar","bridal","ivory"].map(id=>({id}));
  const ratings=useRatings();
  const [customers, setCustomers] = useState(null);
  useEffect(() => {
    const c = new AbortController();
    const refresh = () => api.get("/customer-count", { signal: c.signal })
      .then(({data}) => setCustomers(typeof data?.label === "string" ? data.label : null)).catch(() => {});
    refresh();
    window.addEventListener("focus",refresh);
    return () => { c.abort(); window.removeEventListener("focus",refresh); };
  }, []);
  const products = useCatalogue();
  const available = products.items?.filter((p) => !p.isDemo && Number(p.stock) > 0).length;
  return (
    <>
      <Header searchItems={products.failed ? undefined : products.items} />
      <main className="kc-home">
        <section className="kc-campaign">
          <Hero />
          <div className="kc-intro">
            <p className="kc-kicker">The Khan’s Couture Atelier</p>
            <h1>
              Crafted Through <em>Generations</em>
            </h1>
            <p>
              Hand-embroidered Indian wear,{" "}
              <span>
                from ready-to-wear favourites to bridal pieces tailored just for
                you.
              </span>
              <span>tailored to you.</span>
            </p>
            <div>
              <a className="kc-cta" href="#collections">
                <span>Explore collections</span>
                <span>Shop collections</span>
              </a>
              <Link className="kc-cta outline-cta" to="/custom-order">
                Customize yours
              </Link>
            </div>
          </div>
        </section>
        <section className="kc-edits" id="collections">
          <p className="kc-kicker">The collections</p>
          <h2>Shop by collection</h2>
          <div>
            {collections.map(([title, path, img]) => (
              <Link to={path} key={path}>
                <SiteImage slot={"tile-"+img} src={"/kc/" + img + ".webp"} alt="" loading="lazy" />
                <h3>
                  {title}
                  <ArrowUpRight />
                </h3>
              </Link>
            ))}
          </div>
        </section>
        <Featured ratings={ratings} {...products} />
        <section className="kc-evening">
          <SiteImage slot="evening"
            src="/kc/pret.webp"
            alt="Midnight blue embroidered sharara"
            loading="lazy"
          />
          <div>
            <p className="kc-kicker">The evening edit</p>
            <h2>
              <em>Luxury Prêt</em>
            </h2>
            <p>
              Intricate beadwork and fluid silhouettes for evenings that begin
              with a celebration.
            </p>
            <Link className="kc-cta light-cta" to="/luxury-pret">
              Shop Luxury Prêt
            </Link>
          </div>
        </section>
        <section className="kc-about">
          <Monogram />
          <h2>Who we are</h2>
          <p>
            Our family began with a tailoring workshop in Bareilly. Today, at
            Khan’s Couture in Nawanshahr, we bring that same care to every
            hand-embroidered motif, fitted sleeve and bridal hem.
          </p>
          <Link className="kc-more" to="/our-story">
            Discover our story →
          </Link>
        </section>
        <dl className="kc-numbers">
          {[
            ["Available pieces", available ?? "—", Shirt],
            ["Customers", customers ?? "—", UsersRound],
            ["Verified reviews", ratings?.verified ?? "—", BadgeCheck],
            ["Shipping", "By enquiry", Truck],
          ].map(([label, value, Icon]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd><Icon aria-hidden="true" size={30} strokeWidth={1.4}/>{value}</dd>
            </div>
          ))}
        </dl>
        <Atelier />
        <section className="kc-bespoke">
          <div>
            <p className="kc-kicker">Bespoke stitching</p>
            <h2>
              Designed by you.<em>Brought to life by us.</em>
            </h2>
            <p>
              Share your inspiration and measurements. We’ll help you choose
              fabric and embroidery, then prepare a quote.
            </p>
            <Link to="/custom-order" className="kc-cta light-cta">
              Start a custom order
            </Link>
          </div>
          <SiteImage slot="bespoke"
            loading="lazy"
            src="/kc/design.webp"
            alt="Suit sketches with silk and embroidery samples"
          />
        </section>
        <section className="kc-stories">
          <div className="kc-invitation">
            <p className="kc-kicker">Worn by you</p>
            <h2>Have a Khan’s Couture piece in your wardrobe?</h2>
            <Link to="/reviews">Share your experience <ArrowRight size={19}/></Link>
          </div>
          {ratings?.all.count > 0 && <Reviews stats={ratings.all}/>}
        </section>
        {instagram && gallery.length>0 && <section className="kc-social">
          <h2>On Instagram</h2>
          <a href={instagram} target="_blank" rel="noreferrer">
            @{instagram.split("/").filter(Boolean).pop()}
          </a>
          <a
            className="kc-grid"
            href={instagram}
            aria-label="Visit Khan’s Couture on Instagram"
            target="_blank"
            rel="noreferrer"
          >
            {gallery.map((entry,i) => (
              <SiteImage slot="gallery" entry={entry} key={i} loading="lazy" src={"/kc/"+entry.id+".webp"} />
            ))}
          </a>
        </section>}
      </main>
      <Footer />
    </>
  );
}
