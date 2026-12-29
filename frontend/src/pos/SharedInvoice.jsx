import React, { useState } from "react";
import { API_BASE_URL } from "../services/api";
import { Download } from "lucide-react";

export default function SharedInvoice() {
  const [busy, wait] = useState(false),
    [error, report] = useState("");
  async function download() {
    if (busy) return;
    wait(true);
    report("");
    try {
      const response = await fetch(API_BASE_URL + "/invoice-download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: window.location.hash.slice(1) }),
        cache: "no-store",
        referrerPolicy: "no-referrer",
      });
      if (response.status === 404)
        return report(
          "This link has expired or is unavailable. Please ask the showroom for a new link.",
        );
      if (
        !response.ok ||
        !response.headers.get("Content-Type")?.includes("application/pdf")
      )
        throw Error();
      const a = document.createElement("a");
      const url = URL.createObjectURL(await response.blob());
      a.href = url;
      a.download = "Khans-Couture-Invoice.pdf";
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      report("We couldn’t download the invoice. Please try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <main
      style={{
        minHeight: "100dvh",
        background: "#f8f3eb",
        color: "#511829",
        textAlign: "center",
        padding: "12vh 20px",
      }}
    >
      <img
        style={{ margin: "0 auto 10px", width: 120 }}
        src="/kc/monogram.png"
        alt=""
      />
      <p style={{ letterSpacing: 4, fontFamily: "Georgia,serif" }}>
        KHAN’S COUTURE
      </p>
      <h1 style={{ font: "40px Georgia,serif", margin: "42px 0 16px" }}>
        Your invoice
      </h1>
      <p>This private link is valid for seven days from issue.</p>
      <button
        disabled={busy}
        onClick={download}
        style={{
          display: "inline-flex",
          gap: 12,
          alignItems: "center",
          padding: "16px 24px",
          borderRadius: 8,
          background: "#511829",
          color: "white",
          margin: 24,
        }}
      >
        <Download size={18} />
        {busy ? "Preparing PDF…" : "Download PDF"}
      </button>
      {error && <p role="alert">{error}</p>}
    </main>
  );
}
