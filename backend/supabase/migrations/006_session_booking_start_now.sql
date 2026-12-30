-- Mark immediate sessions and enforce accepted-exchange membership at the DB
-- boundary. Existing session rows remain intact and default to scheduled.
alter table public.sessions
  add column if not exists session_kind text not null default 'scheduled';

alter table public.sessions drop constraint if exists sessions_session_kind_check;
alter table public.sessions add constraint sessions_session_kind_check
  check (session_kind in ('scheduled', 'instant'));

create unique index if not exists sessions_one_active_instant_per_exchange
  on public.sessions(exchange_request_id)
  where session_kind = 'instant' and status in ('scheduled', 'host_completed', 'partner_completed');

create unique index if not exists sessions_no_duplicate_exchange_start
  on public.sessions(exchange_request_id, starts_at)
  where exchange_request_id is not null and status = 'scheduled';

drop policy if exists "Participants can view their sessions" on public.sessions;
create policy "Participants can view their sessions"
  on public.sessions for select to authenticated
  using (
    (host_id = auth.uid() or partner_id = auth.uid())
    and (
      exchange_request_id is null
      or exists (
        select 1 from public.exchange_requests e
        where e.id = sessions.exchange_request_id and e.status = 'accepted'
          and auth.uid() in (e.sender_id, e.receiver_id)
          and ((sessions.host_id = e.sender_id and sessions.partner_id = e.receiver_id)
            or (sessions.host_id = e.receiver_id and sessions.partner_id = e.sender_id))
      )
    )
  );

drop policy if exists "Authenticated users can schedule sessions as host" on public.sessions;
create policy "Accepted exchange members can schedule sessions"
  on public.sessions for insert to authenticated
  with check (
    host_id = auth.uid() and partner_id <> auth.uid()
    and exchange_request_id is not null
    and exists (
      select 1 from public.exchange_requests e
      where e.id = sessions.exchange_request_id and e.status = 'accepted'
        and auth.uid() in (e.sender_id, e.receiver_id)
        and ((sessions.host_id = e.sender_id and sessions.partner_id = e.receiver_id)
          or (sessions.host_id = e.receiver_id and sessions.partner_id = e.sender_id))
    )
  );

drop policy if exists "Participants can update their sessions" on public.sessions;
create policy "Accepted exchange participants can update their sessions"
  on public.sessions for update to authenticated
  using (
    (host_id = auth.uid() or partner_id = auth.uid())
    and (exchange_request_id is null or exists (
      select 1 from public.exchange_requests e
      where e.id = sessions.exchange_request_id and e.status = 'accepted'
        and auth.uid() in (e.sender_id, e.receiver_id)
    ))
  )
  with check (
    (host_id = auth.uid() or partner_id = auth.uid())
    and (exchange_request_id is null or exists (
      select 1 from public.exchange_requests e
      where e.id = sessions.exchange_request_id and e.status = 'accepted'
        and auth.uid() in (e.sender_id, e.receiver_id)
        and ((sessions.host_id = e.sender_id and sessions.partner_id = e.receiver_id)
          or (sessions.host_id = e.receiver_id and sessions.partner_id = e.sender_id))
    ))
  );
