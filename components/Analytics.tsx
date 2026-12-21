"use client";
import {useEffect, useState} from 'react';
import config from '@/lib/site-config.json';

const key = 'xstitch.analytics.v1';
const {ga4, plausible} = config.analyticsTags;
const production = process.env.NEXT_PUBLIC_BUILD_ENV === 'production';
type Choice = 'accepted' | 'rejected';
let started = false;
let active = false;

function read(): Choice | null {
  try {
    const value = localStorage.getItem(key);
    return value === 'accepted' || value === 'rejected' ? value : null;
  } catch { return null; }
}

function revoke() {
  void fetch('/api/_site/analytics-revoke', {method:'POST', credentials:'same-origin'})
    .catch(() => undefined).finally(() => location.reload());
}

function load(src: string, domain?: string) {
  const script = document.createElement('script');
  script.async = true;
  script.referrerPolicy = 'no-referrer';
  if (domain) script.dataset.domain = domain;
  script.src = src;
  document.head.appendChild(script);
}

function activate() {
  if (!production || started) return;
  started = active = true;
  Object.assign(window, {['ga-disable-' + ga4]: false});
  // Clarity remains off: strict masking and route isolation aren't guaranteed.
  const w = window as Window & {dataLayer?: unknown[], gtag?: (...args: unknown[]) => void};
  const queue = w.dataLayer ||= [];
  w.gtag = function () { if (active) queue.push(arguments); };
  w.gtag('js', new Date());
  w.gtag('config', ga4, {
    page_location: location.origin + location.pathname, page_referrer: '',
    allow_google_signals: false, allow_ad_personalization_signals: false,
    allow_enhanced_conversions: false
  });
  load('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ga4));
  load(plausible.src, plausible.domain);
}

export type PatternSource = 'sample' | 'upload';
export function successEvent(name: 'pattern_generated' | 'pdf_download', source?: PatternSource) {
  if (!active || !production || (source !== 'sample' && source !== 'upload')) return;
  try {
    (window as Window & {gtag?: (...args: unknown[]) => void}).gtag?.('event', name, {pattern_source: source});
  } catch { /* Measurement must never interrupt a download. */ }
}

export default function Analytics() {
  const [choice, setChoice] = useState<Choice | null>(null);
  const [atTop, setAtTop] = useState(true);
  const [open, setOpen] = useState(false);
  function apply(next: Choice | null) {
    setChoice(next);
    setOpen(!next);
    if (next === 'accepted') activate();
    else {
      active = false;
      Object.assign(window, {['ga-disable-' + ga4]: true});
      if (started) revoke();
    }
  }
  useEffect(() => {
    function sync() { apply(read()); }
    function storage(event: StorageEvent) { if (!event.key || event.key === key) sync(); }
    function scroll() { setAtTop(window.scrollY < 16); }
    scroll();
    window.addEventListener('scroll', scroll, {passive:true});
    sync();
    window.addEventListener('storage', storage);
    window.addEventListener('pageshow', sync);
    return () => {
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('storage', storage);
      window.removeEventListener('pageshow', sync);
    };
  }, []);
  function choose(next: Choice) {
    try { localStorage.setItem(key, next); } catch { /* This page only. */ }
    apply(next);
    if (choice === 'accepted' && next === 'rejected' && !started) revoke();
  }
  return <>
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>Analytics settings</button>
    {open && <section aria-label="Optional analytics" className="analytics-choice" data-intro={!choice && atTop}>
      <div><strong>Optional analytics{choice ? ` · ${choice}` : ''}</strong> · Allow Plausible and Google Analytics 4 cookies to measure visits, patterns and PDF downloads? Change anytime in the footer. <a href="/cookies/">Cookie policy</a>
      {!production && <small>Preview only. No vendor tracking.</small>}</div>
      <div className="brushes">
        <button type="button" onClick={() => choose('accepted')}>Accept analytics</button>
        <button type="button" onClick={() => choose('rejected')}>Reject analytics</button>
      </div>
    </section>}
  </>;
}
