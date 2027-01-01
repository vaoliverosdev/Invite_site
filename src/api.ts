import {createClient} from '@supabase/supabase-js'
import type {Invitation} from './model'
const url=import.meta.env.VITE_SUPABASE_URL
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const supabase=url&&key&&!url.includes('YOUR_PROJECT')?createClient(url,key):null
export class EdgeError extends Error {constructor(public readonly status:number,message:string){super(message);this.name='EdgeError'}}
export const invalidInvite=(error:unknown)=>error instanceof EdgeError&&error.status===404
export async function edge(body:Record<string,unknown>,jwt?:string){
 if(!supabase)throw new Error('Conecte o Supabase para utilizar o modo real.')
 const response=await fetch(url.replace(/\/$/,'')+'/functions/v1/invitation',{method:'POST',headers:{'Content-Type':'application/json',apikey:key,...(jwt?{Authorization:'Bearer '+jwt}:{})},body:JSON.stringify(body),cache:'no-store',referrerPolicy:'no-referrer'})
 const data=await response.json().catch(()=>null)
 if(!response.ok)throw new EdgeError(response.status,data?.error||'Não foi possível concluir. Tente novamente.')
 return data
}
export const guestAction=(token:string,action:string,data:Record<string,unknown>={})=>edge({token,action,...data}) as Promise<Invitation>
export async function adminAction(action:string,data:Record<string,unknown>){
 if(!supabase)throw new Error('Supabase não conectado.')
 const {data:result,error}=await supabase.rpc('organizer_action',{action,data})
 if(error)throw new Error(({INVALID_EVENT:'Defina a data, o prazo futuro e o local antes de publicar.',GIFT_RESERVED:'Cancele a reserva antes de ocultar.',EVENT_ARCHIVED:'Este evento está arquivado.',NOT_FOUND:'Recurso indisponível.',REASON_REQUIRED:'Informe o motivo da mudança.',CONFIRM_DELETE_EVENT:'Digite o nome exato do evento para confirmar a exclusão.'} as Record<string,string>)[error.message]||'Não foi possível salvar. Confira os campos e tente novamente.')
 return result
}
