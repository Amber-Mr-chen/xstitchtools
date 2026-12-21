'use client'
import {useEffect,useRef,useState} from 'react'
import {compare,drawChart,stats} from '@/lib/chart'
import type {UiStrings} from '@/lib/ui-strings'

export default function LiveSample({s}:{s:UiStrings}) {
 const original=useRef<HTMLImageElement>(null)
 const first=useRef<HTMLCanvasElement>(null), second=useRef<HTMLCanvasElement>(null)
 const [counts,setCounts]=useState<number[]>()
 const [failed,setFailed]=useState(false)
 useEffect(()=>{
   let cancelled=false
   const img=original.current!
   async function paint(){
     await img.decode()
     if(cancelled)return
     const charts=compare(img,100,[12,24],240)
     drawChart(first.current!,charts[0])
     drawChart(second.current!,charts[1])
     setCounts(charts.map(chart=>stats(chart).isolated))
   }
   paint().catch(()=>{if(!cancelled)setFailed(true)})
   return ()=>{cancelled=true}
 },[])
 const delta=counts?counts[1]-counts[0]:0
 return <figure className="live-sample">
   <div className="ss-switcher">
     <div><strong>Original</strong><img ref={original} src="/images/chelsea.png" alt="Chelsea, a tabby cat" fetchPriority="high"/></div>
     <div className="versions">
       {[first,second].map((ref,i)=><div key={i}><strong>{i?24:12} {s.colors}</strong>
         <canvas ref={ref} aria-label={`${i?24:12} colors at 100 stitches wide`}/>
         {counts&&<small>{counts[i]} {s.isolated}</small>}
       </div>)}
     </div>
   </div>
   <figcaption>{failed?'Sample unavailable. Try your own photo.':counts?<strong>At 100 stitches wide, 24 colors gives {delta===0?'the same number of':`${Math.abs(delta)} ${delta>0?'more':'fewer'}`} isolated stitches than 12 colors.</strong>:'Drawing sample patterns…'}<br/>
   <small data-shipsite-example-credit><a href="https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea">{s.sampleCredit}</a></small></figcaption>
 </figure>
}
