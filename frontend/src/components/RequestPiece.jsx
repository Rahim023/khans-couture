import React from "react";
import { useCurrency } from "../context/CurrencyContext";
import {
  buildOutOfStockRequestMessage,
  getPublicSiteUrl,
} from "../utils/whatsapp";
import WhatsAppOrderButton from "./WhatsAppOrderButton";

export default function RequestPiece({
  product,
  colour,
  size,
  quantity = 1,
  className = "kc-request",
}) {
  const { country } = useCurrency();
  const id = product._id || product.productId || product.id;
  const path =
    product.signature && product.slug
      ? "/signature/" + encodeURIComponent(product.slug)
      : "/product/" + encodeURIComponent(id);
  if (product.isDemo) return null;
  const variant = product.variants?.find(
    (v) =>
      (v.colour || "") === (colour || "") && (v.size || "") === (size || ""),
  );
  const message = buildOutOfStockRequestMessage({
    product: { ...product, sku: variant?.sku || product.sku },
    productId: id,
    selectedColour: colour,
    selectedSize: size,
    quantity,
    country,
    productURL: getPublicSiteUrl() + path,
  });
  return (
    <WhatsAppOrderButton
      label="Request on WhatsApp"
      message={message}
      className={className}
    />
  );
}
