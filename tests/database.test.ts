import delivery from '../supabase/migrations/20270102003824_guest_delivery.sql?raw'
import {beforeAll,afterAll,describe,it,expect} from 'vitest'
import {PGlite} from '@electric-sql/pglite'
import migration from '../supabase/migrations/20261229002337_initial.sql?raw'
import designMigration from '../supabase/migrations/20261229012454_invite_design.sql?raw'
import expiryMigration from '../supabase/migrations/20270101183313_reschedule_active_invites_expiry.sql?raw'
import deleteMigration from '../supabase/migrations/20270101185335_owner_confirmed_event_deletion.sql?raw'
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002'
const hash1='a'.repeat(64),hash2='b'.repeat(64),hash3='c'.repeat(64)
let db:PGlite,eid:string,g1:string,g2:string,gift:string
async function as(role:string,uid=''){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role '+role)}
async function admin(action:string,data:Record<string,unknown>){return (await db.query<{result:any}>('select public.organizer_action($1,$2::jsonb) result',[action,JSON.stringify(data)])).rows[0].result}
async function guest(hash:string,action:string,data:Record<string,unknown>={}){return (await db.query<{result:any}>('select public.invitation_action($1,$2,$3::jsonb) result',[hash,action,JSON.stringify(data)])).rows[0].result}
async function issue(id:string,hash:string){return db.query('select public.issue_invite($1,$2,$3)',[A,id,hash])}
describe('PostgreSQL / MVP security and persistence',()=>{
 beforeAll(async()=>{db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;insert into auth.users values ('${A}'), ('${B}');`);await db.exec(migration);await db.exec(designMigration);await db.exec(expiryMigration);await db.exec(deleteMigration);await db.exec(delivery)},30000)
 afterAll(async()=>{await db?.close()})
 it('creates an event and denies publishing incomplete draft',async()=>{await as('authenticated',A);eid=(await admin('create_event',{title:'Teste',host_name:'Demo',age:19})).id;await expect(admin('publish',{event_id:eid})).rejects.toThrow();await admin('save_event',{event_id:eid,title:'Teste',host_name:'Demo',age:19,description:'Teste',venue:'Local de teste',instructions:'Cada convidado paga seu próprio rodízio.',start_at:'2099-01-10T20:00:00Z',rsvp_deadline_at:'2099-01-09T20:00:00Z',timezone:'America/Sao_Paulo',theme:'midnight',reservations_enabled:true,gifts_enabled:true});g1=(await admin('add_guest',{event_id:eid,name:'Pessoa A',max_companions:1})).id;g2=(await admin('add_guest',{event_id:eid,name:'Pessoa B'})).id;gift=(await admin('save_gift',{event_id:eid,name:'Livro'})).id})
 it('isolates organizers and denies direct anon/privileged RPC access',async()=>{await as('authenticated',B);expect((await db.query('select * from public.events')).rows).toHaveLength(0);await expect(admin('archive',{event_id:eid})).rejects.toThrow('NOT_FOUND');await expect(db.query("update public.guests set rsvp_status='confirmed'")).rejects.toThrow();await expect(guest(hash1,'view')).rejects.toThrow('permission denied');await as('anon');await expect(db.query('select * from public.guests')).rejects.toThrow('permission denied')})
 it('issues tokens, hides draft, publishes, returns minimal view',async()=>{await as('service_role');await issue(g1,hash1);await issue(g2,hash2);await expect(guest(hash1,'view')).rejects.toThrow('INVITE_UNAVAILABLE');await as('authenticated',A);await admin('publish',{event_id:eid});await as('service_role');const view=await guest(hash1,'view');expect(view.guest.name).toBe('Pessoa A');expect(view.guest.id).toBeUndefined();expect(view.event.owner_id).toBeUndefined();expect(view.gifts).toHaveLength(1);expect(view.event.instructions).toBe('Cada convidado paga seu próprio rodízio.')})
 it('imports once, rejects bad batches atomically and tracks only the current link',async()=>{
  const batch={event_id:eid,rows:['Ana','ANA','Pessoa A'].map(name=>({name,max_companions:2}))}
  await as('authenticated',B);await expect(admin('bulk_guests',batch)).rejects.toThrow('NOT_FOUND')
  await as('authenticated',A)
  await expect(admin('bulk_guests',{...batch,rows:[...batch.rows,{name:'B',max_companions:11}]})).rejects.toThrow('INVALID_BATCH')
  expect(await admin('bulk_guests',batch)).toEqual({added:1})
  expect(await admin('bulk_guests',batch)).toEqual({added:0})
  const meta=async()=> (await admin('metadata',{event_id:eid})).find((m:any)=>m.guest_id===g1)
  const args={event_id:eid,guest_id:g1,issued_at:(await meta()).issued_at,sent:true}
  await admin('mark_sent',args);expect((await meta()).sent_at).toBeTruthy()
  await admin('mark_sent',{...args,sent:false});expect((await meta()).sent_at).toBeNull()
  await admin('mark_sent',args);await as('service_role');await issue(g1,hash1)
  await as('authenticated',A);expect((await meta()).sent_at).toBeNull()
  await expect(admin('mark_sent',args)).rejects.toThrow('STALE_LINK')
 })
 it('restricts design changes to owner and returns the design to a valid guest',async()=>{
  const design={background:'#102233',accent:'#ffeebb',font:'modern',photos:['data:image/jpeg;base64,/9j/AA==']}
  const save=(d:unknown)=>db.query('select public.save_design($1,$2::jsonb)',[eid,JSON.stringify(d)])
  await as('authenticated',B);await expect(save(design)).rejects.toThrow('NOT_FOUND')
  await as('authenticated',A);await expect(save({...design,photos:['https://invalid']})).rejects.toThrow('INVALID_PHOTO')
  await as('service_role');expect((await guest(hash1,'view')).event.design).toBeNull();await as('authenticated',A);await save(design);await as('service_role');expect((await guest(hash1,'view')).event.design).toEqual(design)
 })
 it('persists RSVP, idempotently, and rejects invalid companions',async()=>{await as('service_role');await guest(hash1,'rsvp',{status:'confirmed',companions:1});await guest(hash1,'rsvp',{status:'confirmed',companions:1});await expect(guest(hash1,'rsvp',{status:'confirmed',companions:2})).rejects.toThrow('INVALID_INPUT');expect((await guest(hash1,'view')).guest.companions).toBe(1);expect((await guest(hash2,'view')).guest.rsvp_status).toBe('pending')})

 it('preserves optional gift descriptions, indicative prices and links while respecting list/item visibility',async()=>{
  await as('authenticated',A)
  await admin('save_gift',{event_id:eid,gift_id:gift,name:'Livro',description:'Edição de teste',price_cents:2500,product_url:'https://example.invalid/livro'})
  await admin('toggle_gift',{event_id:eid,gift_id:gift})
  await as('service_role');expect((await guest(hash1,'view')).gifts).toEqual([])
  await as('authenticated',A);await admin('toggle_gift',{event_id:eid,gift_id:gift})
  const ev=(await db.query('select * from public.events where id=$1',[eid])).rows[0] as Record<string,unknown>
  await admin('save_event',{...ev,event_id:eid,gifts_enabled:false})
  await as('service_role');expect((await guest(hash1,'view')).gifts).toEqual([])
  await as('authenticated',A);await admin('save_event',{...ev,event_id:eid,gifts_enabled:true})
  await as('service_role');expect((await guest(hash1,'view')).gifts[0]).toMatchObject({name:'Livro',description:'Edição de teste',price_cents:2500,product_url:'https://example.invalid/livro'})
 })
 it('reserves one gift, protects holder identity, releases on decline',async()=>{await as('service_role');await guest(hash2,'rsvp',{status:'confirmed',companions:0});await guest(hash1,'reserve',{gift_id:gift});await expect(guest(hash2,'reserve',{gift_id:gift})).rejects.toThrow('GIFT_UNAVAILABLE');const view=await guest(hash2,'view');expect(view.gifts[0].reserved).toBe(true);expect(view.gifts[0].mine).toBe(false);expect(view.gifts[0].guest_id).toBeUndefined();await guest(hash1,'rsvp',{status:'declined',companions:0});expect((await guest(hash2,'reserve',{gift_id:gift})).gifts[0].mine).toBe(true)})
 it('rotates token and preserves response; private message remains scoped',async()=>{await as('service_role');await issue(g1,hash3);await expect(guest(hash1,'view')).rejects.toThrow('INVITE_UNAVAILABLE');expect((await guest(hash3,'view')).guest.rsvp_status).toBe('declined');await guest(hash3,'message',{content:'Parabéns!'});await guest(hash3,'message',{content:'Recado atualizado'});expect((await guest(hash3,'view')).message).toBe('Recado atualizado');expect((await guest(hash2,'view')).message).toBeNull();await as('authenticated',A);const inbox=(await db.query('select * from public.messages')).rows;expect(inbox).toHaveLength(1);expect(inbox[0]).toMatchObject({guest_id:g1,content:'Recado atualizado'});await as('authenticated',B);expect((await db.query('select * from public.messages')).rows).toHaveLength(0);await as('anon');await expect(db.query('select * from public.messages')).rejects.toThrow('permission denied')})

 it('allows manual RSVP correction with companions and keeps an audit reason',async()=>{
  await as('authenticated',A)
  await expect(admin('admin_rsvp',{event_id:eid,guest_id:g1,status:'confirmed',companions:1,reason:''})).rejects.toThrow('REASON_REQUIRED')
  expect(await admin('admin_rsvp',{event_id:eid,guest_id:g1,status:'confirmed',companions:1,reason:'Correção fictícia'})).toMatchObject({rsvp_status:'confirmed',companions:1})
  await expect(admin('update_guest',{event_id:eid,guest_id:g1,name:'Pessoa A',max_companions:0})).rejects.toThrow()
  const audit=(await db.query('select detail from public.audit_events where event_id=$1 and action=$2',[eid,'admin_rsvp'])).rows
  expect(audit).toContainEqual({detail:'Correção fictícia'})
 })
 it('reschedules only active nonrevoked unexpired tokens and rolls back with an invalid event edit',async()=>{
  await as('authenticated',A)
  const x=(await admin('create_event',{title:'Teste de reagendamento',host_name:'Demo'})).id
  const fields={event_id:x,title:'Teste de reagendamento',host_name:'Demo',description:'Teste',venue:'Local de teste',start_at:'2099-01-11T22:00:00Z',end_at:'2099-01-12T00:00:00Z',rsvp_deadline_at:'2099-01-10T22:00:00Z',timezone:'America/Sao_Paulo',theme:'midnight',gifts_enabled:true,reservations_enabled:false}
  await admin('save_event',fields)
  const active=(await admin('add_guest',{event_id:x,name:'Ativo'})).id
  const revoked=(await admin('add_guest',{event_id:x,name:'Revogado'})).id
  const expired=(await admin('add_guest',{event_id:x,name:'Expirado'})).id
  const inactive=(await admin('add_guest',{event_id:x,name:'Inativo'})).id
  await admin('publish',{event_id:x})
  await as('service_role');await issue(active,'d'.repeat(64));await issue(revoked,'e'.repeat(64));await issue(expired,'f'.repeat(64));await issue(inactive,'1'.repeat(64))
  await as('authenticated',A);await admin('revoke_invite',{event_id:x,guest_id:revoked});await admin('deactivate_guest',{event_id:x,guest_id:inactive})
  await db.exec('reset role');await db.query("update private.invite_tokens set expires_at='2000-01-01T00:00:00Z' where guest_id=$1",[expired])
  await as('authenticated',A)
  const metadata=()=>admin('metadata',{event_id:x}) as Promise<Array<{guest_id:string;expires_at:string;revoked_at:string|null;issued_at:string}>>
  const old=await metadata(),other=await admin('metadata',{event_id:eid})
  const expiry=(rows:typeof old,id:string)=>new Date(rows.find(r=>r.guest_id===id)!.expires_at).toISOString()
  const proposed={...fields,start_at:'2099-01-20T22:00:00Z',end_at:'2099-01-21T00:00:00Z',rsvp_deadline_at:'2099-01-19T22:00:00Z'}
  await as('authenticated',B);await expect(admin('save_event',proposed)).rejects.toThrow('NOT_FOUND')
  await as('authenticated',A);await admin('save_event',{...fields,title:'Novo título'});expect(await metadata()).toEqual(old)
  await expect(admin('save_event',{...proposed,end_at:'2099-01-20T20:00:00Z'})).rejects.toThrow()
  expect(await metadata()).toEqual(old)
  await admin('save_event',proposed)
  const updated=await metadata()
  expect(expiry(updated,active)).toBe('2099-01-22T00:00:00.000Z')
  for(const id of [revoked,expired,inactive])expect(updated.find(r=>r.guest_id===id)).toEqual(old.find(r=>r.guest_id===id))
  expect(updated.find(r=>r.guest_id===active)?.issued_at).toBe(old.find(r=>r.guest_id===active)?.issued_at)
  expect(await admin('metadata',{event_id:eid})).toEqual(other)
  await as('service_role');expect((await guest('d'.repeat(64),'view')).event.start_at).toBeTruthy()
  await expect(guest('e'.repeat(64),'view')).rejects.toThrow('INVITE_UNAVAILABLE')
  await as('anon');await expect(admin('save_event',proposed)).rejects.toThrow('permission denied')
 })
 it('enforces deadline and archive',async()=>{await as('authenticated',A);await admin('save_event',{event_id:eid,title:'Teste',host_name:'Demo',age:19,description:'Teste',venue:'Local de teste',start_at:'2099-01-10T20:00:00Z',rsvp_deadline_at:'2000-01-01T00:00:00Z',timezone:'America/Sao_Paulo',theme:'midnight',reservations_enabled:true,gifts_enabled:true});await as('service_role');await expect(guest(hash3,'rsvp',{status:'confirmed',companions:0})).rejects.toThrow('RSVP_CLOSED');expect((await guest(hash3,'view')).can_respond).toBe(false);await as('authenticated',A);await admin('archive',{event_id:eid});await as('service_role');await expect(guest(hash3,'view')).rejects.toThrow('INVITE_UNAVAILABLE')})
 it('permanently deletes only an explicitly confirmed event owned by the organizer, including all dependent records and invite tokens',async()=>{
  const title='Evento fictício para exclusão'
  const details={title,host_name:'Demo',description:'Teste',venue:'Local fictício',start_at:'2099-01-21T22:00:00Z',end_at:null,rsvp_deadline_at:'2099-01-20T22:00:00Z',timezone:'America/Sao_Paulo',theme:'midnight',gifts_enabled:true,reservations_enabled:true}
  await as('authenticated',A)
  const removed=(await admin('create_event',details)).id
  await admin('save_event',{...details,event_id:removed})
  const guestId=(await admin('add_guest',{event_id:removed,name:'Pessoa fictícia',max_companions:1})).id
  const giftId=(await admin('save_gift',{event_id:removed,name:'Presente fictício'})).id
  const design={background:'#102233',accent:'#ffeebb',font:'modern',photos:['data:image/jpeg;base64,/9j/AA==']}
  await db.query('select public.save_design($1,$2::jsonb)',[removed,JSON.stringify(design)])
  await admin('publish',{event_id:removed})
  await as('service_role')
  const removeHash='2'.repeat(64),survivorHash='3'.repeat(64)
  await issue(guestId,removeHash)
  await guest(removeHash,'rsvp',{status:'confirmed',companions:1})
  await guest(removeHash,'reserve',{gift_id:giftId})
  await guest(removeHash,'message',{content:'Recado fictício'})
  await db.query('select public.invite_rate($1,false)',[removeHash]);await db.query('select public.invite_rate($1,true)',[removeHash])
  await as('authenticated',B)
  const survivor=(await admin('create_event',{...details,title:'Evento que deve permanecer'})).id
  await admin('save_event',{...details,event_id:survivor,title:'Evento que deve permanecer'})
  const survivorGuest=(await admin('add_guest',{event_id:survivor,name:'Pessoa que permanece'})).id
  await admin('publish',{event_id:survivor})
  await as('service_role')
  await db.query('select public.issue_invite($1,$2,$3)',[B,survivorGuest,survivorHash])
  await db.query('select public.invite_rate($1,false)',[survivorHash])
  const request={event_id:removed,confirmation:title,permanent:true}
  await as('authenticated',B)
  await expect(admin('delete_event',request)).rejects.toThrow('NOT_FOUND')
  await as('anon');await expect(admin('delete_event',request)).rejects.toThrow('permission denied')
  await as('authenticated',A)
  await expect(db.query('delete from public.events where id=$1',[removed])).rejects.toThrow('permission denied')
  await expect(admin('delete_event',{event_id:removed,confirmation:title})).rejects.toThrow('CONFIRM_DELETE_EVENT')
  await expect(admin('delete_event',{...request,permanent:false})).rejects.toThrow('CONFIRM_DELETE_EVENT')
  await expect(admin('delete_event',{...request,confirmation:'Outro título'})).rejects.toThrow('CONFIRM_DELETE_EVENT')
  await expect(admin('delete_event',{event_id:survivor,confirmation:'Evento que deve permanecer',permanent:true})).rejects.toThrow('NOT_FOUND')
  await as('service_role')
  expect((await guest(removeHash,'view')).message).toBe('Recado fictício')
  expect((await guest(removeHash,'view')).gifts[0].mine).toBe(true)
  const survivingBefore=await guest(survivorHash,'view')
  await as('authenticated',A)
  expect(await admin('delete_event',request)).toEqual({deleted:true,id:removed})
  expect((await db.query('select id from public.events where id=$1',[removed])).rows).toHaveLength(0)
  await expect(admin('delete_event',request)).rejects.toThrow('NOT_FOUND')
  await as('service_role')
  await expect(guest(removeHash,'view')).rejects.toThrow('INVITE_UNAVAILABLE')
  await expect(guest(removeHash,'rsvp',{status:'confirmed',companions:0})).rejects.toThrow('INVITE_UNAVAILABLE')
  expect(await guest(survivorHash,'view')).toEqual(survivingBefore)
  await db.exec('reset role')
  for(const table of ['guests','gifts','gift_reservations','messages','audit_events'])expect((await db.query('select * from public.'+table+' where event_id=$1',[removed])).rows).toHaveLength(0)
  expect((await db.query('select * from private.invite_tokens where guest_id=$1',[guestId])).rows).toHaveLength(0)
  expect((await db.query('select * from private.rate_limits where bucket in ($1,$2)',[removeHash+':read',removeHash+':write'])).rows).toHaveLength(0)
  expect((await db.query('select * from private.rate_limits where bucket=$1',[survivorHash+':read'])).rows).toHaveLength(1)
  expect((await db.query('select id from public.events where id in ($1,$2)',[eid,survivor])).rows).toHaveLength(2)
 })
 it('supports confirmed deletion of drafts and archived events',async()=>{
  await as('authenticated',A)
  for(const archived of [false,true]){
   const title=archived?'Arquivo fictício':'Rascunho fictício'
   const id=(await admin('create_event',{title,host_name:'Demo'})).id
   if(archived)await admin('archive',{event_id:id})
   expect(await admin('delete_event',{event_id:id,confirmation:title,permanent:true})).toEqual({deleted:true,id})
   expect((await db.query('select id from public.events where id=$1',[id])).rows).toHaveLength(0)
  }
 })

})
