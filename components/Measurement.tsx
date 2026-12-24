'use client';
import {useEffect} from 'react';
import {usePathname} from 'next/navigation';
import config from '@/lib/site-config.json';
import {privacySignal} from '@/lib/shipsite-events';
import mode, {firstPartyOnly} from '@/lib/shipsite-measure-mode';

const pages = new Map([['/', 'home'], ['/pricing/', 'pricing'], ['/about/', 'about'], ['/privacy/', 'privacy'], ['/cookies/', 'cookies'], ['/terms/', 'terms'], ['/refund/', 'refund']]);
type Success = 'pattern_generated' | 'pdf_download';
let lastView = '';
let client = '';
let session = '';

// No vendor code executes on the site. Build both wire formats from constants,
// never from the DOM, a generic event payload or the current URL.
function post(url: string, body: string) {
  void fetch(url, {method:'POST', body, mode:'cors', credentials:'omit',
    redirect:'error', referrerPolicy:'no-referrer', keepalive:true}).catch(() => undefined);
}
function send(name: Success | 'page_view', source?: 'sample' | 'upload') {
  if (process.env.NEXT_PUBLIC_BUILD_ENV !== 'production' || mode === 'none' || firstPartyOnly || privacySignal()) return;
  if (localStorage.getItem('xstitch.analytics.v3') !== 'accepted') return;
  const path = location.pathname;
  const category = pages.get(path);
  if (!category || new URLSearchParams(location.search).has('pattern')) return;
  if (name === 'page_view') {
    if (lastView === category) return;
    lastView = category;
  } else if (category !== 'home' || (name !== 'pattern_generated' && name !== 'pdf_download') || (source !== 'sample' && source !== 'upload')) return;
  const {ga4, plausible} = config.analyticsTags;
  const page = 'https://xstitchtools.online' + path;
  if (plausible?.domain && plausible.src) {
    post(new URL('/api/event', plausible.src).href, JSON.stringify({n:name === 'page_view' ? 'pageview' : name, u:page, d:plausible.domain, r:null, p:source ? {source} : {}}));
  }
  if (ga4) {
    session ||= String(Math.floor(Date.now()/1000));
    client ||= `${crypto.getRandomValues(new Uint32Array(1))[0]}.${session}`;
    const params = new URLSearchParams({v:'2',tid:ga4,cid:client,sid:session,dl:page,dt:category,en:name,npa:'1'});
    if (source) params.set('ep.source',source);
    post('https://www.google-analytics.com/g/collect?' + params, '');
  }
}
export function sendSuccess(name: Success, source: 'sample' | 'upload') { send(name, source); }
export default function Measurement({enabled}: {enabled:boolean}) {
  const path = usePathname();
  useEffect(() => {
    if (!enabled || !pages.has(path)) { lastView = ''; client = ''; session = ''; return; }
    try { send('page_view'); } catch { /* Storage unavailable: fail closed. */ }
  }, [enabled,path]);
  return null;
}
