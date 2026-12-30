create table if not exists public.learning_resources (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 180),
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('application/pdf', 'video/mp4', 'video/webm')),
  file_size bigint not null check (file_size > 0 and file_size <= 104857600),
  created_at timestamptz not null default now()
);

create index if not exists idx_learning_resources_session_created
  on public.learning_resources(session_id, created_at desc);

alter table public.learning_resources enable row level security;

drop policy if exists "Session participants can view learning resources" on public.learning_resources;
create policy "Session participants can view learning resources"
  on public.learning_resources for select to authenticated
  using (exists (
    select 1 from public.sessions s
    where s.id = session_id and auth.uid() in (s.host_id, s.partner_id)
  ));

drop policy if exists "Session participants can add learning resources" on public.learning_resources;
create policy "Session participants can add learning resources"
  on public.learning_resources for insert to authenticated
  with check (
    uploaded_by = auth.uid() and exists (
      select 1 from public.sessions s
      where s.id = session_id and auth.uid() in (s.host_id, s.partner_id)
    )
  );

drop policy if exists "Uploaders can remove their learning resources" on public.learning_resources;
create policy "Uploaders can remove their learning resources"
  on public.learning_resources for delete to authenticated
  using (uploaded_by = auth.uid());

alter table public.messages
  add column if not exists attachment_path text,
  add column if not exists attachment_name text,
  add column if not exists attachment_mime text,
  add column if not exists attachment_size bigint;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-attachments',
  'chat-attachments',
  false,
  26214400,
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Conversation members can read message attachments" on storage.objects;
create policy "Conversation members can read message attachments"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-attachments' and exists (
      select 1 from public.conversation_members cm
      where cm.conversation_id::text = split_part(name, '/', 1)
        and cm.user_id = auth.uid()
    )
  );

drop policy if exists "Conversation members can upload message attachments" on storage.objects;
create policy "Conversation members can upload message attachments"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat-attachments'
    and split_part(name, '/', 2) = auth.uid()::text
    and exists (
      select 1 from public.conversation_members cm
      where cm.conversation_id::text = split_part(name, '/', 1)
        and cm.user_id = auth.uid()
    )
  );

drop policy if exists "Uploaders can remove message attachments" on storage.objects;
create policy "Uploaders can remove message attachments"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'chat-attachments'
    and split_part(name, '/', 2) = auth.uid()::text
  );
