-- Learning materials belong to accepted exchange requests and use the existing
-- private `learning-materials` bucket. This migration never creates a bucket.

create table if not exists public.learning_resources (
  id uuid primary key default gen_random_uuid(),
  exchange_id uuid not null references public.exchange_requests(id) on delete cascade,
  uploader_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 180),
  description text not null default '',
  file_path text not null unique,
  file_type text not null,
  file_size bigint not null check (file_size > 0),
  created_at timestamptz not null default now()
);

-- Convert the session-era table from migration 004 in place, if present.
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'learning_resources' and column_name = 'session_id') then
    if exists (select 1 from public.learning_resources) then
      raise exception 'Legacy session-based learning resources exist. Re-upload them into the private learning-materials bucket before applying migration 005.';
    end if;
    alter table public.learning_resources rename column session_id to exchange_id;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'learning_resources' and column_name = 'uploaded_by') then
    alter table public.learning_resources rename column uploaded_by to uploader_id;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'learning_resources' and column_name = 'storage_path') then
    alter table public.learning_resources rename column storage_path to file_path;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'learning_resources' and column_name = 'mime_type') then
    alter table public.learning_resources rename column mime_type to file_type;
  end if;
end $$;

alter table public.learning_resources add column if not exists description text not null default '';

-- Remove the old session FK and checks before adding exchange-based constraints.
alter table public.learning_resources drop constraint if exists learning_resources_session_id_fkey;
alter table public.learning_resources drop constraint if exists learning_resources_exchange_id_fkey;
alter table public.learning_resources drop constraint if exists learning_resources_mime_type_check;
alter table public.learning_resources drop constraint if exists learning_resources_file_type_check;
alter table public.learning_resources drop constraint if exists learning_resources_file_size_check;
alter table public.learning_resources alter column exchange_id set not null;
alter table public.learning_resources add constraint learning_resources_exchange_id_fkey
  foreign key (exchange_id) references public.exchange_requests(id) on delete cascade;
alter table public.learning_resources add constraint learning_resources_file_type_check
  check (file_type in ('application/pdf', 'video/mp4', 'video/webm', 'video/quicktime', 'image/jpeg', 'image/png', 'image/webp'));

create index if not exists idx_learning_resources_exchange_created
  on public.learning_resources(exchange_id, created_at desc);

alter table public.learning_resources enable row level security;

drop policy if exists "Session participants can view learning resources" on public.learning_resources;
drop policy if exists "Session participants can add learning resources" on public.learning_resources;
drop policy if exists "Uploaders can remove their learning resources" on public.learning_resources;
drop policy if exists "Accepted exchange members can view learning resources" on public.learning_resources;
drop policy if exists "Accepted exchange members can upload learning resources" on public.learning_resources;
drop policy if exists "Uploaders can remove exchange learning resources" on public.learning_resources;

create policy "Accepted exchange members can view learning resources"
  on public.learning_resources for select to authenticated
  using (exists (
    select 1 from public.exchange_requests e
    where e.id = exchange_id and e.status = 'accepted'
      and auth.uid() in (e.sender_id, e.receiver_id)
  ));

create policy "Accepted exchange members can upload learning resources"
  on public.learning_resources for insert to authenticated
  with check (uploader_id = auth.uid() and exists (
    select 1 from public.exchange_requests e
    where e.id = exchange_id and e.status = 'accepted'
      and auth.uid() in (e.sender_id, e.receiver_id)
  ));

create policy "Uploaders can remove exchange learning resources"
  on public.learning_resources for delete to authenticated
  using (uploader_id = auth.uid() and exists (
    select 1 from public.exchange_requests e
    where e.id = exchange_id and e.status = 'accepted'
      and auth.uid() in (e.sender_id, e.receiver_id)
  ));

-- The bucket is provisioned outside this migration and remains private.
update storage.buckets
set public = false,
    file_size_limit = 26214400,
    allowed_mime_types = array['application/pdf', 'video/mp4', 'video/webm', 'video/quicktime', 'image/jpeg', 'image/png', 'image/webp']
where id = 'learning-materials';

drop policy if exists "Accepted exchange members can read learning materials" on storage.objects;
drop policy if exists "Accepted exchange members can upload learning materials" on storage.objects;
drop policy if exists "Uploaders can delete own learning materials" on storage.objects;

create policy "Accepted exchange members can read learning materials"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'learning-materials'
    and exists (
      select 1 from public.exchange_requests e
      where e.id::text = split_part(storage.objects.name, '/', 1)
        and e.status = 'accepted' and auth.uid() in (e.sender_id, e.receiver_id)
    )
  );

create policy "Accepted exchange members can upload learning materials"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'learning-materials'
    and split_part(storage.objects.name, '/', 2) in ('videos', 'documents', 'images')
    and exists (
      select 1 from public.exchange_requests e
      where e.id::text = split_part(storage.objects.name, '/', 1)
        and e.status = 'accepted' and auth.uid() in (e.sender_id, e.receiver_id)
    )
  );

create policy "Uploaders can delete own learning materials"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'learning-materials'
    and exists (
      select 1 from public.learning_resources r
      join public.exchange_requests e on e.id = r.exchange_id
      where r.file_path = storage.objects.name and r.uploader_id = auth.uid()
        and e.status = 'accepted' and auth.uid() in (e.sender_id, e.receiver_id)
    )
  );
