// In development the web app runs on port 5173 and forwards /api calls to the
// server on port 8484. In production the server delivers the built files itself.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { "/api": "http://127.0.0.1:8484" },
  },
});
