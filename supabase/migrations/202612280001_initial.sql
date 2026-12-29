-- Invitations MVP. Run only against a reviewed Supabase project.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.events (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id),
 title text not null check (char_length(btrim(title)) between 1 and 120),
 host_name text not null check (char_length(btrim(host_name)) between 1 and 80),
 age integer check (age between 0 and 150),
 description text not null default '' check (char_length(description)<=4000),
 venue text not null default '' check (char_length(venue)<=300),
 map_url text check (map_url is null or (char_length(map_url)<=2048 and map_url ~* '^https?://[^[:space:]]+$')),
 instructions text not null default '' check (char_length(instructions)<=2000),
 start_at timestamptz, end_at timestamptz, rsvp_deadline_at timestamptz,
 timezone text not null default 'America/Sao_Paulo',
 theme text not null default 'midnight' check(theme in ('midnight','garden','paper')),
 status text not null default 'draft' check(status in ('draft','published','archived')),
 gifts_enabled boolean not null default true,
 reservations_enabled boolean not null default false,
 created_at timestamptz not null default now(),
 check(end_at is null or (start_at is not null and end_at>start_at)),
 check(rsvp_deadline_at is null or (start_at is not null and rsvp_deadline_at<=start_at)),
 check(status<>'published' or (start_at is not null and rsvp_deadline_at is not null and btrim(venue)<>'' and btrim(description)<>''))
);
create index events_owner on public.events(owner_id);
create table public.guests (
 id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events(id),
 name text not null check(char_length(btrim(name)) between 1 and 120),
 active boolean not null default true,
 max_companions integer not null default 0 check(max_companions between 0 and 10),
 companions integer not null default 0 check(companions>=0 and companions<=max_companions),
 rsvp_status text not null default 'pending' check(rsvp_status in ('pending','confirmed','declined')),
 responded_at timestamptz, created_at timestamptz not null default now(),
 check(rsvp_status='confirmed' or companions=0), unique(event_id,id)
);
create index guests_event on public.guests(event_id,active,rsvp_status);
create table private.invite_tokens (
 guest_id uuid primary key references public.guests(id),
 token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz not null, revoked_at timestamptz, issued_at timestamptz not null default now()
);
create table public.gifts (
 id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events(id),
 name text not null check(char_length(btrim(name)) between 1 and 120),
 description text not null default '' check(char_length(description)<=1000),
 price_cents integer check(price_cents>=0),
 product_url text check(product_url is null or (char_length(product_url)<=2048 and product_url ~* '^https?://[^[:space:]]+$')),
 visible boolean not null default true, created_at timestamptz not null default now(), unique(event_id,id)
);
create index gifts_event on public.gifts(event_id);
create table public.gift_reservations (
 gift_id uuid primary key, event_id uuid not null, guest_id uuid not null, created_at timestamptz not null default now(),
 foreign key(event_id,gift_id) references public.gifts(event_id,id),
 foreign key(event_id,guest_id) references public.guests(event_id,id)
);
create index reservation_guest on public.gift_reservations(event_id,guest_id);
create table public.messages (
 event_id uuid not null, guest_id uuid primary key, content text not null check(char_length(btrim(content)) between 1 and 1000),
 updated_at timestamptz not null default now(),
 foreign key(event_id,guest_id) references public.guests(event_id,id)
);
create table public.audit_events (
 id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events(id),
 action text not null, actor_id uuid, guest_id uuid, created_at timestamptz not null default now(),
 detail text check(char_length(detail)<=250)
);
create table private.rate_limits (bucket text primary key, window_start timestamptz not null, hits integer not null);
do $$ declare t text; begin
 foreach t in array array['events','guests','gifts','gift_reservations','messages','audit_events'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 if t='events' then
 execute 'create policy owner_read on public.events for select to authenticated using (owner_id=(select auth.uid()))';
 else
 execute format('create policy owner_read on public.%I for select to authenticated using (exists(select 1 from public.events e where e.id=%I.event_id and e.owner_id=(select auth.uid())))',t,t);
 end if;
 end loop;
end $$;
alter table private.invite_tokens enable row level security;
alter table private.rate_limits enable row level security;
revoke all on all tables in schema private from public, anon, authenticated;

-- Every organizer modification is server-authorized; no direct client writes.
create function public.organizer_action(action text, data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); ev public.events%rowtype; g public.guests%rowtype; gift public.gifts%rowtype; result jsonb; eid uuid;
begin
 if actor is null then raise exception 'AUTH_REQUIRED'; end if;
 if action='create_event' then
  insert into public.events(owner_id,title,host_name,age) values(actor,data->>'title',data->>'host_name',nullif(data->>'age','')::int) returning * into ev;
  return to_jsonb(ev);
 end if;
 eid:=(data->>'event_id')::uuid;
 select * into ev from public.events where id=eid and owner_id=actor for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 if action='metadata' then
  return coalesce((select jsonb_agg(jsonb_build_object('guest_id',t.guest_id,'issued_at',t.issued_at,'expires_at',t.expires_at,'revoked_at',t.revoked_at)) from private.invite_tokens t join public.guests gg on gg.id=t.guest_id where gg.event_id=eid),'[]'::jsonb);
 end if;
 if ev.status='archived' then raise exception 'EVENT_ARCHIVED'; end if;
 case action
 when 'save_event' then
  if not exists(select 1 from pg_catalog.pg_timezone_names where name=data->>'timezone') then raise exception 'INVALID_TIMEZONE'; end if;
  update public.events set title=data->>'title',host_name=data->>'host_name',age=nullif(data->>'age','')::int,
   description=coalesce(data->>'description',''),venue=coalesce(data->>'venue',''),map_url=nullif(data->>'map_url',''),instructions=coalesce(data->>'instructions',''),
   start_at=nullif(data->>'start_at','')::timestamptz,end_at=nullif(data->>'end_at','')::timestamptz,rsvp_deadline_at=nullif(data->>'rsvp_deadline_at','')::timestamptz,
   timezone=data->>'timezone',theme=data->>'theme',gifts_enabled=coalesce((data->>'gifts_enabled')::boolean,true),reservations_enabled=coalesce((data->>'reservations_enabled')::boolean,false)
   where id=eid returning * into ev;
  if not ev.gifts_enabled or not ev.reservations_enabled then delete from public.gift_reservations where event_id=eid; end if;
  return to_jsonb(ev);
 when 'publish' then
  if ev.status<>'draft' or ev.start_at is null or ev.start_at<=clock_timestamp() or ev.rsvp_deadline_at is null or ev.rsvp_deadline_at<=clock_timestamp() then raise exception 'INVALID_EVENT'; end if;
  update public.events set status='published' where id=eid returning * into ev;
 when 'archive' then
  update public.events set status='archived' where id=eid returning * into ev;
 when 'add_guest' then
  insert into public.guests(event_id,name,max_companions) values(eid,data->>'name',coalesce((data->>'max_companions')::int,0)) returning * into g;
  return to_jsonb(g);
 when 'update_guest','admin_rsvp','deactivate_guest','revoke_invite' then
  select * into g from public.guests where event_id=eid and id=(data->>'guest_id')::uuid for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if action='update_guest' then
   update public.guests set name=data->>'name',max_companions=(data->>'max_companions')::int where id=g.id returning * into g;
  elsif action='admin_rsvp' then
   if char_length(btrim(coalesce(data->>'reason',''))) not between 1 and 250 then raise exception 'REASON_REQUIRED'; end if;
   update public.guests set rsvp_status=data->>'status',companions=coalesce((data->>'companions')::int,0),responded_at=clock_timestamp() where id=g.id returning * into g;
   if g.rsvp_status<>'confirmed' then delete from public.gift_reservations where guest_id=g.id; end if;
  elsif action='deactivate_guest' then
   update public.guests set active=false where id=g.id returning * into g;
   delete from public.gift_reservations where guest_id=g.id;
   update private.invite_tokens set revoked_at=clock_timestamp() where guest_id=g.id;
  else
   update private.invite_tokens set revoked_at=clock_timestamp() where guest_id=g.id;
  end if;
  insert into public.audit_events(event_id,actor_id,guest_id,action,detail) values(eid,actor,g.id,action,case when action='admin_rsvp' then data->>'reason' end);
  return to_jsonb(g);
 when 'save_gift' then
  if data->>'gift_id' is null then
   insert into public.gifts(event_id,name,description,price_cents,product_url) values(eid,data->>'name',coalesce(data->>'description',''),nullif(data->>'price_cents','')::int,nullif(data->>'product_url','')) returning * into gift;
  else
   update public.gifts set name=data->>'name',description=coalesce(data->>'description',''),price_cents=nullif(data->>'price_cents','')::int,product_url=nullif(data->>'product_url','') where event_id=eid and id=(data->>'gift_id')::uuid returning * into gift;
   if not found then raise exception 'NOT_FOUND'; end if;
  end if;
  return to_jsonb(gift);
 when 'toggle_gift' then
  select * into gift from public.gifts where event_id=eid and id=(data->>'gift_id')::uuid for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if gift.visible and exists(select 1 from public.gift_reservations where gift_id=gift.id) then raise exception 'GIFT_RESERVED'; end if;
  update public.gifts set visible=not visible where id=gift.id returning * into gift;
  return to_jsonb(gift);
 when 'release_gift' then
  delete from public.gift_reservations where event_id=eid and gift_id=(data->>'gift_id')::uuid;
 else raise exception 'INVALID_ACTION';
 end case;
 insert into public.audit_events(event_id,actor_id,action) values(eid,actor,action);
 return to_jsonb(ev);
end $$;
revoke execute on function public.organizer_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.organizer_action(text,jsonb) to authenticated;

-- Edge validates admin JWT using Auth before calling this service-only function.
create function public.issue_invite(actor uuid, guest uuid, hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare ev public.events%rowtype; g public.guests%rowtype; exp timestamptz;
begin
 select e.* into ev from public.events e join public.guests gg on gg.event_id=e.id where gg.id=guest and e.owner_id=actor for update of e;
 if not found or ev.status='archived' or ev.start_at is null then raise exception 'NOT_FOUND'; end if;
 select * into g from public.guests where id=guest and event_id=ev.id for update;
 if not found or not g.active then raise exception 'NOT_FOUND'; end if;
 exp:=coalesce(ev.end_at,ev.start_at)+interval '24 hours';
 if exp<=clock_timestamp() then raise exception 'INVALID_EVENT'; end if;
 insert into private.invite_tokens(guest_id,token_hash,expires_at) values(guest,hash,exp)
 on conflict(guest_id) do update set token_hash=excluded.token_hash,expires_at=excluded.expires_at,revoked_at=null,issued_at=clock_timestamp();
 insert into public.audit_events(event_id,actor_id,guest_id,action) values(ev.id,actor,guest,'issue_or_rotate');
 return jsonb_build_object('expires_at',exp);
end $$;
revoke execute on function public.issue_invite(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.issue_invite(uuid,uuid,text) to service_role;

-- Durable, fixed-window limits. Unknown tokens share a bucket to avoid unbounded rows.
create function public.invite_rate(hash text, mutation boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare bucket_key text; counted integer; lim integer; ts timestamptz:=clock_timestamp();
begin
 bucket_key:=case when exists(select 1 from private.invite_tokens where token_hash=hash) then hash else 'unknown' end || case when mutation then ':write' else ':read' end;
 lim:=case when bucket_key like 'unknown:%' then 90 when mutation then 15 else 60 end;
 insert into private.rate_limits(bucket,window_start,hits) values(bucket_key,ts,1)
 on conflict(bucket) do update set hits=case when private.rate_limits.window_start<=ts-interval '1 minute' then 1 else least(private.rate_limits.hits+1,1000000) end,
 window_start=case when private.rate_limits.window_start<=ts-interval '1 minute' then ts else private.rate_limits.window_start end
 returning hits into counted;
 return counted<=lim;
end $$;
revoke execute on function public.invite_rate(text,boolean) from public,anon,authenticated;
grant execute on function public.invite_rate(text,boolean) to service_role;

create function public.invitation_action(hash text, action text, data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare ev public.events%rowtype; g public.guests%rowtype; t private.invite_tokens%rowtype; gift public.gifts%rowtype; can_respond boolean; state text; n int; r jsonb;
begin
 select tt.* into t from private.invite_tokens tt where tt.token_hash=hash;
 if not found then raise exception 'INVITE_UNAVAILABLE'; end if;
 select e.* into ev from public.events e join public.guests gg on gg.event_id=e.id where gg.id=t.guest_id for update of e;
 select * into g from public.guests where id=t.guest_id for update;
 select * into t from private.invite_tokens where guest_id=g.id for update;
 if not found or t.token_hash<>hash or t.revoked_at is not null or t.expires_at<=clock_timestamp() or not g.active or ev.status<>'published' then raise exception 'INVITE_UNAVAILABLE'; end if;
 can_respond:=clock_timestamp()<ev.rsvp_deadline_at;
 if action<>'view' and not can_respond then raise exception 'RSVP_CLOSED'; end if;
 case action
 when 'view' then null;
 when 'rsvp' then
  state:=data->>'status'; n:=coalesce((data->>'companions')::int,0);
  if state is null or state not in ('confirmed','declined') or n<0 or n>g.max_companions or (state='declined' and n<>0) then raise exception 'INVALID_INPUT'; end if;
  if state<>g.rsvp_status or n<>g.companions then
   update public.guests set rsvp_status=state,companions=n,responded_at=clock_timestamp() where id=g.id returning * into g;
  end if;
  if state='declined' then delete from public.gift_reservations where guest_id=g.id; end if;
 when 'reserve','cancel' then
  if not ev.gifts_enabled or not ev.reservations_enabled or g.rsvp_status<>'confirmed' then raise exception 'RSVP_REQUIRED'; end if;
  select * into gift from public.gifts where id=(data->>'gift_id')::uuid and event_id=ev.id and visible for update;
  if not found then raise exception 'GIFT_UNAVAILABLE'; end if;
  if action='reserve' then
   insert into public.gift_reservations(gift_id,event_id,guest_id) values(gift.id,ev.id,g.id) on conflict(gift_id) do nothing;
   if not exists(select 1 from public.gift_reservations where gift_id=gift.id and guest_id=g.id) then raise exception 'GIFT_UNAVAILABLE'; end if;
  else delete from public.gift_reservations where gift_id=gift.id and guest_id=g.id;
  end if;
 when 'message' then
  insert into public.messages(event_id,guest_id,content) values(ev.id,g.id,btrim(data->>'content'))
  on conflict(guest_id) do update set content=excluded.content,updated_at=clock_timestamp();
 else raise exception 'INVALID_ACTION';
 end case;
 select coalesce(jsonb_agg(jsonb_build_object('id',gg.id,'name',gg.name,'description',gg.description,'price_cents',gg.price_cents,'product_url',gg.product_url,'reserved',rr.gift_id is not null,'mine',coalesce(rr.guest_id=g.id,false)) order by gg.created_at),'[]'::jsonb) into r
 from public.gifts gg left join public.gift_reservations rr on rr.gift_id=gg.id where gg.event_id=ev.id and gg.visible and ev.gifts_enabled;
 return jsonb_build_object(
 'event',jsonb_build_object('title',ev.title,'host_name',ev.host_name,'age',ev.age,'description',ev.description,'venue',ev.venue,'map_url',ev.map_url,'instructions',ev.instructions,'start_at',ev.start_at,'end_at',ev.end_at,'rsvp_deadline_at',ev.rsvp_deadline_at,'timezone',ev.timezone,'theme',ev.theme,'reservations_enabled',ev.reservations_enabled),
 'guest',jsonb_build_object('name',g.name,'rsvp_status',g.rsvp_status,'companions',g.companions,'max_companions',g.max_companions),
 'gifts',r,'can_respond',can_respond,'message',(select content from public.messages where guest_id=g.id));
end $$;
revoke execute on function public.invitation_action(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.invitation_action(text,text,jsonb) to service_role;
