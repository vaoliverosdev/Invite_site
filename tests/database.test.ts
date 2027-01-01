import {beforeAll,afterAll,describe,it,expect} from 'vitest'
import {PGlite} from '@electric-sql/pglite'
import migration from '../supabase/migrations/20261229002337_initial.sql?raw'
import designMigration from '../supabase/migrations/20261229012454_invite_design.sql?raw'
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002'
const hash1='a'.repeat(64),hash2='b'.repeat(64),hash3='c'.repeat(64)
let db:PGlite,eid:string,g1:string,g2:string,gift:string
async function as(role:string,uid=''){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role '+role)}
async function admin(action:string,data:Record<string,unknown>){return (await db.query<{result:any}>('select public.organizer_action($1,$2::jsonb) result',[action,JSON.stringify(data)])).rows[0].result}
async function guest(hash:string,action:string,data:Record<string,unknown>={}){return (await db.query<{result:any}>('select public.invitation_action($1,$2,$3::jsonb) result',[hash,action,JSON.stringify(data)])).rows[0].result}
async function issue(id:string,hash:string){return db.query('select public.issue_invite($1,$2,$3)',[A,id,hash])}
describe('PostgreSQL / MVP security and persistence',()=>{
 beforeAll(async()=>{db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;insert into auth.users values ('${A}'), ('${B}');`);await db.exec(migration);await db.exec(designMigration)},30000)
 afterAll(async()=>{await db?.close()})
 it('creates an event and denies publishing incomplete draft',async()=>{await as('authenticated',A);eid=(await admin('create_event',{title:'Teste',host_name:'Demo',age:19})).id;await expect(admin('publish',{event_id:eid})).rejects.toThrow();await admin('save_event',{event_id:eid,title:'Teste',host_name:'Demo',age:19,description:'Teste',venue:'Local de teste',instructions:'Cada convidado paga seu próprio rodízio.',start_at:'2099-01-10T20:00:00Z',rsvp_deadline_at:'2099-01-09T20:00:00Z',timezone:'America/Sao_Paulo',theme:'midnight',reservations_enabled:true,gifts_enabled:true});g1=(await admin('add_guest',{event_id:eid,name:'Pessoa A',max_companions:1})).id;g2=(await admin('add_guest',{event_id:eid,name:'Pessoa B'})).id;gift=(await admin('save_gift',{event_id:eid,name:'Livro'})).id})
 it('isolates organizers and denies direct anon/privileged RPC access',async()=>{await as('authenticated',B);expect((await db.query('select * from public.events')).rows).toHaveLength(0);await expect(admin('archive',{event_id:eid})).rejects.toThrow('NOT_FOUND');await expect(db.query("update public.guests set rsvp_status='confirmed'")).rejects.toThrow();await expect(guest(hash1,'view')).rejects.toThrow('permission denied');await as('anon');await expect(db.query('select * from public.guests')).rejects.toThrow('permission denied')})
 it('issues tokens, hides draft, publishes, returns minimal view',async()=>{await as('service_role');await issue(g1,hash1);await issue(g2,hash2);await expect(guest(hash1,'view')).rejects.toThrow('INVITE_UNAVAILABLE');await as('authenticated',A);await admin('publish',{event_id:eid});await as('service_role');const view=await guest(hash1,'view');expect(view.guest.name).toBe('Pessoa A');expect(view.guest.id).toBeUndefined();expect(view.event.owner_id).toBeUndefined();expect(view.gifts).toHaveLength(1);expect(view.event.instructions).toBe('Cada convidado paga seu próprio rodízio.')})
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
 it('enforces deadline and archive',async()=>{await as('authenticated',A);await admin('save_event',{event_id:eid,title:'Teste',host_name:'Demo',age:19,description:'Teste',venue:'Local de teste',start_at:'2099-01-10T20:00:00Z',rsvp_deadline_at:'2000-01-01T00:00:00Z',timezone:'America/Sao_Paulo',theme:'midnight',reservations_enabled:true,gifts_enabled:true});await as('service_role');await expect(guest(hash3,'rsvp',{status:'confirmed',companions:0})).rejects.toThrow('RSVP_CLOSED');expect((await guest(hash3,'view')).can_respond).toBe(false);await as('authenticated',A);await admin('archive',{event_id:eid});await as('service_role');await expect(guest(hash3,'view')).rejects.toThrow('INVITE_UNAVAILABLE')})
})
