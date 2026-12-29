// In development the web app runs on port 5173 and forwards /api calls to the
// server on port 8484. In production the server delivers the built files itself.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";

// Numéro de version de la page, inscrit au moment de la construction.
const version = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: {
    proxy: { "/api": "http://127.0.0.1:8484", "^/arbres/[a-z0-9-]+/api": "http://127.0.0.1:8484" },
  },
});
