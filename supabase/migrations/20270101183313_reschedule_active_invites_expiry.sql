-- Preserve existing active links when their organizer reschedules an event.
-- Change only the already-authorized save_event branch; no records are modified
-- by this migration itself. Existing function ownership/grants are preserved.
do $patch$
declare
  original text := pg_get_functiondef('public.organizer_action(text,jsonb)'::regprocedure);
  marker text := $marker$  update public.events set title=data->>'title',host_name=data->>'host_name',age=nullif(data->>'age','')::int,$marker$;
  addition text := $addition$  -- The event row and its owner have already been checked and locked.
  if (ev.start_at is distinct from nullif(data->>'start_at','')::timestamptz
      or ev.end_at is distinct from nullif(data->>'end_at','')::timestamptz)
     and nullif(data->>'start_at','') is not null then
   update private.invite_tokens t
    set expires_at=coalesce(nullif(data->>'end_at','')::timestamptz,nullif(data->>'start_at','')::timestamptz)+interval '24 hours'
    from public.guests gg
    where t.guest_id=gg.id and gg.event_id=eid and gg.active
      and t.revoked_at is null and t.expires_at>clock_timestamp();
  end if;
$addition$;
begin
  if strpos(original, marker)=0 or strpos(original, 'The event row and its owner have already been checked and locked.')>0 then
    raise exception 'Unexpected organizer_action definition';
  end if;
  execute replace(original, marker, addition||marker);
end
$patch$;
