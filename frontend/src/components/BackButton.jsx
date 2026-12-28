import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

export default function BackButton({ className = "kc-back", label = false }) {
  const navigate = useNavigate();
  function back() {
    // BrowserRouter counts entries within this tab. A direct visit has no prior route.
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate("/", { replace: true });
  }
  return (
    <button type="button" onClick={back} className={className} aria-label="Go back">
      <ArrowLeft size={19} aria-hidden="true" />
      {label && <span>Back</span>}
    </button>
  );
}
