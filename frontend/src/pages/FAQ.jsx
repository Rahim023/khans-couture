import React from "react";
import { Link } from "react-router-dom";
import Care, { Questions } from "../storefront/Care";

export default function FAQ() {
  return (
    <Care
      photo="sketch"
      title="Frequently asked questions"
      intro="A guide to choosing a piece, arranging a fitting and following your order."
    >
      <Questions
        title="Choosing a piece"
        items={[
          [
            "What’s the difference between ready-to-wear and unstitched?",
            <>
              A <Link to="/ready-to-wear">ready-to-wear</Link> piece is already
              sewn. An <Link to="/unstitched">unstitched suit</Link> gives you
              fabric to tailor to your measurements. Check the product
              description to see which pieces are included.
            </>,
          ],
          [
            "How do I choose my size?",
            <>
              Start with the{" "}
              <Link to="/custom-order?guide=1">measurement guide</Link>. If
              you’re between sizes, send us the product code and your
              measurements so we can check the fit of that particular cut.
            </>,
          ],
          [
            "How can I request a made-on-demand piece?",
            "Send the product name or a screenshot and the size and colour you need. We can check for more stock or discuss whether a similar design can be made.",
          ],
        ]}
      />
      <Questions
        title="Custom & bridal"
        items={[
          [
            "Can I bring my own design idea?",
            <>
              Yes. Start a <Link to="/custom-order">custom enquiry</Link> with
              your reference images, fabric preferences and occasion date. Our
              team can discuss the handwork, fit and price with you.
            </>,
          ],
          [
            "When should I enquire about a bridal outfit?",
            <>
              Send a <Link to="/bridal-enquiry">bridal enquiry</Link> as soon as
              you know your date. Include any travel plans so we can discuss
              fittings and finishing time before you commit.
            </>,
          ],
          [
            "Where can I find my saved design?",
            <>
              Open <Link to="/my-atelier">My enquiries</Link> and select Resume
              under Saved drafts. Use the same browser and device where you
              saved it. Submitted enquiries appear separately.
            </>,
          ],
        ]}
      />
      <Questions
        title="Orders & aftercare"
        items={[
          [
            "Does sending a WhatsApp request reserve my outfit?",
            "A pending request leaves the piece available to other customers. Send the message in WhatsApp and wait for the showroom to confirm your order.",
          ],
          [
            "How do I pay?",
            "Our team will confirm the total and available payment methods with you. For a custom order, ask about the advance and balance before work begins.",
          ],
          [
            "Where can I see my order or cancel it?",
            <>
              Open <Link to="/orders">My orders</Link> to see the latest stage.
              If cancellation is available, select it and give a reason. For a
              paid order or a change after dispatch, contact the showroom.
            </>,
          ],
          [
            "How do shipping and exchanges work?",
            <>
              Check <Link to="/shipping">Shipping</Link> for delivery and
              collection, or <Link to="/returns">Returns &amp; exchanges</Link>{" "}
              for help with a piece you received.
            </>,
          ],
          [
            "How do I share a photo review?",
            <>
              Sign in with the account linked to your purchase and open{" "}
              <Link to="/reviews">Share your experience</Link>. Choose an
              eligible purchase, add your rating and upload a photo if you like.
              Your name appears with your published review.
            </>,
          ],
        ]}
      />
    </Care>
  );
}
