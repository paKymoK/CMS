"use client";

import { useEffect } from "react";

/**
 * Pages cached while the CMS was up still point their images at the gateway. When such an image
 * fails to load, show the copy saved under public/fallback (see lib/cms/fallback.ts) instead.
 */
export function MediaFallback() {
  useEffect(() => {
    function swap(img: HTMLImageElement) {
      const url = new URL(img.currentSrc || img.src, window.location.href);
      // next/image asks the Next server for the picture; the CMS address is in its "url" parameter.
      const source = url.pathname === "/_next/image" ? url.searchParams.get("url") : url.href;
      if (!source) return;
      const { pathname } = new URL(source, window.location.href);
      // Saved copies start with /fallback/, so one that is missing too is not retried.
      if (!pathname.startsWith("/media-service/")) return;
      img.removeAttribute("srcset");
      img.src = `/fallback${pathname}`;
    }

    // Image errors don't bubble, hence the capture phase.
    const onError = (e: Event) => {
      if (e.target instanceof HTMLImageElement) swap(e.target);
    };
    document.addEventListener("error", onError, true);
    // Images that failed before this component mounted.
    for (const img of document.images) if (img.complete && !img.naturalWidth) swap(img);
    return () => document.removeEventListener("error", onError, true);
  }, []);

  return null;
}
