'use client';
import {useEffect} from 'react';
import siteConfig from '@/lib/site-config.json';
import {privacySignal} from '@/lib/shipsite-events';

const publicPages = new Set(['/about/', '/privacy/', '/cookies/', '/terms/', '/refund/']);
let loaded = false;

// No replay: a general statistics preference cannot authorize recording.
export default function Measurement({enabled}: {enabled: boolean}) {
  useEffect(() => {
    if (!enabled || loaded || process.env.NEXT_PUBLIC_BUILD_ENV !== 'production' || privacySignal()) return;
    const path = location.pathname;
    if (!publicPages.has(path) || location.href !== location.origin + path || document.referrer ||
        document.querySelector('form,input,textarea,canvas,[contenteditable=true]')) return;
    const {ga4, plausible} = siteConfig.analyticsTags;
    if (location.protocol !== 'https:' || location.hostname !== plausible.domain) return;
    loaded = true;
    const policy = document.createElement('meta');
    policy.name = 'referrer';
    policy.content = 'no-referrer';
    document.head.append(policy);
    function load(src: string, domain?: string) {
      const script = document.createElement('script');
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      if (domain) script.dataset.domain = domain;
      script.src = src;
      document.head.append(script);
    }
    if (ga4) {
      const dataLayer: IArguments[] = [];
      function gtag(..._args: unknown[]) { dataLayer.push(arguments); }
      Object.assign(window, {dataLayer, gtag});
      gtag('consent','default',{analytics_storage:'granted', ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied'});
      gtag('js', new Date());
      gtag('config', ga4, {page_location: location.origin + path, page_referrer:'', allow_google_signals:false, allow_ad_personalization_signals:false});
      load('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ga4));
    }
    if (new URL(plausible.src).protocol === 'https:') load(plausible.src, plausible.domain);
  }, [enabled]);
  return null;
}
