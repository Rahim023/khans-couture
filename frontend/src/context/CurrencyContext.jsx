import React, { createContext, useContext, useState, useEffect } from "react";

const CurrencyContext = createContext();

export function CurrencyProvider({ children }) {
  const [country, setCountry] = useState(
    localStorage.getItem("country") || "Canada"
  );

  const [currency, setCurrency] = useState("CAD");

  // Conversion rates (INR → TARGET)
  const rates = {
    CAD: Number(import.meta.env.VITE_CAD_PER_INR || 1 / 62),
    USD: Number(import.meta.env.VITE_USD_PER_INR || 1 / 83),
    INR: 1, // INR stays INR
  };

  // Currency symbols
  const symbols = {
    CAD: "CA$",
    USD: "$",
    INR: "₹",
  };

  useEffect(() => {
    if (country === "Canada") setCurrency("CAD");
    else if (country === "USA") setCurrency("USD");
    else if (country === "India") setCurrency("INR");

    localStorage.setItem("country", country);
  }, [country]);

  function getConvertedMinorUnits(inrPrice) {
    const numericPrice = Number(inrPrice || 0);
    if (!Number.isFinite(numericPrice)) return 0;
    const converted = numericPrice * rates[currency];
    return Math.round(converted * 100);
  }

  function formatMinorUnits(minorUnits) {
    const cents = Number(minorUnits || 0);
    return (cents / 100).toFixed(2);
  }

  // Convert INR → selected currency
  function convertPrice(inrPrice) {
    return formatMinorUnits(getConvertedMinorUnits(inrPrice));
  }

  function getLineMinorUnits(inrUnitPrice, quantity) {
    const safeQuantity = Number.isInteger(Number(quantity)) && Number(quantity) > 0
      ? Number(quantity)
      : 0;
    return getConvertedMinorUnits(inrUnitPrice) * safeQuantity;
  }

  return (
    <CurrencyContext.Provider
      value={{
        country,
        setCountry,
        currency,
        currencySymbol: symbols[currency], // ✅ ADDED
        convertPrice,
        getConvertedMinorUnits,
        getLineMinorUnits,
        formatMinorUnits,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  return useContext(CurrencyContext);
}
