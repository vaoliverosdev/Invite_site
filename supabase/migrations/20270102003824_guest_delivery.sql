alter table private.invite_tokens add column sent_at timestamptz;
alter table public.gifts add column display_order integer not null default 100;
do $migration$
declare
 src text:=pg_get_functiondef('public.organizer_action(text,jsonb)'::regprocedure);
 issue text:=pg_get_functiondef('public.issue_invite(uuid,uuid,text)'::regprocedure);
 viewfn text:=pg_get_functiondef('public.invitation_action(text,text,jsonb)'::regprocedure);
begin
 if strpos(src,'when ''add_guest'' then')=0 or strpos(src,'''issued_at'',t.issued_at')=0 or strpos(issue,'issued_at=clock_timestamp()')=0 or strpos(viewfn,'order by gg.created_at')=0 then raise exception 'Unexpected function'; end if;
 src:=replace(src,'''issued_at'',t.issued_at','''issued_at'',t.issued_at,''sent_at'',t.sent_at');
 execute replace(src,'when ''add_guest'' then',$body$
 when 'mark_sent' then
  if ev.status<>'published' or jsonb_typeof(data->'sent') is distinct from 'boolean' then raise exception 'INVALID_INPUT'; end if;
  update private.invite_tokens t set sent_at=case when (data->>'sent')::boolean then coalesce(t.sent_at,clock_timestamp()) else null end
  from public.guests gg where t.guest_id=gg.id and gg.event_id=eid and gg.active and gg.id=(data->>'guest_id')::uuid
  and t.revoked_at is null and t.expires_at>clock_timestamp() and t.issued_at=(data->>'issued_at')::timestamptz;
  if not found then raise exception 'STALE_LINK'; end if;
  return jsonb_build_object('ok',true);
 when 'bulk_guests' then
  if jsonb_typeof(data->'rows') is distinct from 'array' or jsonb_array_length(data->'rows') not between 1 and 200 then raise exception 'INVALID_BATCH'; end if;
  if exists(select 1 from jsonb_array_elements(data->'rows') x where
    jsonb_typeof(x->'name') is distinct from 'string' or char_length(btrim(x->>'name')) not between 1 and 120
    or (x->>'name') ~ '[[:cntrl:]]' or coalesce(x->>'max_companions','') !~ '^(10|[0-9])$') then raise exception 'INVALID_BATCH'; end if;
  with input as (
   select regexp_replace(btrim(x->>'name'),'[[:space:]]+',' ','g') as n,(x->>'max_companions')::int as c,i
   from jsonb_array_elements(data->'rows') with ordinality as items(x,i)
  ), unique_names as (select distinct on (lower(n)) n,c,i from input order by lower(n),i),
  added as (insert into public.guests(event_id,name,max_companions)
   select eid,n,c from unique_names where not exists(select 1 from public.guests gg where gg.event_id=eid and lower(regexp_replace(btrim(gg.name),'[[:space:]]+',' ','g'))=lower(n))
   order by i returning id)
  select jsonb_build_object('added',count(*)) into result from added;
  return result;
 when 'add_guest' then$body$);
 execute replace(issue,'issued_at=clock_timestamp()','issued_at=clock_timestamp(),sent_at=null');
 execute replace(viewfn,'order by gg.created_at','order by gg.display_order,gg.created_at,gg.id');
end $migration$;
