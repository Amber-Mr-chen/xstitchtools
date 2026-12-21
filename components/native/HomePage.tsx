"use client"
import {rich} from './PageParts'
import React,{useRef,useState} from 'react'
import type {NativeRouteProps} from './registry'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {Container,ToolFrame,Dropzone,PrimaryAction,Field,Fields,Faq,Section} from '../Layout'
import {compare,type Chart} from '@/lib/chart'
import {uiStringsFor} from '@/lib/ui-strings'
import {Comparison} from './Comparison'
export default function HomePage({config,content,route}:NativeRouteProps){
 const s=uiStringsFor('en'),input=useRef<HTMLInputElement>(null),options=useRef<HTMLDetailsElement>(null)
 const [file,setFile]=useState<File>(),[busy,setBusy]=useState(false),[over,setOver]=useState(false),[error,setError]=useState(false),[charts,setCharts]=useState<Chart[]>(),[revision,setRevision]=useState(0)
 const [settings,setSettings]=useState({width:'100',first:'12',second:'24',count:'14'})
 const [snapshot,setSnapshot]=useState<{file:File,settings:typeof settings}>()
 const matches=snapshot && file===snapshot.file && settings.width===snapshot.settings.width &&
   settings.first===snapshot.settings.first && settings.second===snapshot.settings.second &&
   settings.count===snapshot.settings.count
 function restore(){
   if(!snapshot||busy)return
   setFile(snapshot.file);setSettings(snapshot.settings);setError(false)
   if(input.current)input.current.value=''
 }
 const state=busy?'working':error?'error':charts?'success':'idle'
 function pick(f?:File){if(!f||busy)return;setFile(f);setError(false)}
 async function run(){if(busy)return;if(!file){input.current?.click();return}
 const values=Object.values(settings).map(Number),[width,a,b,ct]=values
 if(!values.every(Number.isInteger)||width<10||width>160||Math.min(a,b)<2||Math.max(a,b)>48||ct<6||ct>40){setError(true);options.current!.open=true;return}
 if(charts&&!confirm(s.replace))return
 setError(false);setBusy(true);const url=URL.createObjectURL(file)
 try{const img=new Image();img.src=url;await img.decode();await new Promise(r=>setTimeout(r,70));const result=compare(img,width,[a,b],240);setCharts(result);setSnapshot({file,settings});setRevision(v=>v+1);options.current!.open=false}
 catch{setError(true)}finally{URL.revokeObjectURL(url);setBusy(false)}}
 return <><SiteHeader config={config} route={route}/><main id="main"><Container><section id="tool" className="home-tool" data-capability="stitch-pair" data-operation="stitch-pair" data-state={state}><h1>{content.h1}</h1><ToolFrame id="maker" label={content.h1} state={state} error={error?'image_error':undefined} input={<div className="job"><div onDragOver={e=>{e.preventDefault();setOver(true)}} onDragLeave={()=>setOver(false)} onDrop={e=>{e.preventDefault();setOver(false);pick(e.dataTransfer.files[0])}}><Dropzone className="photo-drop" over={over} choose={s.choose} file={<input type="file" ref={input} data-tool-input="photo" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>pick(e.target.files?.[0])}/>}><strong>{file?.name||s.drop}</strong></Dropzone></div>
 {!file&&<button data-shipsite-example="photo" className="sample" onClick={async()=>{try{const res=await fetch('/images/chelsea.png');if(!res.ok)throw Error();pick(new File([await res.blob()],s.sampleFile+'.png',{type:'image/png'}))}catch{setError(true)}}}>{s.sample}</button>}{file?.name===s.sampleFile+".png"&&<small data-shipsite-example-credit><a href="https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea">{s.sampleCredit}</a></small>}
 <details ref={options}><summary>{s.more}</summary><Fields columns={2}>{(['width','first','second','count'] as const).map((k,i)=><Field key={k} label={s[k]} htmlFor={k}><input type="number" data-tool-input={k} id={k} min={[10,2,2,6][i]} max={[160,48,48,40][i]} value={settings[k]} onChange={e=>setSettings({...settings,[k]:e.target.value})}/></Field>)}</Fields></details>
 <PrimaryAction data-tool-primary="true" data-jtbd-action="stitch-pair" data-tool-run="stitch-pair" aria-disabled={!file||busy} aria-busy={busy} onClick={run}>{busy?s.busy:file?s.run:s.choose}</PrimaryAction>{error&&<p role="alert">{s.error}</p>}{!charts&&<small>{s.rights}</small>}</div>} result={charts&&snapshot?<Comparison key={revision} charts={charts} count={Number(snapshot.settings.count)} s={s}
   locked={busy||!matches} generating={busy} restore={restore}/>:undefined}/></section>
 {content.sections.map((section:any,index)=>{
 const last=index===content.sections.length-1
 return <React.Fragment key={section.id}>
 {last&&content.faq?.length?<Section id="faq" title={s.questions}><Faq items={content.faq.map(f=>({...f,answer:rich(f.answer)}))}/></Section>:null}
 <Section id={section.id} title={section.title}>{last?<a className="ss-primary" href="#tool" title={section.body.split(']')[0].slice(1)}>{s.choose}</a>:<p>{rich(section.body)}</p>}
 {section.steps?.length?<ol className="instructions">{section.steps.map((step:{title:string,body:string},i:number)=><li key={i}><strong>{step.title}</strong> {rich(step.body)}</li>)}</ol>:null}
 </Section></React.Fragment>})}
 {route.lastModified&&<p><small>Last updated: <time itemProp="dateModified" dateTime={route.lastModified}>{route.lastModified}</time></small></p>}</Container></main><SiteFooter config={config}/></>}
