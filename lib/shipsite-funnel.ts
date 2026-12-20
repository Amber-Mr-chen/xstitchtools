"use client";

export const eventAliases: Readonly<Record<string, string>> = Object.freeze({
  paywall: "paywall_shown",
  checkout: "cta_click",
});

type Props = Record<string, string | number | boolean>;
type Reporter = (name: string, props: Props) => void;

export function installShipsiteFunnel(track: Reporter, mayReport: () => boolean = () => true): unknown {
  if (typeof window === "undefined" || typeof document === "undefined") return undefined;
  const w = window as Window & { __shipsiteFunnel?: boolean };
  if (w.__shipsiteFunnel) return undefined;
  w.__shipsiteFunnel = true;
  const shown = new WeakSet<Element>();
  const reportPaywalls = () => {
    if (!mayReport()) return;
    document.querySelectorAll<HTMLElement>("[data-shipsite-paywall]").forEach((node) => {
      if (shown.has(node)) return;
      shown.add(node);
      const moment = node.dataset.shipsiteMoment || node.dataset.moment || "result";
      const offer = node.dataset.shipsiteOffer || "";
      const variant = node.dataset.variant || "";
      track("paywall_shown", { moment, ...(offer ? { offer } : {}), ...(variant ? { variant } : {}) });
    });
  };
  reportPaywalls();
  new MutationObserver(reportPaywalls).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("click", (event) => {
    if (!mayReport()) return;
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-shipsite-cta]") : null;
    if (!target) return;
    const product = target.dataset.product || "";
    const moment = target.dataset.shipsiteMoment || target.dataset.moment || "page";
    const offer = target.dataset.shipsiteOffer || "";
    track("cta_click", { moment, ...(product ? { product } : {}), ...(offer ? { offer } : {}) });
  }, true);
  return undefined;
}
