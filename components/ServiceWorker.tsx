"use client";

import { useEffect } from "react";

/**
 * Registers the offline cache. It is skipped in development, where a cached
 * page would hide the newest code.
 */
export default function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    void navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.warn("The offline cache could not start.", error);
    });
  }, []);

  return null;
}
