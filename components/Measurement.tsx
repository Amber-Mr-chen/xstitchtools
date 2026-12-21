"use client";
import {useEffect} from 'react';
import siteConfig from '@/lib/site-config.json';

type Tags = {
  ga4?: string; clarity?: string; gtm?: string; cloudflare?: string;
  plausible?: {src: string; domain: string};
};
type Command = (...args: unknown[]) => void;
let loaded = false;

export default function Measurement({enabled}: {enabled: boolean}) {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== 'production' || !enabled || loaded) return;
    const tags: Tags | undefined = siteConfig.analyticsTags;
    if (!tags) return;
    loaded = true;
    const {ga4, clarity, gtm, cloudflare, plausible} = tags;
    const w = window as unknown as Window & {
      dataLayer: unknown[]; gtag: Command; clarity: Command & {q?: unknown[]};
    };
    function load(src: string, domain?: string, token?: string) {
      const script = document.createElement('script');
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      if (domain) script.setAttribute('data-domain', domain);
      if (token) script.setAttribute('data-cf-beacon', JSON.stringify({token}));
      script.src = src;
      document.head.appendChild(script);
    }
    if (ga4 || gtm) w.dataLayer ||= [];
    if (ga4) {
      w.gtag = function () { w.dataLayer.push(arguments); };
      w.gtag('js', new Date());
      w.gtag('config', ga4, {
        page_location: location.origin + location.pathname, page_referrer: '',
        allow_google_signals: false, allow_ad_personalization_signals: false,
        allow_enhanced_conversions: false
      });
      load('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ga4));
    }
    if (clarity) {
      w.clarity ||= function () { (w.clarity.q ||= []).push(arguments); };
      load('https://www.clarity.ms/tag/' + encodeURIComponent(clarity));
    }
    if (gtm) {
      w.dataLayer.push({'gtm.start': Date.now(), event: 'gtm.js'});
      load('https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(gtm));
    }
    if (cloudflare) load('https://static.cloudflareinsights.com/beacon.min.js', undefined, cloudflare);
    if (plausible?.domain) {
      try {
        if (new URL(plausible.src).protocol === 'https:') load(plausible.src, plausible.domain);
      } catch { /* Ignore a malformed script URL. */ }
    }
  }, [enabled]);
  return null;
}
