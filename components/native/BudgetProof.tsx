import React, {useState,useMemo,useRef,useEffect} from 'react';
import {threads,type Chart} from '@/lib/chart';
import {quote} from '@/lib/budget-proof';
import type {symbolPdf} from '@/lib/symbol-pdf';

function Swatch({chart,label}:{chart:Chart,label:string}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{const ctx=ref.current!.getContext('2d')!;ctx.clearRect(0,0,chart.w,chart.h);chart.cells.forEach((v,i)=>{if(v<0)return;ctx.fillStyle=`rgb(${threads[v].rgb.join(',')})`;ctx.fillRect(i%chart.w,Math.floor(i/chart.w),1,1);});},[chart]);
 return <figure><canvas ref={ref} width={chart.w} height={chart.h}/><figcaption>{label}</figcaption></figure>;
}
export function BudgetProof({chart,stock,per,count,s,strands,extra}:{chart:Chart;stock:Record<string,number>;per:number;count:number;s:Parameters<typeof symbolPdf>[2];strands:number;extra:number}){
 const [price,P]=useState('0.80'),[budget,B]=useState('12.00'),[step,S]=useState('preview');
 const cents=Math.round(Number(price)*100),cap=Math.round(Number(budget)*100);
 const valid=[price,budget].every(t=>/^\d{1,4}(\.\d{1,2})?$/.test(t))&&cents>0;
 const target=valid?Math.floor(cap/cents):0;
 const q=useMemo(()=>chart.done?.length?null:quote(chart,per,stock,target),[chart,per,stock,target]);
 useEffect(()=>S('preview'),[q,price,budget]);
 if(!q)return <p>Start with an unstitched chart to try a new palette.</p>;
 const fee=299,usd=(n:number)=>'$'+(n/100).toFixed(2),net=(q.baseline-q.final)*cents-fee;
 const eligible=valid&&q.final<=target&&net>0&&q.isolated<=q.before;
 async function deliver(){
  if(!q||!eligible)return;S('exporting');
  try{
   const [{symbolPdf},{zipSync,strToU8}]=await Promise.all([import('@/lib/symbol-pdf'),import('fflate')]);
   const pdf=await symbolPdf(q.result,count,s,{color:true});
   const files=zipSync({'pattern.pdf':new Uint8Array(await pdf.arrayBuffer()),'shopping.csv':strToU8(['DMC,Stitches,Estimated meters,Owned meters,Buy skeins,Estimated USD',...q.lines.map(l=>[l.code,l.n,l.meters.toFixed(3),l.stock,l.buy,(l.buy*cents/100).toFixed(2)].join(','))].join('\r\n')),'swaps.csv':strToU8(['From DMC,To DMC,Stitches',...q.changed.map(row=>row.join(','))].join('\r\n')),'estimate.txt':strToU8(`TEST EXPORT - NO PAYMENT\n${count} ct, ${strands} strands, ${extra}% allowance. 8 m skeins, ${usd(cents)} each. Material cap ${usd(cap)}.\nFree planner ${q.baseline} skeins. New estimate ${q.final} skeins (${usd(q.final*cents)}). Estimated difference after hypothetical ${usd(fee)} fee: ${usd(net)}. Tax and delivery excluded.\n${q.edits}/${q.total} stitches recolored. Compare real thread before stitching. Original chart unchanged.`)});
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([new Uint8Array(files)],{type:'application/zip'}));a.download='Budget-kit.zip';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);S('done');
  }catch{S('failed');}
 }
 return <section className="budgetProof"><p>Test a $2.99 project kit · No charge</p><p>Set your DMC budget. We use your saved stock and keep pinned stitches. Up to 25% of stitches may change color.</p>
 <div><label>USD / 8 m skein<input inputMode="decimal" value={price} onChange={e=>P(e.target.value)}/></label><label>Thread budget USD<input inputMode="decimal" value={budget} onChange={e=>B(e.target.value)}/></label></div>
 {!valid?<p>Enter a positive price and a nonnegative budget, up to two decimal places.</p>:<><div><Swatch chart={chart} label={`Original · ${q.original} skeins`}/><Swatch chart={q.result} label={`Proposed · ${q.final} skeins`}/></div>
 <p>Free planner · {q.baseline} to buy · {usd(q.baseline*cents)}<br/>Proposed · {q.final} to buy · {usd(q.final*cents)}</p>
 <p>{q.edits} of {q.total} stitches recolored · Isolated stitches {q.before} → {q.isolated}</p>
 <details><summary>Review {q.changed.length} substitutions</summary>{q.changed.map(([a,b,n])=><p key={a}>DMC {a} → {b} · {n} stitches</p>)}</details>
 <p role="status">{q.final>target?'No match found within your budget. Try a higher limit.':net<=0?'Keep the free plan. The estimated savings would not cover the fee.':q.isolated>q.before?'Keep the free plan. This version adds isolated stitches.':`Estimated savings after a $2.99 fee: ${usd(net)} vs. the free planner.`}</p>
 {eligible&&<>{step==='preview'?<button onClick={()=>S('review')}>Review test order · $2.99</button>:<><p>One chart PDF, shopping CSV and substitution log. Test only. No card or payment required.</p><button disabled={step==='exporting'} onClick={deliver}>{step==='exporting'?'Preparing…':step==='done'?'Download again':'Simulate purchase & download ZIP'}</button>{step==='failed'&&<p role="alert">Export failed. Please retry.</p>}</>}</>}
 <small>Estimates only · {count} ct, {strands} strands, {extra}% extra. Prices are examples. Budget excludes fee, shipping and taxes. Check physical shades. Your chart stays unchanged.</small></>}
 </section>;
}
