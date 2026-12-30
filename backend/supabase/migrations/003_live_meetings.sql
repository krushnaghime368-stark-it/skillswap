-- Live meeting metadata for the existing sessions table. Existing schedules,
-- durations, hosts and participant RLS remain in place.
alter table public.sessions
  add column if not exists meeting_room_id text;

update public.sessions
set meeting_room_id = 'skillswap-' || replace(gen_random_uuid()::text, '-', '')
where meeting_room_id is null or btrim(meeting_room_id) = '';

alter table public.sessions
  alter column meeting_room_id set not null;

create unique index if not exists sessions_meeting_room_id_key
  on public.sessions (meeting_room_id);

-- Preserve the existing scheduled/completed/cancelled workflow while recording
-- each participant's completion confirmation in the status itself.
alter table public.sessions drop constraint if exists sessions_status_check;
alter table public.sessions add constraint sessions_status_check
  check (status in ('scheduled', 'host_completed', 'partner_completed', 'completed', 'cancelled'));

create or replace function public.confirm_session_completion(p_session_id uuid)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  current_status text;
  next_status text;
begin
  select status into current_status
  from public.sessions
  where id = p_session_id
    and (host_id = auth.uid() or partner_id = auth.uid())
  for update;

  if not found then
    raise exception 'Session not found or access denied' using errcode = '42501';
  end if;

  if current_status = 'scheduled' then
    update public.sessions
    set status = case when host_id = auth.uid() then 'host_completed' else 'partner_completed' end
    where id = p_session_id
    returning status into next_status;
  elsif current_status = 'host_completed' and exists (
    select 1 from public.sessions where id = p_session_id and partner_id = auth.uid()
  ) then
    next_status := 'completed';
  elsif current_status = 'partner_completed' and exists (
    select 1 from public.sessions where id = p_session_id and host_id = auth.uid()
  ) then
    next_status := 'completed';
  else
    raise exception 'Session completion cannot be confirmed in its current state';
  end if;

  if next_status = 'completed' then
    update public.sessions set status = 'completed' where id = p_session_id;
  end if;
  return next_status;
end;
$$;

revoke all on function public.confirm_session_completion(uuid) from public;
grant execute on function public.confirm_session_completion(uuid) to authenticated;
