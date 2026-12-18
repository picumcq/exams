import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import { trackVisit } from "./analytics";
trackVisit();

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><App /></React.StrictMode>
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  // When a new service worker takes over, reload once so the update shows immediately.
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading || !hadController) return;
    reloading = true;
    window.location.reload();
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js", { updateViaCache: "none" })
      .then((reg) => reg.update())
      .catch(() => {});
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
