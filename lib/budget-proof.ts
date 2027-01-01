import {stats, threads, shadeGap, type Chart} from './chart';
import {purchaseSkeins} from './inventory';
import {stitchPlans} from './stitch-planner';

// Work on whole color groups. Check every source against the final shade,
// so a sequence of merges cannot drift past the allowed distance.
export function quote(chart:Chart, per:number, stock:Record<string,number>, target:number){
  if(chart.done?.length) throw Error('Use an unstarted chart.');
  const free=stitchPlans(chart,stock,per);
  const {ids,counts,total}=stats(chart);
  const held=new Set((chart.pins||[]).map(i=>chart.cells[i]));
  const owned=(id:number)=>stock[threads[id].code]||0;
  const buy=(id:number,n:number)=>purchaseSkeins(n*per,owned(id));
  const groups=ids.map(id=>({id,src:[id],qty:counts.get(id)!}));
  const swaps=new Map<number,number>();
  let cost=free.current.buy, edits=0;
  const limit=Math.floor(total*.25);
  const extra=threads.flatMap((_,i)=>owned(i)>0&&!counts.has(i)?[i]:[]);
  const distances=new Map<number,number>();
  function gap(a:number,b:number){const k=a*threads.length+b; if(!distances.has(k)) distances.set(k,shadeGap(a,b));return distances.get(k)!;}
  while(cost>target){
    let best:{a:typeof groups[number],id:number,score:number,saved:number}|undefined;
    for(const a of groups){
      if(held.has(a.id)||!buy(a.id,a.qty)||edits+(counts.get(a.id)||0)>limit)continue;
      for(const id of [...groups.map(g=>g.id),...extra]){
        if(a.id===id||swaps.has(id)||gap(a.id,id)>12)continue;
        const b=groups.find(g=>g.id===id),n=b?.qty||0;
        const saved=buy(a.id,a.qty)+buy(id,n)-buy(id,n+a.qty);
        if(saved<1)continue;
        let score=0;
        for(const s of a.src){const d=gap(s,id);if(d>12){score=Infinity;break;}score+=counts.get(s)!*(1+d*d);}
        if(score< (best?.score??Infinity)*saved) best={a,id,score:score/saved,saved};
      }
    }
    if(!best)break;
    const {a,id,saved}=best;
    let b=groups.find(g=>g.id===id);
    if(!b){b={id,src:[],qty:0};groups.push(b);extra.splice(extra.indexOf(id),1);}
    b.qty+=a.qty;b.src.push(...a.src);groups.splice(groups.indexOf(a),1);
    for(const s of a.src)swaps.set(s,id);
    edits+=counts.get(a.id)||0;cost-=saved;
  }
  const result={...chart,cells:chart.cells.map(id=>swaps.get(id)??id)};
  const after=stats(result);
  const lines=after.ids.map(id=>{const n=after.counts.get(id)!;return {code:threads[id].code,n,meters:n*per,stock:owned(id),buy:buy(id,n)};});
  const changed=[...swaps].map(([a,b])=>[threads[a].code,threads[b].code,counts.get(a)!]);
  const baseline=Math.min(free.current.buy,free.budget.buy,free.easy.buy);
  const final=lines.reduce((n,l)=>n+l.buy,0);
  return {baseline,final,original:free.current.buy,edits,total,result,lines,changed,isolated:after.isolated,before:free.current.isolated};
}
