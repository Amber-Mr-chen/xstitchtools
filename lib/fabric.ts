export const limits = [[1,10000],[1,10000],[6,40],[0,100]] as const

export function validField(value:string, index:number){
 const [min,max]=limits[index]
 const format=index===3 ? /^(?:\d+\.?\d*|\.\d+)$/ : /^\d+$/
 return format.test(value) && Number(value)>=min && Number(value)<=max
}

export function readFabric(search:string){
 if(!search) return {source:'example', values:['140','112','14','3']} as const
 const params=new URLSearchParams(search)
 const fields=['w','h','ct'].map(key=>params.getAll(key))
 if(fields.some((items,i)=>items.length!==1 || !validField(items[0],i))){
  return {source:'invalid',values:['','','','3']} as const
 }
 return {source:'pattern',values:[...fields.map(([v])=>String(Number(v))),'3']} as const
}

// Keep the decimal margin exact. Round each unit independently, so an exact
// hundredth never gains a second hundredth from floating point noise.
export function cutSize(stitches:number,count:number,margin:string,cm=false){
 const [whole,decimal='']=margin.split('.')
 const scale=BigInt('1'+'0'.repeat(decimal.length))
 const denominator=BigInt(count)*scale
 const numerator=BigInt(stitches)*scale+BigInt(2*count)*BigInt(whole+decimal)
 const hundredths=(numerator*BigInt(cm?254:100)+denominator-BigInt(1))/denominator
 return (Number(hundredths)/100).toFixed(2)
}

export function makerHref(width:number,count:number){
 return `/?ct=${count}${width>=10&&width<=160?`&w=${width}`:''}#maker`
}
