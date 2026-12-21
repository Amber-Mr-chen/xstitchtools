import {defaults,stats,threads,type Chart,type Plan} from './chart'
export type Project={id:string,name:string,charts:Chart[],count:number,which:number,plan:Plan,downloads:string[]}
export const prefix='stitch:v1:'
export function createProject(charts:Chart[],count:number,name:string):Project{return {charts,count,name,id:crypto.randomUUID(),which:0,downloads:[],plan:{...defaults}}}
export function validChart(c:Chart){return Number.isInteger(c.w)&&c.w>=1&&c.w<=160&&Number.isInteger(c.h)&&c.h>=1&&c.h<=240&&Array.isArray(c.cells)&&c.cells.length===c.w*c.h&&c.cells.every(n=>Number.isInteger(n)&&n>=-1&&n<threads.length)&&stats(c).ids.length<=48}
export const bounds={speed:[1,5000],strands:[1,6],waste:[0,100],margin:[0,24],progress:[0,100]}
export function validPlan(p:Plan){return (Object.keys(bounds) as (keyof Plan)[]).every(k=>Number.isFinite(p[k])&&p[k]>=bounds[k][0]&&p[k]<=bounds[k][1]&&(k==='margin'||Number.isInteger(p[k])))}
export function parseProject(raw:string):Project{
 const p=JSON.parse(raw) as Project
 if(typeof p.name!=='string'||!p.name.trim()||p.name.length>300||!Array.isArray(p.charts)||p.charts.length!==2||!p.charts.every(c=>validChart(c)&&c.w===p.charts[0].w&&c.h===p.charts[0].h)||![0,1].includes(p.which)||!Number.isInteger(p.count)||p.count<6||p.count>40||!validPlan(p.plan)||!Array.isArray(p.downloads)||!p.downloads.every(x=>typeof x==='string'&&x.length<120))throw Error('Invalid pattern')
 return p
}
export function store(p:Project){localStorage.setItem(prefix+p.id,JSON.stringify(p));localStorage.setItem('stitch:latest',p.id)}
export function load(id:string){const raw=localStorage.getItem(prefix+id);if(raw){const p=parseProject(raw);if(p.id===id)return p}}
export function record(step:'tool_used'|'result'|'export'){
 try{const key='stitch:'+step;localStorage.setItem(key,String(1+Number(localStorage.getItem(key))))}catch{/* optional local history */}
}
