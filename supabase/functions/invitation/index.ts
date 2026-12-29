import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
const url = Deno.env.get('SUPABASE_URL')!
// Prefer the current named Supabase secret; fallback supports older/local stacks.
const secretKeys = Deno.env.get('SUPABASE_SECRET_KEYS')
const serviceKey = (secretKeys ? JSON.parse(secretKeys).default : undefined) || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
if (!serviceKey) throw new Error('Missing server-side Supabase API key')
const db = createClient(url, serviceKey, {auth:{persistSession:false,autoRefreshToken:false}})
const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? 'http://localhost:5173,http://127.0.0.1:5173').split(',').map(s=>s.trim()).filter(Boolean)
const hash = async (token:string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))).map(x=>x.toString(16).padStart(2,'0')).join('')
const errors:Record<string,[number,string]> = {
 INVITE_UNAVAILABLE:[404,'Este convite não está disponível. Peça um novo link ao organizador.'],
 RSVP_CLOSED:[422,'O prazo para responder terminou.'],
 GIFT_UNAVAILABLE:[409,'Este presente não está mais disponível.'],
 RSVP_REQUIRED:[422,'Confirme sua presença antes de reservar.'],
 NOT_FOUND:[404,'Recurso indisponível.'], INVALID_EVENT:[422,'Defina uma data futura para o evento.'],
 INVALID_INPUT:[400,'Confira os dados enviados.'], AUTH_REQUIRED:[401,'Entre novamente.']
}
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||''
 const headers:Record<string,string>={'Content-Type':'application/json','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Vary':'Origin','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'}
 if(allowed.includes(origin)) headers['Access-Control-Allow-Origin']=origin
 const respond=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers})
 if(origin&&!allowed.includes(origin)) return respond(403,{error:'Origem não autorizada.'})
 if(req.method==='OPTIONS') return new Response(null,{status:204,headers})
 if(req.method!=='POST') return respond(405,{error:'Método inválido.'})
 try{
  // Bound the actual streamed body; do not rely on Content-Length.
  const reader=req.body?.getReader(); if(!reader)return respond(400,{error:'Dados inválidos.'})
  let size=0; const chunks:Uint8Array[]=[]
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>16384){await reader.cancel();return respond(413,{error:'Dados muito grandes.'})}chunks.push(value)}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}
  let body;try{body=JSON.parse(new TextDecoder().decode(bytes))}catch{return respond(400,{error:'Dados inválidos.'})}
  if(!body||typeof body!=='object'||Array.isArray(body))return respond(400,{error:'Dados inválidos.'})
  if(body.action==='issue'){
   const jwt=(req.headers.get('authorization')||'').replace(/^Bearer /i,'')
   const {data:{user},error}=await db.auth.getUser(jwt)
   if(error||!user)return respond(401,{error:'Entre novamente.'})
   if(typeof body.guest_id!=='string'||! /^[0-9a-f-]{36}$/i.test(body.guest_id))return respond(400,{error:'Convidado inválido.'})
   const token=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
   const result=await db.rpc('issue_invite',{actor:user.id,guest:body.guest_id,hash:await hash(token)})
   if(result.error){const [s,m]=errors[result.error.message]||[400,'Não foi possível emitir o convite.'];return respond(s,{error:m})}
   return respond(200,{token,expires_at:result.data.expires_at})
  }
  if(typeof body.token!=='string'||! /^[A-Za-z0-9_-]{43}$/.test(body.token))return respond(404,{error:errors.INVITE_UNAVAILABLE[1]})
  if(!['view','rsvp','reserve','cancel','message'].includes(body.action))return respond(400,{error:'Ação inválida.'})
  if(body.action==='rsvp'&&(!['confirmed','declined'].includes(body.status)||!Number.isInteger(body.companions)))return respond(400,{error:'Resposta inválida.'})
  if(['reserve','cancel'].includes(body.action)&&(typeof body.gift_id!=='string'||! /^[0-9a-f-]{36}$/i.test(body.gift_id)))return respond(400,{error:'Presente inválido.'})
  if(body.action==='message'&&(typeof body.content!=='string'||body.content.trim().length<1||body.content.length>1000))return respond(400,{error:'Mensagem inválida.'})
  const digest=await hash(body.token)
  const rate=await db.rpc('invite_rate',{hash:digest,mutation:body.action!=='view'})
  if(rate.error)return respond(503,{error:'Serviço temporariamente indisponível.'})
  if(!rate.data)return respond(429,{error:'Muitas tentativas. Aguarde um minuto.'})
  const result=await db.rpc('invitation_action',{hash:digest,action:body.action,data:{status:body.status,companions:body.companions,gift_id:body.gift_id,content:body.content}})
  if(result.error){const [s,m]=errors[result.error.message]||[400,'Não foi possível concluir. Confira os dados.'];return respond(s,{error:m})}
  return respond(200,result.data)
 }catch{return respond(500,{error:'Não foi possível concluir. Tente novamente.'})}
})
