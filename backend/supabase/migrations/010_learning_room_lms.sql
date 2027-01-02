-- ============================================================================
-- Migration 010: Private Learning Room LMS, Playlists, Progress & Storage RLS
-- Safe and idempotent to run on top of migrations 001-009.
-- Reuses existing `public.exchange_requests`, `public.learning_resources`,
-- and the private `learning-materials` storage bucket.
-- ============================================================================

-- 1. Ensure the private `learning-materials` bucket exists and is private.
--    (Fixes migration 005 which ran UPDATE without INSERT.)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'learning-materials',
  'learning-materials',
  false,
  52428800, -- 50 MB max single upload
  array[
    'application/pdf',
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- 2. Reusable authorization helper for accepted exchange rooms.
create or replace function public.is_accepted_exchange_member(p_exchange_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.exchange_requests e
    where e.id = p_exchange_id
      and e.status = 'accepted'
      and auth.uid() in (e.sender_id, e.receiver_id)
  );
$$;

-- Safe UUID helper for storage object paths (`<exchange_id>/<category>/<file>`).
create or replace function public.try_parse_uuid(p_text text)
returns uuid
language plpgsql
immutable
as $$
begin
  return p_text::uuid;
exception when others then
  return null;
end;
$$;

-- 3. Ensure `public.learning_resources` exists with exchange-scoped columns.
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

-- 4. Playlists / Courses / Modules inside a private accepted exchange room.
create table if not exists public.learning_playlists (
  id uuid primary key default gen_random_uuid(),
  exchange_id uuid not null references public.exchange_requests(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_learning_playlists_exchange_order
  on public.learning_playlists(exchange_id, sort_order, created_at);

drop trigger if exists trg_learning_playlists_updated_at on public.learning_playlists;
create trigger trg_learning_playlists_updated_at
  before update on public.learning_playlists
  for each row execute function public.set_updated_at();

-- 5. Extend `public.learning_resources` with LMS metadata (no duplicate table).
alter table public.learning_resources
  add column if not exists playlist_id uuid references public.learning_playlists(id) on delete set null,
  add column if not exists sort_order integer not null default 0,
  add column if not exists duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  add column if not exists original_filename text not null default '',
  add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_learning_resources_exchange_created
  on public.learning_resources(exchange_id, created_at desc);

create index if not exists idx_learning_resources_playlist_order
  on public.learning_resources(playlist_id, sort_order, created_at);

drop trigger if exists trg_learning_resources_updated_at on public.learning_resources;
create trigger trg_learning_resources_updated_at
  before update on public.learning_resources
  for each row execute function public.set_updated_at();

-- Backfill original_filename from file_path when blank.
update public.learning_resources
set original_filename = regexp_replace(split_part(file_path, '/', 3), '^[0-9a-f-]{36}-', '')
where original_filename = '' and split_part(file_path, '/', 3) <> '';

-- Ensure file type constraint covers all supported formats.
alter table public.learning_resources drop constraint if exists learning_resources_file_type_check;
alter table public.learning_resources add constraint learning_resources_file_type_check
  check (file_type in (
    'application/pdf',
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'image/jpeg',
    'image/png',
    'image/webp'
  ));

-- 6. Per-user lesson completion tracking.
create table if not exists public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.learning_resources(id) on delete cascade,
  exchange_id uuid not null references public.exchange_requests(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  completed boolean not null default true,
  completed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(resource_id, user_id)
);

create index if not exists idx_lesson_progress_exchange_user
  on public.lesson_progress(exchange_id, user_id);

create index if not exists idx_lesson_progress_resource_user
  on public.lesson_progress(resource_id, user_id);

drop trigger if exists trg_lesson_progress_updated_at on public.lesson_progress;
create trigger trg_lesson_progress_updated_at
  before update on public.lesson_progress
  for each row execute function public.set_updated_at();

-- 7. Row Level Security for all Learning Room tables.
alter table public.learning_playlists enable row level security;
alter table public.learning_resources enable row level security;
alter table public.lesson_progress enable row level security;

-- learning_playlists policies
drop policy if exists "Accepted exchange members can view playlists" on public.learning_playlists;
create policy "Accepted exchange members can view playlists"
  on public.learning_playlists for select to authenticated
  using (public.is_accepted_exchange_member(exchange_id));

drop policy if exists "Accepted exchange members can create playlists" on public.learning_playlists;
create policy "Accepted exchange members can create playlists"
  on public.learning_playlists for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.is_accepted_exchange_member(exchange_id)
  );

drop policy if exists "Accepted exchange members can update playlists" on public.learning_playlists;
create policy "Accepted exchange members can update playlists"
  on public.learning_playlists for update to authenticated
  using (public.is_accepted_exchange_member(exchange_id))
  with check (public.is_accepted_exchange_member(exchange_id));

drop policy if exists "Accepted exchange members can delete playlists" on public.learning_playlists;
create policy "Accepted exchange members can delete playlists"
  on public.learning_playlists for delete to authenticated
  using (public.is_accepted_exchange_member(exchange_id));

-- learning_resources policies
drop policy if exists "Session participants can view learning resources" on public.learning_resources;
drop policy if exists "Session participants can add learning resources" on public.learning_resources;
drop policy if exists "Uploaders can remove their learning resources" on public.learning_resources;
drop policy if exists "Accepted exchange members can view learning resources" on public.learning_resources;
drop policy if exists "Accepted exchange members can upload learning resources" on public.learning_resources;
drop policy if exists "Accepted exchange members can update learning resources" on public.learning_resources;
drop policy if exists "Uploaders can remove exchange learning resources" on public.learning_resources;

create policy "Accepted exchange members can view learning resources"
  on public.learning_resources for select to authenticated
  using (public.is_accepted_exchange_member(exchange_id));

create policy "Accepted exchange members can upload learning resources"
  on public.learning_resources for insert to authenticated
  with check (
    uploader_id = auth.uid()
    and public.is_accepted_exchange_member(exchange_id)
    and (
      playlist_id is null
      or exists (
        select 1 from public.learning_playlists p
        where p.id = playlist_id
          and p.exchange_id = learning_resources.exchange_id
      )
    )
  );

create policy "Accepted exchange members can update learning resources"
  on public.learning_resources for update to authenticated
  using (public.is_accepted_exchange_member(exchange_id))
  with check (
    public.is_accepted_exchange_member(exchange_id)
    and (
      playlist_id is null
      or exists (
        select 1 from public.learning_playlists p
        where p.id = playlist_id
          and p.exchange_id = learning_resources.exchange_id
      )
    )
  );

create policy "Uploaders can remove exchange learning resources"
  on public.learning_resources for delete to authenticated
  using (
    uploader_id = auth.uid()
    and public.is_accepted_exchange_member(exchange_id)
  );

-- lesson_progress policies (strictly per-user + accepted exchange member)
drop policy if exists "Users can view own lesson progress" on public.lesson_progress;
create policy "Users can view own lesson progress"
  on public.lesson_progress for select to authenticated
  using (
    user_id = auth.uid()
    and public.is_accepted_exchange_member(exchange_id)
  );

drop policy if exists "Users can insert own lesson progress" on public.lesson_progress;
create policy "Users can insert own lesson progress"
  on public.lesson_progress for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_accepted_exchange_member(exchange_id)
    and exists (
      select 1 from public.learning_resources r
      where r.id = resource_id
        and r.exchange_id = lesson_progress.exchange_id
    )
  );

drop policy if exists "Users can update own lesson progress" on public.lesson_progress;
create policy "Users can update own lesson progress"
  on public.lesson_progress for update to authenticated
  using (
    user_id = auth.uid()
    and public.is_accepted_exchange_member(exchange_id)
  )
  with check (
    user_id = auth.uid()
    and public.is_accepted_exchange_member(exchange_id)
  );

drop policy if exists "Users can delete own lesson progress" on public.lesson_progress;
create policy "Users can delete own lesson progress"
  on public.lesson_progress for delete to authenticated
  using (
    user_id = auth.uid()
    and public.is_accepted_exchange_member(exchange_id)
  );

-- 8. Hardened Storage RLS policies for private `learning-materials` bucket.
drop policy if exists "Accepted exchange members can read learning materials" on storage.objects;
drop policy if exists "Accepted exchange members can upload learning materials" on storage.objects;
drop policy if exists "Uploaders can delete own learning materials" on storage.objects;

create policy "Accepted exchange members can read learning materials"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'learning-materials'
    and public.is_accepted_exchange_member(
      public.try_parse_uuid(split_part(storage.objects.name, '/', 1))
    )
  );

create policy "Accepted exchange members can upload learning materials"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'learning-materials'
    and split_part(storage.objects.name, '/', 2) in ('videos', 'documents', 'images')
    and split_part(storage.objects.name, '/', 3) <> ''
    and public.is_accepted_exchange_member(
      public.try_parse_uuid(split_part(storage.objects.name, '/', 1))
    )
  );

create policy "Uploaders can delete own learning materials"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'learning-materials'
    and public.is_accepted_exchange_member(
      public.try_parse_uuid(split_part(storage.objects.name, '/', 1))
    )
    and (
      owner = auth.uid()
      or exists (
        select 1 from public.learning_resources r
        where r.file_path = storage.objects.name
          and r.uploader_id = auth.uid()
      )
    )
  );

-- 9. Realtime publication (idempotent)
do $$
declare
  tbl text;
begin
  foreach tbl in array array['learning_playlists', 'learning_resources', 'lesson_progress']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;
