import { mountApp } from "./app/App";

const appRoot = document.getElementById("app");
if (!(appRoot instanceof HTMLElement)) {
  throw new Error('Could not find the required "#app" mount element.');
}

mountApp(appRoot);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/service-worker.js").catch((error) => {
      console.error("Could not register the offline service worker.", error);
    });
  });
}