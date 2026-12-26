import React, { useState } from "react";
import { Dialog } from "../atelier/Common";
import { api } from "../services/api";
import "./customerFlow.css";

const details = {
  username: "Name",
  phone: "Phone",
  country: "Country",
  postalCode: "Postal code",
};
const address = {
  label: "Address label",
  recipient: "Recipient",
  street: "Street and apartment",
  city: "City",
  region: "State or province",
  postalCode: "Postal code",
  country: "Country",
};
export const displayAddress = (a) =>
  [a.recipient, a.street, a.city, a.region, a.postalCode, a.country]
    .filter(Boolean)
    .join(", ");

export function Profile({ user, onSave }) {
  const [edit, start] = useState(null),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [notice, say] = useState("");
  const addresses = user.addresses || [];
  function show(title, index) {
    start({ title, index });
    fail("");
    say("");
  }
  async function save(e) {
    e.preventDefault();
    wait(true);
    fail("");
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const next = { ...user, addresses: addresses.slice() };
    if (edit.index === undefined) Object.assign(next, values);
    else if (edit.title === "Remove address")
      next.addresses.splice(edit.index, 1);
    else next.addresses[edit.index] = values;
    try {
      const { data } = await api.put("/auth/profile", {
        ...Object.fromEntries(Object.keys(details).map((k) => [k, next[k]])),
        addresses: next.addresses,
      });
      onSave(data);
      start(null);
      say(
        edit.title === "Remove address" ? "Address removed." : "Changes saved.",
      );
    } catch (e) {
      fail(e.response?.data?.message || "Could not save changes. Try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <article className="cf-panel">
      <h2>Personal details</h2>
      <p>{user.email}</p>
      <p>{user.phone}</p>
      <p>
        {user.country} · {user.postalCode}
      </p>
      <button className="cf-link" onClick={() => show("Edit profile")}>
        Edit profile
      </button>
      <hr />
      <h2>Address book</h2>
      {!addresses.length && (
        <p>Save an address to include it in a future enquiry.</p>
      )}
      {addresses.map((a, i) => (
        <div key={i}>
          <b>{a.label}</b>
          <p>{displayAddress(a)}</p>
          <button className="cf-link" onClick={() => show("Edit address", i)}>
            Edit
          </button>
          　
          <button className="cf-link" onClick={() => show("Remove address", i)}>
            Remove
          </button>
        </div>
      ))}
      {addresses.length < 8 && (
        <button
          className="cf-link"
          onClick={() => show("Add address", addresses.length)}
        >
          + Add address
        </button>
      )}
      {notice && <p role="status">{notice}</p>}
      {edit && (
        <Dialog title={edit.title} close={() => !busy && start(null)}>
          <h2>{edit.title}</h2>
          <form onSubmit={save}>
            {edit.title === "Remove address" ? (
              <p>
                Remove {addresses[edit.index].label} from your address book?
              </p>
            ) : (
              <div className="cf-fields">
                {Object.entries(
                  edit.index === undefined ? details : address,
                ).map(([k, label]) => (
                  <label key={k}>
                    {label}
                    <input
                      type={k === "phone" ? "tel" : "text"}
                      name={k}
                      required={k !== "region"}
                      maxLength={150}
                      defaultValue={
                        (edit.index === undefined
                          ? user
                          : addresses[edit.index])?.[k] || ""
                      }
                    />
                  </label>
                ))}
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            <button disabled={busy} className="at-btn">
              {busy
                ? "Saving…"
                : edit.title === "Remove address"
                  ? edit.title
                  : "Save changes"}
            </button>
          </form>
        </Dialog>
      )}
    </article>
  );
}
