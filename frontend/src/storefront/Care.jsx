import { useMember } from "../access/Member";
import { SiteImage } from "../media/Media";
import React from "react";
import { Link, NavLink } from "react-router-dom";
import { ArrowUpRight, Plus } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useShop } from "../business/shop";
import { validateWhatsAppNumber } from "../utils/whatsapp";
import "./care.css";

export function Questions({ title, items }) {
  return (
    <section className="kc-questions">
      <h2>{title}</h2>
      {items.map(([question, answer]) => (
        <details key={question}>
          <summary>
            {question}
            <Plus size={19} aria-hidden="true" />
          </summary>
          <div>{answer}</div>
        </details>
      ))}
    </section>
  );
}

export default function Care({ title, intro, photo, children }) {
  const { token } = useMember();
  const shop = useShop();
  return (
    <>
      <Header />
      <main className="kc-care">
        <div className="kc-care-wrap">
          <aside>
            <SiteImage slot={"care-"+photo} src={"/kc/" + photo + ".webp"} alt="" />
            <nav aria-label="Customer care">
              <NavLink to="/shipping">Shipping</NavLink>
              <NavLink to="/returns">Returns &amp; exchanges</NavLink>
              <NavLink to="/faq">FAQs</NavLink>
            </nav>
          </aside>
          <article>
            <span className="kc-kicker">Customer care</span>
            <h1>{title}</h1>
            <p className="kc-lead">{intro}</p>
            {children}
            <section className="kc-care-contact">
              <h2>Talk to our team</h2>
              <p>
                {shop.address}
                {shop.hours && <> · {shop.hours}</>}
              </p>
              <div>
                <Link to="/contact">
                  Contact us <ArrowUpRight size={16} />
                </Link>
                {token && validateWhatsAppNumber(shop.whatsapp) && (
                  <a
                    href={"https://wa.me/" + shop.whatsapp.replace(/\D/g, "")}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    WhatsApp <ArrowUpRight size={16} />
                  </a>
                )}
              </div>
            </section>
          </article>
        </div>
      </main>
      <Footer />
    </>
  );
}
