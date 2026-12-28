"use client";

import { useEffect } from "react";
import { mayReport } from "./shipsite-events";

// Static production fallbacks keep public measurement independent of settings
// or database availability. The generated site config is not modified here.
export const analyticsTags = {
  ga4: "G-JY2NYL9JEX",
  gtm: "G-JY2NYL9JEX",
  clarity: "zw1lovhb1t",
  plausible: {
    src: "https://plausible.shipsolo.io/js/script.js",
    domain: "xstitchtools.online",
  },
} as const;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[][] };
    __shipsiteProductionAnalytics?: boolean;
    __shipsiteGa4Initialized?: boolean;
    __shipsiteClarityInitialized?: boolean;
  }
}

function isProductionHost(): boolean {
  return typeof window !== "undefined" && window.location.hostname === "xstitchtools.online";
}

function hasScript(predicate: (script: HTMLScriptElement) => boolean): boolean {
  return Array.from(document.scripts).some(predicate);
}

function appendScript(src: string, configure?: (script: HTMLScriptElement) => void): void {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  configure?.(script);
  document.head.appendChild(script);
}

function loadGa4(): void {
  const src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(analyticsTags.gtm)}`;

  if (!window.gtag) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = (...args: unknown[]) => {
      window.dataLayer!.push(args);
    };
  }

  if (!window.__shipsiteGa4Initialized) {
    window.__shipsiteGa4Initialized = true;
    window.gtag("js", new Date());
    window.gtag("config", analyticsTags.ga4);
  }

  if (!hasScript((script) => script.src === src || script.src.startsWith("https://www.googletagmanager.com/gtag/js"))) {
    appendScript(src);
  }
}

function loadPlausible(): void {
  const src = analyticsTags.plausible.src;
  if (hasScript((script) => script.src === src || script.src.startsWith("https://plausible.shipsolo.io/js/script.js"))) return;
  appendScript(src, (script) => {
    script.dataset.domain = analyticsTags.plausible.domain;
  });
}

function loadClarity(): void {
  const src = `https://www.clarity.ms/tag/${analyticsTags.clarity}`;
  if (hasScript((script) => script.src === src || script.src.startsWith("https://www.clarity.ms/tag/"))) return;

  if (!window.clarity) {
    const queue: unknown[][] = [];
    const clarity: NonNullable<Window["clarity"]> = (...args: unknown[]) => {
      queue.push(args);
    };
    clarity.q = queue;
    window.clarity = clarity;
  }
  window.__shipsiteClarityInitialized = true;
  appendScript(src);
}

function loadProductionAnalytics(): void {
  if (!isProductionHost() || !mayReport() || window.__shipsiteProductionAnalytics) return;
  window.__shipsiteProductionAnalytics = true;
  loadGa4();
  loadPlausible();
  loadClarity();
}

export default function ProductionAnalyticsTags(): null {
  useEffect(() => {
    loadProductionAnalytics();
    const onConsent = () => loadProductionAnalytics();
    window.addEventListener("shipsite:analytics-consent", onConsent);
    return () => window.removeEventListener("shipsite:analytics-consent", onConsent);
  }, []);
  return null;
}
