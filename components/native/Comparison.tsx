'use client'
import {successEvent,type PatternSource} from '../Analytics'
import {useState,useEffect,useLayoutEffect,useRef} from 'react'
import {SavePattern,recordPdf,type Saved} from './Patterns'
import {track} from '@/lib/shipsite-events'
import {stats,threads,type Chart} from '@/lib/chart'
import type {UiStrings} from '@/lib/ui-strings'

type History={past:Chart[],current:Chart,future:Chart[]}
export function Comparison({source,saved,charts,count,s,locked,generating,restore}:{source?:PatternSource,saved?:Saved,
 charts:Chart[],count:number,s:UiStrings,locked:boolean,generating:boolean,restore:()=>void
}){
 const [hist,setHist]=useState<History[]>(()=>charts.map(current=>({past:[],current,future:[]})))
 const [which,select]=useState(saved?.which??0),[edit,setEdit]=useState(false),[brush,setBrush]=useState(-2),[busy,setBusy]=useState(false),[error,setError]=useState(false)
 const {past,current,future}=hist[which],{w,h,cells}=current,info=stats(current)
 const canvas=useRef<HTMLCanvasElement>(null)
 const update=(next:History)=>setHist(hist.map((v,i)=>i===which?next:v))
 useEffect(()=>{
 if(!edit||!canvas.current)return
 const ctx=canvas.current.getContext('2d')!;ctx.fillStyle='#fafafa';ctx.fillRect(0,0,w*20,h*20)
 cells.forEach((id,i)=>{if(id<0)return;ctx.fillStyle=`rgb(${threads[id].rgb.join(',')})`;ctx.fillRect(i%w*20,Math.floor(i/w)*20,19,19)})
 },[edit,current,w,h,cells])
 function change(index:number){if(brush===-2){setBrush(cells[index]);return}if(brush===cells[index])return
 const next=cells.slice();next[index]=brush;update({past:[...past.slice(-49),current],current:{w,h,cells:next},future:[]})}
 // Invalidate a pending PDF on input changes, regeneration or unmount.
 const pending=useRef(false)
 useLayoutEffect(()=>()=>{pending.current=false},[locked,current,count])
 const disabled=locked||busy||!info.total
 async function download(){
 if(disabled||pending.current)return
 pending.current=true;setBusy(true);setError(false);try{
 const {symbolPdf}=await import('@/lib/symbol-pdf')
 if(!pending.current)return
 const pdf=await symbolPdf(current,count,s)
 if(!pending.current)return
 const url=URL.createObjectURL(pdf);const a=document.createElement('a');a.href=url;a.download=`XStitchTools-${w}x${h}-${which+1}.pdf`;a.click();successEvent('pdf_download',source);recordPdf(current,which);track('export',{tool:'stitch-pair',format:'pdf'});setTimeout(()=>URL.revokeObjectURL(url),60000)
 }catch{if(pending.current)setError(true)}finally{pending.current=false;setBusy(false)}}
 return <div className="comparison" data-tool-output="stitch-pair">
 {locked&&<div className="brushes">
   <p role="status"><strong>Last generated</strong> · {generating?'Updating…':'Update or restore settings to download this PDF.'}</p>
   <button type="button" disabled={generating} onClick={restore}>Restore settings</button>
 </div>}
 {!edit?<div className="versions" role="radiogroup" aria-label={s.revisions}>{hist.map(({current:c},i)=>{const a=stats(c);return <button key={i} role="radio" aria-checked={which===i} tabIndex={which===i?0:-1} onKeyDown={e=>{if(["ArrowUp","ArrowLeft","ArrowRight","ArrowDown"].includes(e.key)){e.preventDefault();const next=1-i;select(next);setBrush(-2);(e.currentTarget.parentElement!.children[next] as HTMLElement).focus()}}} onClick={()=>{select(i);setBrush(-2)}}><Preview chart={c}/><strong>{i+1}: {a.ids.length} {s.colors}</strong><span>{a.total} {s.stitches}</span><span>{a.isolated} {s.isolated}</span></button>})}</div>:<><div className="brushes"><select aria-label={s.thread} value={brush} onChange={e=>setBrush(+e.target.value)}><option value={-2}>{s.pick}</option><option value={-1}>{s.erase}</option>{stats(charts[which]).ids.map(id=><option key={id} value={id}>{s.paint}: DMC {threads[id].code} {threads[id].name}</option>)}</select><button disabled={!past.length} onClick={()=>update({past:past.slice(0,-1),current:past[past.length-1],future:[current,...future]})}>{s.undo}</button><button disabled={!future.length} onClick={()=>update({past:[...past,current],current:future[0],future:future.slice(1)})}>{s.redo}</button></div>
 <div className="editArea"><canvas ref={canvas} width={w*20} height={h*20} aria-label={s.edit} onClick={e=>{const b=e.currentTarget.getBoundingClientRect();change(Math.floor((e.clientY-b.top)*h/b.height)*w+Math.floor((e.clientX-b.left)*w/b.width))}}/></div><p>{info.total} {s.stitches}, {info.ids.length} {s.colors}, {info.isolated} {s.isolated}</p></>}
 <p>{w} × {h} {s.stitches}. {s.size}: {(w/count).toFixed(2)} × {(h/count).toFixed(2)} in ({count} ct)</p>
 <div className="brushes"><button onClick={()=>setEdit(!edit)}>{edit?s.back:s.edit}</button><button className="ss-primary" disabled={disabled} aria-busy={busy} onClick={download}>{busy?'…':s.pdf}</button></div>{error&&<p role="alert">{s.error}</p>}
 <details><summary>{s.key} ({info.ids.length})</summary>{info.ids.map(id=><p key={id}><i style={{display:'inline-block',width:18,height:18,background:`rgb(${threads[id].rgb.join(',')})`}}/> DMC {threads[id].code} {threads[id].name}: {info.counts.get(id)} {s.stitches}</p>)}</details>
 {!locked&&<><SavePattern source={source} saved={saved} charts={hist.map(v=>v.current)} which={which} count={count}/>
 <a href={`/tools/?w=${w}&h=${h}&ct=${count}&stitches=${info.total}`}>Calculate fabric and thread</a></>}
 </div>
}
export function Preview({chart}:{chart:Chart}){
 const ref=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{const ctx=ref.current!.getContext('2d')!;ctx.clearRect(0,0,chart.w*8,chart.h*8);chart.cells.forEach((id,i)=>{if(id<0)return;const x=i%chart.w*8,y=Math.floor(i/chart.w)*8;ctx.fillStyle=`rgb(${threads[id].rgb.join(',')})`;ctx.fillRect(x,y,8,8);ctx.strokeStyle='rgba(255,255,255,.21)';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+8,y+8);ctx.moveTo(x+8,y);ctx.lineTo(x,y+8);ctx.stroke()})},[chart]);return <canvas aria-hidden ref={ref} width={chart.w*8} height={chart.h*8}/>
}
