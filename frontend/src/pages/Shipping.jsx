import React from "react";
import { Link } from "react-router-dom";
import Care, { Questions } from "../storefront/Care";

export default function Shipping() {
  return (
    <Care
      photo="fabric"
      title="Shipping"
      intro="Have a date in mind? Share the day you need your outfit, along with your city and postal code, so we can check the delivery options for your piece."
    >
      <section>
        <h2>From our showroom to you</h2>
        <ol>
          <li>
            <strong>Send a request.</strong> Choose your pieces and continue to
            WhatsApp from checkout. Send the prepared message to the showroom.
            Your request will appear as pending in{" "}
            <Link to="/orders">My orders</Link>.
          </li>
          <li>
            <strong>Confirm the details.</strong> Ask us to confirm
            availability, delivery charges and the estimated arrival date before
            paying. Check the recipient’s name, full address, postal code and
            phone number.
          </li>
          <li>
            <strong>Follow your parcel.</strong> Check My orders for updates.
            Once the parcel ships, ask our team for the courier reference if you
            haven’t received it.
          </li>
        </ol>
      </section>
      <Questions
        title="Planning ahead"
        items={[
          [
            "How long does delivery take?",
            "Timing depends on stock and the courier route. A ready-to-wear piece can be prepared once confirmed. For custom or bridal work, allow time for measurements, handwork and fittings before dispatch.",
          ],
          [
            "Can you ship outside India?",
            "Send your country, postal code and the product you have in mind. We’ll check whether a courier serves your address and quote shipping separately. Ask which duties or local charges are included in the quote.",
          ],
          [
            "Can I collect my piece in Nawanshahr?",
            <>
              Ask the <Link to="/contact">showroom</Link> to arrange collection.
              Please wait for confirmation that your piece is ready before
              travelling.
            </>,
          ],
          [
            "Can I correct my address?",
            "Send the order number and corrected details as soon as possible. Once the parcel is with the courier, a change of address may no longer be possible.",
          ],
          [
            "What if my parcel is late?",
            "Share your order number, expected arrival date and any courier update. If the tracking says delivered, check with your reception or household and let us know if the parcel is still missing.",
          ],
        ]}
      />
    </Care>
  );
}
