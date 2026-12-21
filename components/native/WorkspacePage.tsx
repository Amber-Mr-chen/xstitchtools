'use client'
import {readFabric,validField,limits,cutSize,makerHref} from '@/lib/fabric'
import {useEffect,useState} from 'react'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {Field,Fields,Container,Section} from '../Layout'
import {matchThread} from '@/lib/chart'
import {Library} from './Patterns'
import type {NativeRouteProps} from './registry'

type FabricInput=ReturnType<typeof readFabric>
const labels=['Width (stitches)','Height (stitches)','Fabric count (stitches per inch)','Margin per side (inches)']

function Calculator({initial}:{initial:FabricInput}){
 const [stitches,setStitches]=useState<string>()
 useEffect(()=>{const params=new URLSearchParams(location.search).getAll('stitches');if(params.length)setStitches(params.length===1?params[0]:'')},[])
 const [values,set]=useState<readonly string[]>(initial.values)
 const [w,h,count,margin]=values.map(Number)
 const edited=values.some((v,i)=>v!==initial.values[i])
 const valid=values.every(validField)
 function size(cut:boolean){
  const pair=(cm:boolean)=>[w,h].map(n=>cut ? cutSize(n,count,values[3],cm) : Number((n/count*(cm?2.54:1)).toFixed(2))).join(' × ')
  return `${pair(false)} in (${pair(true)} cm)`
 }
 return <>
 {initial.source==='invalid' ? <p role="alert">Incomplete or invalid pattern link. Reopen the calculator from your chart or enter all three values manually.</p> :
 <p><strong>{initial.source==='pattern'?'From your pattern':'Example'}</strong>: {initial.values[0]} × {initial.values[1]} stitches on {initial.values[2]} ct Aida.
 {edited&&<> Edited manually. <button className="sample" onClick={()=>set(initial.values)}>Restore {initial.source} values</button></>}</p>}
 <Fields columns={2}>{labels.map((label,i)=>{
  const [min,max]=limits[i],invalid=!validField(values[i],i)
  return <Field key={label} label={label} htmlFor={'size'+i}>
   <input id={'size'+i} type="number" step={i===3?'any':1} min={min} max={max} required aria-invalid={invalid} aria-describedby={invalid?'hint'+i:undefined} value={values[i]} onChange={e=>set(values.map((v,k)=>k===i?e.target.value:v))}/>
   {invalid&&<small id={'hint'+i}>Enter {i===3?'a number':'a whole number'} from {min} to {max}.</small>}
  </Field>
 })}</Fields>
 <div aria-live="polite">{valid&&<>
  <p>Stitched area: {size(false)}</p>
  <p><strong>Cut fabric: {size(true)}</strong></p>
  <p>Includes {margin} in on each side. Cut dimensions round up to the next hundredth when needed.</p>
  <h3>Thread estimate</h3>
  <label>Full stitches (exclude blank squares) <input type="number" min={1} max={Number(values[0])*Number(values[1])} value={stitches??String(Number(values[0])*Number(values[1]))} onChange={e=>setStitches(e.target.value)}/></label>
  <button className="sample" onClick={()=>setStitches(undefined)}>Use full grid</button>
  {(()=>{
   const max=Number(values[0])*Number(values[1]),n=Number(stitches??max)
   if(stitches!==undefined&&(!/^\d+$/.test(stitches)||n<1||n>max))return <p role="alert">Check the stitch count. Enter a whole number from 1 to {max}.</p>
   const metres=n*(2*Math.SQRT2+2)*0.0254/Number(values[2])*2*1.2/6
   return <p>About {metres.toFixed(2)} m of six-strand floss ({Math.ceil(metres/8)} × 8 m skeins across all colors). Assumes two strands, two diagonals and two short back runs per cross, plus 20% extra. Allow more for long jumps and round up separately for each color.</p>
  })()}
  <p>The maker sets height from the photo.{(w<10||w>160)&&' Only the count transfers outside 10–160 stitches wide.'}</p>
  <a className="ss-primary" href={makerHref(w,count)}>{w>=10&&w<=160?'Use width and count':'Use fabric count'} in Pattern Maker</a>
 </>}</div></>
}

function Tools(){
 const [initial,load]=useState<FabricInput>()
 useEffect(()=>{load(readFabric(location.search))},[])
 const [color,pick]=useState('#a11242')
 const thread=matchThread(color.slice(1).match(/../g)!.map(v=>parseInt(v,16)))
 return <><Section title="Fabric size calculator">
 <p>For Aida with one stitch per square. Allow extra fabric on every side for framing.</p>
 {initial?<Calculator initial={initial}/>:<p>Reading dimensions…</p>}</Section>
 <Section title="DMC color match"><Field label="Pick a color" htmlFor="rgb"><input id="rgb" type="color" value={color} onChange={e=>pick(e.target.value)}/></Field><p aria-live="polite">{color} → <span style={{background:thread.hex}} aria-hidden="true">&nbsp;&nbsp;&nbsp;</span> <strong>DMC {thread.code} · {thread.name}</strong> ({thread.hex})</p><p>Closest estimate in the maker’s thread palette. Check real floss in daylight. <a href="/#maker">Compare two palettes from a photo</a>.</p></Section>
 <Section title="Pet portraits and isolated stitches"><p>Start with a pet photo or try the cat example. Compare isolated stitch counts, then edit the grid to replace stray colors while keeping eye highlights.</p><a href="/#maker">Open Pattern Maker</a></Section></>
}
export default function WorkspacePage({config,route,content}:NativeRouteProps){return <><SiteHeader config={config} route={route}/><main id="main"><Container>{route.path==='/tools/'?<><h1>{content.h1}</h1><Tools/></>:<><div className="ss-lines"><h1 className="ss-feature">{content.h1}</h1></div><Library/></>}</Container></main><SiteFooter config={config}/></>}
