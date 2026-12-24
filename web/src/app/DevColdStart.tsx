"use client";

import { useEffect } from "react";

// Automatically reloads once when the Next.js 14 dev-mode webpack factory race
// condition shows the error overlay on first cold server start. CSR succeeds so
// this component mounts, finds the overlay, and reloads into a clean second load.
export default function DevColdStart() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;

    const K = "__nxColdReload";
    if (sessionStorage.getItem(K)) {
      sessionStorage.removeItem(K);
      return;
    }

    const check = () => {
      const portal = document.querySelector("nextjs-portal") as Element & {
        shadowRoot: ShadowRoot | null;
      };
      if (!portal?.shadowRoot) return false;
      const text = portal.shadowRoot.textContent ?? "";
      if (text.includes("Cannot read properties of undefined (reading 'call')")) {
        sessionStorage.setItem(K, "1");
        location.reload();
        return true;
      }
      return false;
    };

    if (!check()) {
      const t = setTimeout(check, 400);
      return () => clearTimeout(t);
    }
  }, []);

  return null;
}
