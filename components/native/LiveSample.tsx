'use client'
import {useEffect,useRef,useState} from 'react'
import {compare,stats,type Chart} from '@/lib/chart'
import type {UiStrings} from '@/lib/ui-strings'
import {Preview} from './Comparison'

export default function LiveSample({s}:{s:UiStrings}) {
 const original=useRef<HTMLImageElement>(null)
 const [charts,setCharts]=useState<Chart[]>()
 const [failed,setFailed]=useState(false)
 useEffect(()=>{
   let cancelled=false
   const img=original.current!
   async function paint(){
     await img.decode()
     if(cancelled)return
     setCharts(compare(img,100,[12,24],240))
   }
   paint().catch(()=>{if(!cancelled)setFailed(true)})
   return ()=>{cancelled=true}
 },[])
 const results=charts?.map(chart=>({chart,...stats(chart)}))
 const delta=results?results[1].isolated-results[0].isolated:0
 return <figure className="live-sample">
   <div className="ss-switcher">
     <div><strong>Original</strong><img ref={original} src="/images/chelsea.png" alt="Chelsea, a tabby cat" fetchPriority="high"/></div>
     <div className="versions">
       {results?.map(({chart,ids,isolated},i)=><div key={i}><strong>{ids.length} {s.colors}</strong>
         <div role="img" aria-label={`Digital chart preview: ${ids.length} colors at ${chart.w} stitches wide`}><Preview chart={chart}/></div>
         <small>{isolated} {s.isolated}</small>
       </div>)}
     </div>
   </div>
   <figcaption>{failed?'Sample unavailable. Try your own photo.':results?<strong>Digital chart previews · 100 stitches wide. In this example, the {results[1].ids.length}-color chart has {delta===0?'the same number of':`${Math.abs(delta)} ${delta>0?'more':'fewer'}`} isolated stitches {delta===0?'as':'than'} the {results[0].ids.length}-color chart.</strong>:'Drawing sample patterns…'}<br/>
   <small data-shipsite-example-credit><a href="https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea">{s.sampleCredit}</a></small></figcaption>
 </figure>
}
