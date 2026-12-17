import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><App /></React.StrictMode>
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

// Native polish when running inside Capacitor (no-op on web/PWA)
import("@capacitor/core").then(async ({ Capacitor }) => {
  if (!Capacitor.isNativePlatform()) return;
  const [{ StatusBar, Style }, { SplashScreen }] = await Promise.all([
    import("@capacitor/status-bar"), import("@capacitor/splash-screen"),
  ]);
  StatusBar.setStyle({ style: Style.Default }).catch(() => {});
  SplashScreen.hide().catch(() => {});
}).catch(() => {});
