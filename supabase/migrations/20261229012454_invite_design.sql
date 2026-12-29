alter table public.events add column design jsonb;
create function public.save_design(event_id uuid, design jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
declare photo text;
begin
 if design is not null then
  if jsonb_typeof(design)<>'object' or not (design ?& array['background','accent','font','photos'])
    or design - array['background','accent','font','photos'] <> '{}'::jsonb
    or coalesce(design->>'background','') !~ '^#[0-9a-fA-F]{6}$'
    or coalesce(design->>'accent','') !~ '^#[0-9a-fA-F]{6}$'
    or coalesce(design->>'font','') not in ('classic','modern','book','type')
    or jsonb_typeof(design->'photos')<>'array' or jsonb_array_length(design->'photos')>3
  then raise exception 'INVALID_DESIGN'; end if;
  for photo in select jsonb_array_elements_text(design->'photos') loop
    if photo is null or length(photo)>180000 or left(photo,27)<>'data:image/jpeg;base64,/9j/' or photo !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$' then raise exception 'INVALID_PHOTO'; end if;
  end loop;
 end if;
 update public.events e set design=$2 where e.id=$1 and e.owner_id=auth.uid() and e.status<>'archived';
 if not found then raise exception 'NOT_FOUND'; end if;
 return true;
end $$;
revoke all on function public.save_design(uuid,jsonb) from public,anon;
grant execute on function public.save_design(uuid,jsonb) to authenticated;

-- Add the design only after the existing guest authorization checks.
do $$
declare original text:=pg_get_functiondef('public.invitation_action(text,text,jsonb)'::regprocedure);
        target text:='''reservations_enabled'',ev.reservations_enabled)';
begin
 if strpos(original,target)=0 then raise exception 'Unexpected invitation function'; end if;
 execute replace(original,target,'''reservations_enabled'',ev.reservations_enabled,''design'',ev.design)');
end $$;
