-- Add owner-confirmed permanent deletion to the existing organizer RPC.
-- This migration changes only the function definition; it does not remove any
-- existing event or guest. The owner must explicitly request the action and
-- confirm the selected event title. The existing ownership/locking checks and
-- EXECUTE grants are retained.
do $patch$
declare
  original text := pg_get_functiondef('public.organizer_action(text,jsonb)'::regprocedure);
  marker text := $marker$ if ev.status='archived' then raise exception 'EVENT_ARCHIVED'; end if;$marker$;
  addition text := $addition$ if action='delete_event' then
  -- The actor-owned event has already been selected and locked above.
  if data->'permanent' is distinct from 'true'::jsonb
     or coalesce(btrim(data->>'confirmation'),'') <> btrim(ev.title) then
   raise exception 'CONFIRM_DELETE_EVENT';
  end if;
  -- Only counters tied to current tokens of this event, never the shared bucket.
  delete from private.rate_limits rl using private.invite_tokens t, public.guests gg
   where t.guest_id=gg.id and gg.event_id=eid
     and rl.bucket in (t.token_hash||':read',t.token_hash||':write');
  delete from private.invite_tokens t using public.guests gg
   where t.guest_id=gg.id and gg.event_id=eid;
  delete from public.gift_reservations where event_id=eid;
  delete from public.messages where event_id=eid;
  delete from public.audit_events where event_id=eid;
  delete from public.guests where event_id=eid;
  delete from public.gifts where event_id=eid;
  delete from public.events where id=eid and owner_id=actor;
  if not found then raise exception 'NOT_FOUND'; end if;
  return jsonb_build_object('deleted',true,'id',eid);
 end if;
$addition$;
begin
  if strpos(original,marker)=0 or strpos(original, 'CONFIRM_DELETE_EVENT')>0
     or strpos(original, 'where id=eid and owner_id=actor for update')=0 then
    raise exception 'Unexpected organizer_action definition';
  end if;
  execute replace(original,marker,addition||marker);
end
$patch$;
