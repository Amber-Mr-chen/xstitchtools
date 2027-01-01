const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
export async function api(req,env){
 const url=new URL(req.url), p=url.pathname, now=new Date().toISOString()
 if(p==='/api/_site/analytics-revoke'){
  if(req.method!=='POST'||req.headers.get('Origin')!==url.origin)return json({ok:false},403)
  const headers=new Headers({'Cache-Control':'no-store'})
  const labels=url.hostname.split('.')
  for(const pair of (req.headers.get('Cookie')||'').split(';')){
   const name=pair.trim().split('=')[0]
   if(!/^_(?:ga|gid|gat|clck|clsk|cltk|(?:ga|gat|gac|gcl)_[a-zA-Z0-9_-]+)$/.test(name))continue
   const expired=`${name}=; Path=/; Max-Age=0; SameSite=Lax`
   headers.append('Set-Cookie',expired)
   for(let i=0;i<labels.length-1;i++)headers.append('Set-Cookie',expired+'; Domain='+labels.slice(i).join('.'))
  }
  return new Response(null,{status:204,headers})
 }
 // No identity provider or session store is wired in this source. Never
 // advertise readiness or accept a client cookie/code as proof of identity.
 if(p==='/api/auth/config'){
  if(req.method!=='GET')return json({error:'method'},405)
  return json({sign_in_ready:false,reason:'identity_service_unconfigured'})
 }
 if(p==='/api/auth/me'){
  if(req.method!=='GET')return json({error:'method'},405)
  return json({signedIn:false,error:'sign_in_required'},401)
 }
 if(p==='/api/auth/logout'){
  if(req.method!=='POST')return json({error:'method'},405)
  if(req.headers.get('Origin')!==url.origin)return json({error:'origin'},403)
  // Without a verified session adapter, do not claim server-side revocation
  // or touch cookies that might belong to another existing service.
  return json({error:'identity_service_unconfigured'},503)
 }
 if(p==='/api/auth/google/start'||p==='/api/auth/google/callback')return json({error:'identity_service_unconfigured'},503)
 // Preview never turns a return query into payment evidence or falls back to
 // a production service. An actual provider adapter requires its own review.
 if(env.SHIPSITE_ENVIRONMENT==='preview'){
  if(p==='/api/pay/status')return json({keysBound:false,mode:'setup',ready:false,reason:'preview_service_unconfigured',project:env.SHIPSITE_PROJECT_ID,products:[]})
  if(['/api/pay/checkout','/api/pay/return','/api/pay/portal'].includes(p))return json({error:'preview_service_unconfigured'},503)
  if(p==='/api/pay/webhook')return json({error:'preview_service_unconfigured'},403)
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
 if(req.headers.get('Sec-GPC')==='1'||req.headers.get('DNT')==='1')return json({ok:true})
 const {name,path,props={}}=data||{}
 const events=['page_view','cta_click','file_selected','task_start','task_complete','task_error','export','price_view','paywall_shown','pattern_generated','pdf_download']
 const pages=['/','/about/','/contact/','/privacy/','/cookies/','/terms/','/refund/','/refunds/','/tools/','/my-patterns/','/pricing/']
 if(!events.includes(name)||!pages.includes(path)||!props||typeof props!=='object')return json({error:'invalid'},400)
 // This site's aggregate mode never associates two counts, even for older clients.
 const safe={}
 if(props.probe===1)safe.probe=1
 for(const field of ['probe','entrance','retry','sample','demo'])if(typeof props[field]==='boolean')safe[field]=props[field]
 if(typeof props.site_version_id==='string'&&/^ver_[a-zA-Z0-9_.-]{1,124}$/.test(props.site_version_id))safe.site_version_id=props.site_version_id
 await env.DB.prepare('INSERT INTO shipsite_events(id,name,path,sid,props,occurred_at) VALUES(?,?,?,?,?,?)').bind('evt_'+id.slice(0,16),name,path,'',JSON.stringify(safe),now).run()
 return json({ok:true})
}
