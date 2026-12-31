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
  stitching=false,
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
    stitching, selectedColour: colour,
    selectedSize: size,
    quantity,
    country,
    productURL: getPublicSiteUrl() + path,
  });
  return (
    <WhatsAppOrderButton
      stockRequest={{productId:String(id), size:size || "", colour:colour || "", quantity, stitching, price:Number(product.price), unavailable:true}}
      label="Request on WhatsApp"
      message={message}
      className={className}
    />
  );
}
