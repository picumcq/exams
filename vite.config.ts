import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Relative base so the same build works on GitHub Pages (any subpath),
// as a PWA, and inside Capacitor.
const buildDate = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Riyadh" });

export default defineConfig({
  base: "./",
  define: { __BUILD_DATE__: JSON.stringify(buildDate) },
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, ".") } },
  build: { chunkSizeWarningLimit: 20000 },
});
