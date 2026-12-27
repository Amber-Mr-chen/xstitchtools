'use client'
import {rich} from './PageParts'
import {useState} from 'react'
import {SiteHeader,SiteFooter,ContactEmail} from '../site/SiteChrome'
import {uiStringsFor} from '../../lib/ui-strings'
import type {NativeRouteProps} from './registry'
export default function ContactPage({config,content,route}:NativeRouteProps){
const ui=uiStringsFor(config.language),[state,set]=useState('')
return <><SiteHeader config={config} route={route}/><main id="main" className="contact"><h1>{content.h1}</h1><p>{rich(content.heroText)}</p><ContactEmail/><div className="support"><form data-shipsite-contact onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;set(ui.sending);try{const res=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});if(!(await res.json()).ok)throw Error();set(ui.sent);form.reset()}catch{set(ui.failed)}}}><label>{ui.email}<input type="email" name="email" required/></label><label>{ui.message}<textarea name="message" required maxLength={6000}/></label><button className="ss-primary" disabled={state===ui.sending}>{ui.send}</button><p data-shipsite-status role="status" aria-live="polite">{state}</p></form><aside>{content.sections.map(section=><section id={section.id} key={section.id}><h2>{section.title}</h2><p>{rich(section.body)}</p></section>)}<a href="/#tool">Back to Pattern Maker</a></aside></div></main><SiteFooter config={config}/></>}
