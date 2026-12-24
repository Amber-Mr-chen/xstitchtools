"use client";
import {useEffect, useState} from 'react';
import config from '@/lib/site-config.json';

import Measurement, {sendSuccess} from './Measurement';
import {allowMeasurement, privacySignal} from '@/lib/shipsite-events';

const legacyKey = 'xstitch.analytics.v1';
const previousKey = 'xstitch.analytics.v2';
const key = 'xstitch.analytics.v3';
const ga4 = config.analyticsTags?.ga4;
const production = process.env.NEXT_PUBLIC_BUILD_ENV === 'production';
type Choice = 'accepted' | 'rejected';
let started = false;
let active = false;

function read(): Choice | null {
  try {
    const value = localStorage.getItem(key);
    // Older consent did not cover replay. Continue honoring explicit refusals.
    if (!value && [previousKey, legacyKey].some(k => localStorage.getItem(k) === 'rejected')) return 'rejected';
    return value === 'accepted' || value === 'rejected' ? value : null;
  } catch { return null; }
}

function revoke() {
  try { localStorage.removeItem('_cltk'); } catch { /* Storage unavailable. */ }
  try { sessionStorage.removeItem('_cltk'); } catch { /* Storage unavailable. */ }
  void fetch('/api/_site/analytics-revoke', {method:'POST', credentials:'same-origin', referrerPolicy:'origin'})
    .catch(() => undefined).finally(() => location.reload());
}

export type PatternSource = 'sample' | 'upload';
export function successEvent(name: 'pattern_generated' | 'pdf_download', source?: PatternSource) {
  if (!active || !production || (source !== 'sample' && source !== 'upload')) return;
  try {
    sendSuccess(name, source);
  } catch { /* Measurement must never interrupt a download. */ }
}

export default function Analytics() {
  const [choice, setChoice] = useState<Choice | null>(null);
  const [atTop, setAtTop] = useState(true);
  const [open, setOpen] = useState(false);
  function apply(next: Choice | null) {
    setChoice(next);
    setOpen(false);
    const agreed = next === 'accepted' && !privacySignal();
    allowMeasurement(agreed);
    active = production && agreed;
    if (ga4) Object.assign(window, {['ga-disable-' + ga4]: !active});
    if (active) started = true;
    else if (started) { started = false; revoke(); }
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
    const needsReload = choice === 'accepted' && next === 'rejected' && !started;
    apply(next);
    if (needsReload) revoke();
  }
  return <>
    <Measurement enabled={choice === 'accepted'} />
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>Analytics settings</button>
    {open && <section aria-label="Optional analytics" className="analytics-choice" data-intro={!choice && atTop}>
      <div><strong>Optional analytics{choice ? ` · ${choice}` : ''}</strong> · Allow Plausible and Google Analytics 4 to count public page visits, patterns generated and PDF downloads (sample or upload)? No session replay or form data. Separate first-party counts do not link visits. Change anytime in the footer. <a href="/cookies/">Cookie policy</a>
      {!production && <small>Preview only. No vendor tracking.</small>}</div>
      <div className="brushes">
        <button type="button" onClick={() => choose('accepted')}>Accept analytics</button>
        <button type="button" onClick={() => choose('rejected')}>Reject analytics</button>
      </div>
    </section>}
  </>;
}
