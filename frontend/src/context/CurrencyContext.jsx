import {useShop} from "../business/shop";
import React, { createContext, useContext, useState, useEffect } from "react";

const CurrencyContext = createContext();

export function CurrencyProvider({ children }) {
  const [country, setCountry] = useState(
    localStorage.getItem("country") || "India"
  );

  const currency = { India: "INR", Canada: "CAD", USA: "USD" }[country] || "INR";

  // Conversion rates (INR → TARGET)
  const shop=useShop();
  const rates = {
    CAD: 1/shop.cad,
    USD: 1/shop.usd,
    INR: 1, // INR stays INR
  };

  // Currency symbols
  const symbols = {
    CAD: "CA$",
    USD: "$",
    INR: "₹",
  };

  useEffect(() => {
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
    const safeQuantity = Number.isFinite(Number(quantity)) && Number(quantity) > 0
      ? Number(quantity)
      : 0;
    return Math.round(getConvertedMinorUnits(inrUnitPrice) * Math.round(safeQuantity*100)/100);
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
