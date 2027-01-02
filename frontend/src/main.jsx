import React from "react";
import ReactDOM from "react-dom/client";
import Recovery from "./components/Recovery";
import App from "./App";
import "./index.css";

// Apply non-blocking font styles without inline JavaScript (CSP-compatible).
for (const link of document.querySelectorAll("link[data-kc-font]")) link.media = "all";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Recovery><App /></Recovery>
  </React.StrictMode>
);
