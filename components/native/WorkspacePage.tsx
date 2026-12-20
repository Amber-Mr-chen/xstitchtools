'use client'
import {useState} from 'react'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {Field,Fields,Container,Section} from '../Layout'
import {matchThread} from '@/lib/chart'
import {Library} from './Patterns'
import type {NativeRouteProps} from './registry'

function Tools(){
 const [values,set]=useState(['140','112','14','3'])
 const [w,h,count,margin]=values.map(Number)
 const valid=[w,h,count].every(Number.isInteger)&&w>0&&w<=10000&&h>0&&h<=10000&&count>=6&&count<=40&&values[3]!==''&&Number.isFinite(margin)&&margin>=0&&margin<=100
 function size(extra:number){
  const pair=(scale:number)=>[w,h].map(n=>Number(((n/count+2*extra)*scale).toFixed(2))).join(' × ')
  return `${pair(1)} in (${pair(2.54)} cm)`
 }
 const [color,pick]=useState('#a11242')
 const thread=matchThread(color.slice(1).match(/../g)!.map(v=>parseInt(v,16)))
 return <><Section title="Fabric size calculator">
 <p>For Aida with one stitch per square. Allow extra fabric on every side for framing.</p>
 <Fields columns={2}>{['Width (stitches)','Height (stitches)','Fabric count (stitches per inch)','Margin per side (inches)'].map((label,i)=><Field key={label} label={label} htmlFor={'size'+i}><input id={'size'+i} type="number" step={i===3?'any':1} min={[1,1,6,0][i]} max={[10000,10000,40,100][i]} value={values[i]} onChange={e=>set(values.map((v,k)=>k===i?e.target.value:v))}/></Field>)}</Fields>
 <div aria-live="polite">{valid?<><p>Stitched area: {size(0)}</p><p><strong>Cut fabric: {size(margin)}</strong></p><p>Round up before cutting. The maker sets height from the photo.{(w<10||w>160)&&' Only the count transfers outside 10–160 stitches wide.'}</p><a className="ss-primary" href={`/?ct=${count}&w=${w}#maker`}>{w>=10&&w<=160?'Use width and count':'Use fabric count'} in Pattern Maker</a></>:<p>Enter whole stitch dimensions from 1 to 10,000, a whole count from 6 to 40 and a margin from 0 to 100 inches.</p>}</div></Section>
 <Section title="DMC color match"><Field label="Pick a color" htmlFor="rgb"><input id="rgb" type="color" value={color} onChange={e=>pick(e.target.value)}/></Field><p aria-live="polite">{color} → <span style={{background:thread.hex}} aria-hidden="true">&nbsp;&nbsp;&nbsp;</span> <strong>DMC {thread.code} · {thread.name}</strong> ({thread.hex})</p><p>Closest estimate in the maker’s thread palette. Check real floss in daylight. <a href="/#maker">Compare two palettes from a photo</a>.</p></Section>
 <Section title="Pet portraits and isolated stitches"><p>Start with a pet photo or try the cat example. Compare isolated stitch counts, then edit the grid to replace stray colors while keeping eye highlights.</p><a href="/#maker">Open Pattern Maker</a></Section></>
}
export default function WorkspacePage({config,route,content}:NativeRouteProps){return <><SiteHeader config={config} route={route}/><main id="main"><Container><h1>{content.h1}</h1>{route.path==='/tools/'?<Tools/>:<Library/>}</Container></main><SiteFooter config={config}/></>}
