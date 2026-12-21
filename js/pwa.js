/**
 * Progressive Web App plumbing: install prompt lifecycle and display mode.
 * The service worker is registered by app.js; this module only tracks the
 * browser's install experience.
 */

let deferredPrompt = null;
let installed = false;
let initialized = false;

export function initInstallPrompt() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    document.dispatchEvent(new CustomEvent("kn:install-available"));
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installed = true;
    document.dispatchEvent(new CustomEvent("kn:installed"));
  });
}

// Start listening as soon as the PWA module loads so the browser's install
// event is not missed while the rest of the workspace initializes.
initInstallPrompt();

export function canInstall() {
  return Boolean(deferredPrompt) && !isStandalone();
}

export function isStandalone() {
  if (typeof window === "undefined") return false;
  const media = window.matchMedia && window.matchMedia("(display-mode: standalone)").matches;
  return Boolean(media || window.navigator.standalone === true || installed);
}

export async function promptInstall() {
  if (!deferredPrompt) return "unavailable";
  const promptEvent = deferredPrompt;
  deferredPrompt = null;
  try {
    promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    document.dispatchEvent(new CustomEvent("kn:install-available"));
    return choice?.outcome || "dismissed";
  } catch {
    return "unavailable";
  }
}

export async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return null;
  if (!window.isSecureContext && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") {
    return null;
  }
  try {
    const registration = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    return registration;
  } catch (error) {
    console.warn("Knowledge Nexus: service worker registration failed.", error);
    return null;
  }
}
