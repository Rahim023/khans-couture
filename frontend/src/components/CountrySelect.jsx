import React, { useEffect, useRef, useState } from "react";
import { AU, CA, DE, FR, GB, IN, US } from "country-flag-icons/react/3x2";
import { ChevronDown, Globe } from "lucide-react";
import "./countrySelect.css";

const flags = { India: IN, Canada: CA, USA: US, UK: GB, Australia: AU, Germany: DE, France: FR, Other: Globe };
const currencies = { India: "INR", Canada: "CAD", USA: "USD" };

export default function CountrySelect({ value, onChange, countries, currency = false, id, invalid = false }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const trigger = useRef(null);
  const Flag = flags[value];

  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!ref.current?.contains(event.target)) setOpen(false);
    }
    function escape(event) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div className={`kc-country ${currency ? "kc-country-currency" : ""}`} ref={ref} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <button id={id} ref={trigger} type="button" className="kc-country-trigger" aria-label={currency ? "Country and currency" : "Country"} aria-invalid={invalid || undefined} aria-expanded={open} aria-controls={open ? `${id}-options` : undefined} onClick={() => setOpen(!open)}>
        {Flag && <Flag className="kc-country-flag" aria-hidden="true" />}
        <span>{value ? `${value}${currency ? ` · ${currencies[value]}` : ""}` : "Select country"}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && <div id={`${id}-options`} className="kc-country-options" role="group" aria-label={currency ? "Choose country and currency" : "Choose country"}>
        {countries.map((country) => {
          const CountryFlag = flags[country];
          return <button type="button" key={country} aria-pressed={value === country} onClick={() => { onChange(country); setOpen(false); trigger.current?.focus(); }}>
            {CountryFlag && <CountryFlag className="kc-country-flag" aria-hidden="true" />}
            <span>{country}{currency && ` · ${currencies[country]}`}</span>
          </button>;
        })}
      </div>}
    </div>
  );
}
