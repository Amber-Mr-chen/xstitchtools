"use client";
import {useEffect, useState} from 'react';
import config from '@/lib/site-config.json';

import Measurement from './Measurement';

const legacyKey = 'xstitch.analytics.v1';
const key = 'xstitch.analytics.v2';
const ga4 = config.analyticsTags?.ga4;
const production = process.env.NEXT_PUBLIC_BUILD_ENV === 'production';
type Choice = 'accepted' | 'rejected';
let started = false;
let active = false;

function read(): Choice | null {
  try {
    const value = localStorage.getItem(key);
    // Older consent did not cover replay. Continue honoring explicit refusals.
    if (!value && localStorage.getItem(legacyKey) === 'rejected') return 'rejected';
    return value === 'accepted' || value === 'rejected' ? value : null;
  } catch { return null; }
}

function revoke() {
  void fetch('/api/_site/analytics-revoke', {method:'POST', credentials:'same-origin'})
    .catch(() => undefined).finally(() => location.reload());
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
    active = production && next === 'accepted';
    if (ga4) Object.assign(window, {['ga-disable-' + ga4]: !active});
    if (active) started = true;
    else if (started) revoke();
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
    <Measurement enabled={choice === 'accepted'} />
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>Analytics settings</button>
    {open && <section aria-label="Optional analytics" className="analytics-choice" data-intro={!choice && atTop}>
      <div><strong>Optional analytics{choice ? ` · ${choice}` : ''}</strong> · Allow Plausible, Google Analytics 4 and Microsoft Clarity to use cookies, measure visits, patterns and PDF downloads, and record masked session replays? Change anytime in the footer. <a href="/cookies/">Cookie policy</a>
      {!production && <small>Preview only. No vendor tracking.</small>}</div>
      <div className="brushes">
        <button type="button" onClick={() => choose('accepted')}>Accept analytics</button>
        <button type="button" onClick={() => choose('rejected')}>Reject analytics</button>
      </div>
    </section>}
  </>;
}
