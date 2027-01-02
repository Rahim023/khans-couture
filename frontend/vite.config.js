import { publishSearch } from "./searchBuild.mjs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

let apiOrigin;

export default defineConfig({
  plugins: [
    react(),
    {
      name: "kc-search-pages",
      apply: "build",
      enforce: "post",
      async writeBundle({ dir }) {
        await publishSearch(dir);
      },
    },
    {
      name: "kc-public-config",
      apply: "build",
      configResolved({ env }) {
        // VITE_ values are public. Report names only, never their values.
        const privateKeys = Object.keys(env).filter((key) =>
          /^VITE_.*(?:SECRET|PASSWORD|PRIVATE_KEY|DATABASE_URL|MONGO_URL|EMAIL_PASS|ACCESS_TOKEN)/i.test(
            key,
          ),
        );
        if (privateKeys.length)
          throw new Error(
            "Remove private settings from the frontend: " +
              privateKeys.join(", "),
          );
        let url;
        try {
          url = new URL(env.VITE_API_URL || env.VITE_API_BASE);
        } catch {
          throw new Error("Set VITE_API_URL or VITE_API_BASE to a valid API URL before building.");
        }
        const local = ["localhost", "127.0.0.1", "[::1]"].includes(
          url.hostname,
        );
        if (
          url.username ||
          url.password ||
          url.search ||
          url.hash ||
          (url.protocol !== "https:" && !(local && url.protocol === "http:"))
        )
          throw new Error(
            "Use an HTTPS API URL without credentials or query parameters.",
          );
        apiOrigin = url.origin;
      },
      transformIndexHtml() {
        return apiOrigin ? [{ tag: "link", attrs: { rel: "preconnect", href: apiOrigin, crossorigin: "" }, injectTo: "head-prepend" }] : [];
      },
    },
  ],
});
