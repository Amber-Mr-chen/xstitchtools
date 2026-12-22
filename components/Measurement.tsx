'use client';
import {useEffect} from 'react';
import siteConfig from '@/lib/site-config.json';
import {privacySignal} from '@/lib/shipsite-events';

type Tags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: {src: string; domain: string};
};
type Queue = ((...args: unknown[]) => void) & {q?: IArguments[]};
const publicPages = new Set(['/', '/about/', '/privacy/', '/cookies/', '/terms/', '/refund/']);
let loaded = false;

export default function Measurement({enabled}: {enabled: boolean}) {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== 'production' || !enabled || loaded || privacySignal()) return;
    const path = location.pathname;
    if (!publicPages.has(path) || location.href !== location.origin + path || document.referrer) return;
    const {ga4, clarity, gtm, cloudflare, plausible}: Tags = siteConfig.analyticsTags ?? {};
    const w = window as Window & {dataLayer?: unknown[]; gtag?: Queue; clarity?: Queue};
    loaded = true;
    const policy = document.createElement('meta');
    policy.name = 'referrer';
    policy.content = 'no-referrer';
    document.head.append(policy);
    function load(src: string, attributes: Record<string, string> = {}) {
      const script = document.createElement('script');
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      for (const [name, value] of Object.entries(attributes)) script.setAttribute(name, value);
      script.src = src;
      document.head.appendChild(script);
    }
    if (ga4 || gtm) w.dataLayer ||= [];
    if (ga4) {
      w.gtag = function () { w.dataLayer!.push(arguments); };
      w.gtag('consent','default',{analytics_storage:'granted', ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied'});
      w.gtag('js', new Date());
      w.gtag('config', ga4, {page_location: location.origin + location.pathname, page_referrer:'', allow_google_signals:false, allow_ad_personalization_signals:false});
      load('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ga4));
    }
    if (clarity) {
      w.clarity ||= function () { (w.clarity!.q ||= []).push(arguments); };
      load('https://www.clarity.ms/tag/' + encodeURIComponent(clarity));
    }
    if (gtm) {
      w.dataLayer!.push({'gtm.start': Date.now(), event: 'gtm.js'});
      load('https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(gtm));
    }
    if (cloudflare) load('https://static.cloudflareinsights.com/beacon.min.js', {'data-cf-beacon': JSON.stringify({token: cloudflare})});
    if (plausible?.src && plausible.domain) {
      try {
        if (new URL(plausible.src).protocol === 'https:') load(plausible.src, {'data-domain': plausible.domain});
      } catch { /* Skip invalid configuration. */ }
    }
  }, [enabled]);
  return null;
}
