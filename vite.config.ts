import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Relative base so the same build works on GitHub Pages (any subpath),
// as a PWA, and inside Capacitor.
export default defineConfig({
  base: "./",
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, ".") } },
  build: { chunkSizeWarningLimit: 20000 },
});
