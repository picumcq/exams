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
  // Update flow designed to never lose on-device data: user progress, answers
  // and sticky notes live in localStorage, which service-worker updates and
  // cache cleanups never touch. A new worker WAITS (no skipWaiting) until the
  // user taps "Update now"; only then does it take over and reload once.
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading || !hadController) return;
    reloading = true;
    window.location.reload();
  });

  function showUpdateBanner(reg: ServiceWorkerRegistration) {
    if (document.getElementById("sw-update-banner")) return;
    const bar = document.createElement("div");
    bar.id = "sw-update-banner";
    bar.style.cssText =
      "position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:9999;display:flex;align-items:center;gap:10px;background:#0f2a4a;color:#fff;padding:12px 14px;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.25);font:14px/1.4 system-ui,sans-serif";
    const text = document.createElement("span");
    text.textContent = "Updated questions are available.";
    text.style.flex = "1";
    const btn = document.createElement("button");
    btn.textContent = "Update now";
    btn.style.cssText =
      "background:#c9a227;color:#12233c;border:0;border-radius:10px;padding:8px 12px;font-weight:600;cursor:pointer";
    btn.onclick = () => {
      bar.remove();
      if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
    };
    const later = document.createElement("button");
    later.textContent = "Later";
    later.style.cssText =
      "background:transparent;color:#fff;border:1px solid rgba(255,255,255,.4);border-radius:10px;padding:8px 12px;cursor:pointer";
    later.onclick = () => bar.remove();
    bar.append(text, btn, later);
    document.body.appendChild(bar);
  }

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js", { updateViaCache: "none" })
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) showUpdateBanner(reg);
        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              showUpdateBanner(reg);
            }
          });
        });
        const check = () => {
          reg.update().catch(() => {});
          if (reg.waiting && navigator.serviceWorker.controller) showUpdateBanner(reg);
        };
        check();
        // Re-check whenever the app returns to the foreground, so an installed
        // app that is resumed (not cold-started) still discovers updates.
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") check();
        });
        window.addEventListener("focus", check);
        window.setInterval(check, 30 * 60 * 1000);
      })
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
