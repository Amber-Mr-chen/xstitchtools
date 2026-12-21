const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
export async function api(req,env){
 const url=new URL(req.url), p=url.pathname, now=new Date().toISOString()
 if(p==='/api/_site/analytics-revoke'){
  if(req.method!=='POST'||req.headers.get('Origin')!==url.origin)return json({ok:false},403)
  const headers=new Headers({'Cache-Control':'no-store'})
  const labels=url.hostname.split('.')
  for(const pair of (req.headers.get('Cookie')||'').split(';')){
   const name=pair.trim().split('=')[0]
   if(!/^_(?:ga|gid|gat|clck|clsk|(?:ga|gat|gac|gcl)_[a-zA-Z0-9_-]+)$/.test(name))continue
   const expired=`${name}=; Path=/; Max-Age=0; SameSite=Lax`
   headers.append('Set-Cookie',expired)
   for(let i=0;i<labels.length-1;i++)headers.append('Set-Cookie',expired+'; Domain='+labels.slice(i).join('.'))
  }
  return new Response(null,{status:204,headers})
 }
 if(p==='/api/pay/status')return json({keysBound:false,mode:'setup',ready:false,project:env.SHIPSITE_PROJECT_ID,products:[]})
 if(p==='/api/pay/plan')return json({plan:'free',tier:'free',ready:false,publicSalesAllowed:false})
 if(['/api/pay/checkout','/api/pay/return','/api/pay/portal'].includes(p))return Response.redirect(new URL('/pricing/',url),303)
 if(p==='/api/pay/webhook')return json({error:'sales_paused'},403)
 if(p==='/api/exports/commit')return json({error:'sign_in_required'},401)
 if(req.method!=='POST'||!['/api/contact','/api/_site/events'].includes(p))return json({error:'not_found'},404)
 if(req.headers.has('Origin')&&req.headers.get('Origin')!==url.origin)return json({error:'origin'},403)
 const raw=await req.text(); if(raw.length>24000)return json({error:'too_large'},413)
 let data;try{data=JSON.parse(raw)}catch{return json({error:'invalid'},400)}
 const id=crypto.randomUUID().replaceAll('-','')
 if(p==='/api/contact'){
 const {name='',email,message}=data||{}
 if(![name,email,message].every(x=>typeof x==='string')||!message.trim()||!/^\S+@\S+\.\S+$/.test(email)||message.length>6000)return json({error:'invalid'},400)
 const key=env.SHIPSITE_ENVIRONMENT==='preview'&&req.headers.get('x-shipsite-qa-visit')||req.headers.get('cf-connecting-ip')||'local'
 const time=Date.now(),visitor=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key)))).join('.')
 await env.DB.prepare('DELETE FROM throttle WHERE expires<?').bind(time).run()
 const rate=await env.DB.prepare('INSERT INTO throttle VALUES(?,1,?) ON CONFLICT(visitor) DO UPDATE SET n=n+1 RETURNING n').bind(visitor,time+600000).first()
 if(rate.n>10)return json({error:'rate_limit'},429)
 await env.DB.prepare('INSERT INTO shipsite_contact_messages VALUES(?,?,?,?)').bind('msg_'+id.slice(0,16),'/contact/',JSON.stringify({name,email,message}),now).run()
 return json({ok:true})
 }
 const {name,path,sid='',props={}}=data||{}
 if(!/^[a-z][a-z_0-9]{1,64}$/.test(name||'')||['purchase','checkout_started','refund','checkout_completed'].includes(name)||typeof path!=='string'||typeof sid!=='string'||!props||typeof props!=='object')return json({error:'invalid'},400)
 const safe=Object.fromEntries(Object.entries(props).filter(([k,v])=>!/(email|file_name|photo|message)/i.test(k)&&(sid||!/(sid|attempt|checkout|order_id|session|reference)/i.test(k))&&['boolean','number','string'].includes(typeof v)))
 await env.DB.prepare('INSERT INTO shipsite_events(id,name,path,sid,props,occurred_at) VALUES(?,?,?,?,?,?)').bind('evt_'+id.slice(0,16),name,path.split(/[?#]/)[0],sid,JSON.stringify(safe),now).run()
 return json({ok:true})
}
