import React from "react";
import { Link } from "react-router-dom";
import { useShop } from "../business/shop";
import Care, { Questions } from "../storefront/Care";

export default function ReturnPolicy() {
  const shop = useShop();
  return (
    <Care
      photo="fitting"
      title="Returns & exchanges"
      intro="If a piece arrives differently from what you expected, keep the packaging and contact us before sending it back."
    >
      <section>
        <h2>Return policy</h2>
        <p className="kc-care-policy">
          {shop.returns?.trim() ||
            "We accept returns within 30 days of delivery. Items must be unused, with tags attached and in their original packaging."}
        </p>
      </section>
      <section>
        <h2>Start a request</h2>
        <ol>
          <li>
            Find your reference in <Link to="/orders">My orders</Link> or on
            your showroom invoice.
          </li>
          <li>
            Tell us which piece you’re returning, what happened and whether
            you’d prefer a return or an exchange. Include the size or colour
            you’d like instead.
          </li>
          <li>
            Wait for our team to confirm eligibility, any delivery costs and
            where to send the piece. Keep your courier receipt until we confirm
            it has arrived.
          </li>
        </ol>
      </section>
      <Questions
        title="Help with your piece"
        items={[
          [
            "Can I exchange a size or colour?",
            "Send us the product code and your preferred option. We’ll check availability and confirm any price difference before you send the original piece.",
          ],
          [
            "What if I received the wrong or a damaged piece?",
            "Take a photograph of the full garment, a close-up of the issue and a picture of the parcel label. Share them privately with our team along with your reference. Please leave the piece unwashed and unaltered while we review it.",
          ],
          [
            "What if my bridal or custom outfit needs an adjustment?",
            "Tell us where the fit feels different and when you need the outfit. We’ll review your measurements and agreed design with you before advising on alterations or return options.",
          ],
          [
            "How will I receive a refund?",
            "For an approved refund, the team will confirm the amount, payment method and expected processing time with you. Keep your order reference handy when following up.",
          ],
        ]}
      />
    </Care>
  );
}
