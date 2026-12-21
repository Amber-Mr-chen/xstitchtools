// Approximate RGB reference: craft-color-codes, CC-BY-4.0. See About for attribution.
import ref from './dmc.json'
export const threads=ref.slice().sort((a,b)=>a.code.localeCompare(b.code,'en',{numeric:true}))
export type Chart={w:number,h:number,cells:number[]}
export function stats({cells,w,h}:Chart){
 const counts=new Map<number,number>();let total=0,isolated=0
 cells.forEach((v,i)=>{if(v<0)return;total++;counts.set(v,(counts.get(v)||0)+1)
 const x=i%w,y=Math.floor(i/w)
 for(let j=Math.max(0,y-1);j<=Math.min(h-1,y+1);j++)for(let k=Math.max(0,x-1);k<=Math.min(w-1,x+1);k++)if(j*w+k!==i&&cells[j*w+k]===v)return
 isolated++})
 return {total,isolated,ids:Array.from(counts.keys()).sort((a,b)=>a-b),counts}
}
// Weighted farthest-point seeding, then discrete Lloyd iterations on the thread catalogue.
function linear(n:number){const a=n/255;return a<=.04045?a/12.92:((a+.055)/1.055)**2.4}
function lab(rgb:number[]){const [r,g,b]=rgb.map(linear),l=Math.cbrt(.412221*r+.536333*g+.051446*b),m=Math.cbrt(.211903*r+.6807*g+.107397*b),s=Math.cbrt(.088302*r+.281719*g+.629979*b);return [.210454*l+.793618*m-.004072*s,1.977998*l-2.428592*m+.450594*s,.025904*l+.782772*m-.808676*s]}
const palette=threads.map(t=>lab(t.rgb))
const distance=(a:number[],b:number[])=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2
const all=palette.map((_,i)=>i)
function nearest(c:number[],ids=all){let min=Infinity,id=-1;for(const i of ids){const d=distance(c,palette[i]);if(d<min){min=d;id=i}}return id}
export function compare(image:HTMLImageElement,w:number,limits:number[],maxHeight:number){
 const h=Math.max(1,Math.round(w*image.naturalHeight/image.naturalWidth));if(h>maxHeight)throw Error('height')
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d')!;ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,w,h)
 const data=ctx.getImageData(0,0,w,h).data
 const pixels=Array.from({length:w*h},(_,i)=>data[i*4+3]===0?null:lab([data[i*4],data[i*4+1],data[i*4+2]]))
 const weights=new Map<number,number>();for(const p of pixels)if(p){const id=nearest(p);weights.set(id,(weights.get(id)||0)+1)}
 if(!weights.size)throw Error('empty')
 return limits.map(limit=>{
 let ids:number[]=[];const remaining=new Map(weights)
 while(ids.length<limit&&remaining.size){let best=-1,score=-1;for(const [i,n] of remaining){const value=ids.length?distance(palette[i],palette[nearest(palette[i],ids)])*Math.sqrt(n):n;if(value>score){best=i;score=value}}remaining.delete(best);ids.push(best)}
 for(let round=0;round<6;round++){
 const sums=new Map<number,number[]>();for(const p of pixels)if(p){const k=nearest(p,ids),sum=sums.get(k)||[0,0,0,0];for(let j=0;j<3;j++)sum[j]+=p[j];sum[3]++;sums.set(k,sum)}
 const next=Array.from(new Set(Array.from(sums.values(),s=>nearest(s.slice(0,3).map(n=>n/s[3])))));if(next.join()===ids.join())break;ids=next
 }
 return {w,h,cells:pixels.map(p=>p?nearest(p,ids):-1)}
 })
}
export function drawChart(canvas:HTMLCanvasElement,chart:Chart,edit=false){const {w,h,cells}=chart,unit=edit?18:Math.max(2,Math.min(22,Math.floor(1800/Math.max(w,h))));canvas.width=w*unit;canvas.height=h*unit;const c=canvas.getContext('2d')!;c.lineCap='round';c.lineWidth=unit*.42
 cells.forEach((id,i)=>{if(id<0)return;const x=i%w*unit,y=Math.floor(i/w)*unit;c.fillStyle=c.strokeStyle=threads[id].hex;c.globalAlpha=edit||unit<5?1:.75;c.fillRect(x,y,unit,unit);c.globalAlpha=1;if(unit>=5){const a=.2*unit,b=.8*unit;c.beginPath();c.moveTo(x+a,y+a);c.lineTo(x+b,y+b);c.moveTo(x+b,y+a);c.lineTo(x+a,y+b);c.stroke()}})
 if(edit){c.strokeStyle='#202e39';for(let k=0;k<=Math.max(w,h);k++){c.lineWidth=k%10?.45:1.8;c.beginPath();c.moveTo(0,k*unit);c.lineTo(w*unit,k*unit);c.moveTo(k*unit,0);c.lineTo(k*unit,h*unit);c.stroke()}}
}
export const matchColor=(rgb:number[])=>threads[nearest(lab(rgb))]
export function simplify(c:Chart,protectedCells:Set<number>){
 const {w,h,cells}=c,next=cells.slice()
 cells.forEach((id,i)=>{
  if(id<0||protectedCells.has(i)||next[i]!==id)return
  const x=i%w,y=Math.floor(i/w),votes=new Map<number,number>()
  for(let r=Math.max(0,y-1);r<=Math.min(h-1,y+1);r++)for(let col=Math.max(0,x-1);col<=Math.min(w-1,x+1);col++){
   const k=r*w+col;if(k===i)continue
   const v=next[k];if(v===id||cells[k]===id)return
   if(v>=0)votes.set(v,(votes.get(v)||0)+1)
  }
  const best=[...votes].sort((a,b)=>b[1]-a[1])[0]
  if(best&&best[1]>=2)next[i]=best[0]
 })
 return {...c,cells:next}
}
export const defaults={speed:100,strands:2,waste:20,margin:3,progress:0}
export type Plan=typeof defaults
export function floss(n:number,count:number,p:Plan){
 const length=n*(2*Math.SQRT2+2)*.0254/count*p.strands/6*(1+p.waste/100)
 return `${(Math.ceil(length*100)/100).toFixed(2)} m / ${Math.ceil(length/8)} skeins`
}
export function cut(w:number,h:number,count:number,margin:number){
 const side=(n:number)=>Number((n/count+2*margin).toFixed(2))
 return `${side(w)} x ${side(h)} in`
}
export const assumptions='Two diagonals + two grid steps per cross. Six-strand equivalent, 8 m per skein. Allow extra for long carries.'
