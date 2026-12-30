-- ============================================================================
-- SkillSwap Complete Idempotent Schema, Reconciliation, RLS, Storage & Seed
-- Safe to run on a fresh database OR an existing database with legacy columns.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. CREATE TABLES (IF NOT EXISTS)
-- ============================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  headline text not null default '',
  bio text not null default '',
  avatar_url text not null default '',
  education text not null default '',
  interests text not null default '',
  languages text not null default '',
  availability text not null default '',
  location text not null default '',
  onboarded boolean not null default false,
  role text not null default 'member' check (role in ('member', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0 and char_length(name) <= 80),
  category text not null check (char_length(trim(category)) > 0 and char_length(category) <= 50),
  created_at timestamptz not null default now()
);

create table if not exists public.user_skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete cascade,
  direction text not null check (direction in ('teach', 'learn')),
  proficiency_level text not null check (proficiency_level in ('Beginner', 'Intermediate', 'Advanced')),
  description text not null default '' check (char_length(description) <= 900),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, skill_id, direction)
);

create table if not exists public.exchange_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  offered_skill_id uuid references public.skills(id) on delete set null,
  wanted_skill_id uuid references public.skills(id) on delete set null,
  offered_skill_name text not null check (char_length(trim(offered_skill_name)) > 0 and char_length(offered_skill_name) <= 80),
  wanted_skill_name text not null check (char_length(trim(wanted_skill_name)) > 0 and char_length(wanted_skill_name) <= 80),
  message text not null default '' check (char_length(message) <= 1200),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sender_id <> receiver_id)
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  exchange_request_id uuid references public.exchange_requests(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.conversation_members (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz,
  joined_at timestamptz not null default now(),
  unique(conversation_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) > 0 and char_length(content) <= 2500),
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  partner_id uuid not null references public.profiles(id) on delete cascade,
  exchange_request_id uuid references public.exchange_requests(id) on delete set null,
  title text not null check (char_length(trim(title)) > 0 and char_length(title) <= 120),
  skill_name text not null default '' check (char_length(skill_name) <= 80),
  starts_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes in (30, 45, 60, 90, 120)),
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled')),
  notes text not null default '' check (char_length(notes) <= 8000),
  resources text not null default '' check (char_length(resources) <= 4000),
  meet_url text not null default '' check (char_length(meet_url) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (host_id <> partner_id)
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewee_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid references public.sessions(id) on delete set null,
  exchange_request_id uuid references public.exchange_requests(id) on delete set null,
  rating integer not null check (rating >= 1 and rating <= 5),
  comment text not null default '' check (char_length(comment) <= 1500),
  created_at timestamptz not null default now(),
  check (reviewer_id <> reviewee_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('exchange_request', 'exchange_update', 'message', 'session', 'review', 'system')),
  title text not null check (char_length(trim(title)) > 0 and char_length(title) <= 200),
  body text not null default '' check (char_length(body) <= 1000),
  link text not null default '' check (char_length(link) <= 300),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 2. NON-DESTRUCTIVE LEGACY SCHEMA RECONCILIATION
--    Ensures any pre-existing tables get required columns & data migrated.
-- ============================================================================

alter table public.profiles
  add column if not exists full_name text not null default '',
  add column if not exists email text not null default '',
  add column if not exists headline text not null default '',
  add column if not exists bio text not null default '',
  add column if not exists avatar_url text not null default '',
  add column if not exists education text not null default '',
  add column if not exists interests text not null default '',
  add column if not exists languages text not null default '',
  add column if not exists availability text not null default '',
  add column if not exists location text not null default '',
  add column if not exists onboarded boolean not null default false,
  add column if not exists role text not null default 'member',
  add column if not exists status text not null default 'active',
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'name'
  ) then
    execute 'alter table public.profiles alter column name drop not null';
    execute 'update public.profiles set full_name = coalesce(nullif(full_name, ''''), name, '''') where full_name = ''''';
  end if;
end $$;

alter table public.user_skills
  add column if not exists user_id uuid references public.profiles(id) on delete cascade,
  add column if not exists skill_id uuid references public.skills(id) on delete cascade,
  add column if not exists direction text default 'teach',
  add column if not exists proficiency_level text default 'Beginner',
  add column if not exists description text not null default '',
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'user_skills' and column_name = 'level'
  ) then
    execute 'alter table public.user_skills alter column level drop not null';
    execute 'update public.user_skills set proficiency_level = coalesce(nullif(proficiency_level, ''''), level, ''Beginner'')';
  end if;
end $$;

alter table public.sessions
  add column if not exists host_id uuid references public.profiles(id) on delete cascade,
  add column if not exists partner_id uuid references public.profiles(id) on delete cascade,
  add column if not exists exchange_request_id uuid references public.exchange_requests(id) on delete set null,
  add column if not exists title text default 'SkillSwap Session',
  add column if not exists skill_name text not null default '',
  add column if not exists starts_at timestamptz default now(),
  add column if not exists duration_minutes integer default 60,
  add column if not exists status text not null default 'scheduled',
  add column if not exists notes text not null default '',
  add column if not exists resources text not null default '',
  add column if not exists meet_url text not null default '',
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'sessions' and column_name = 'scheduled_at'
  ) then
    execute 'alter table public.sessions alter column scheduled_at drop not null';
    execute 'update public.sessions set starts_at = scheduled_at where starts_at is null';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'sessions' and column_name = 'duration'
  ) then
    execute 'alter table public.sessions alter column duration drop not null';
    execute 'update public.sessions set duration_minutes = duration where duration_minutes is null';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'sessions' and column_name = 'meeting_link'
  ) then
    execute 'alter table public.sessions alter column meeting_link drop not null';
    execute 'update public.sessions set meet_url = coalesce(nullif(meet_url, ''''), meeting_link, '''')';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'sessions' and column_name = 'host'
  ) then
    execute 'alter table public.sessions alter column host drop not null';
    execute 'update public.sessions set host_id = host where host_id is null';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'sessions' and column_name = 'partner'
  ) then
    execute 'alter table public.sessions alter column partner drop not null';
    execute 'update public.sessions set partner_id = partner where partner_id is null';
  end if;
end $$;

-- ============================================================================
-- 3. INDEXES
-- ============================================================================

create index if not exists idx_profiles_status on public.profiles(status);
create index if not exists idx_profiles_full_name on public.profiles(full_name);

create unique index if not exists idx_skills_name_unique on public.skills(lower(trim(name)));
create index if not exists idx_skills_category on public.skills(category);

create index if not exists idx_user_skills_user_id on public.user_skills(user_id);
create index if not exists idx_user_skills_skill_id on public.user_skills(skill_id);
create index if not exists idx_user_skills_direction on public.user_skills(direction);

create unique index if not exists idx_exchange_requests_pending_unique
  on public.exchange_requests(sender_id, receiver_id)
  where status = 'pending';
create index if not exists idx_exchange_requests_sender on public.exchange_requests(sender_id);
create index if not exists idx_exchange_requests_receiver on public.exchange_requests(receiver_id);
create index if not exists idx_exchange_requests_status on public.exchange_requests(status);

create index if not exists idx_conversations_exchange on public.conversations(exchange_request_id);
create index if not exists idx_conversation_members_conv on public.conversation_members(conversation_id);
create index if not exists idx_conversation_members_user on public.conversation_members(user_id);

create index if not exists idx_messages_conv_created on public.messages(conversation_id, created_at);
create index if not exists idx_messages_sender on public.messages(sender_id);
create index if not exists idx_messages_unread on public.messages(conversation_id, is_read) where is_read = false;

create index if not exists idx_sessions_host on public.sessions(host_id);
create index if not exists idx_sessions_partner on public.sessions(partner_id);
create index if not exists idx_sessions_starts_at on public.sessions(starts_at);
create index if not exists idx_sessions_status on public.sessions(status);

create unique index if not exists idx_reviews_reviewer_session_unique
  on public.reviews(reviewer_id, session_id)
  where session_id is not null;
create index if not exists idx_reviews_reviewee on public.reviews(reviewee_id);
create index if not exists idx_reviews_reviewer on public.reviews(reviewer_id);
create index if not exists idx_reviews_session on public.reviews(session_id);

create index if not exists idx_notifications_user_unread on public.notifications(user_id, is_read, created_at desc);

-- ============================================================================
-- 4. FUNCTIONS & TRIGGERS
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_user_skills_updated_at on public.user_skills;
create trigger trg_user_skills_updated_at before update on public.user_skills
  for each row execute function public.set_updated_at();

drop trigger if exists trg_exchange_requests_updated_at on public.exchange_requests;
create trigger trg_exchange_requests_updated_at before update on public.exchange_requests
  for each row execute function public.set_updated_at();

drop trigger if exists trg_conversations_updated_at on public.conversations;
create trigger trg_conversations_updated_at before update on public.conversations
  for each row execute function public.set_updated_at();

drop trigger if exists trg_sessions_updated_at on public.sessions;
create trigger trg_sessions_updated_at before update on public.sessions
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, avatar_url)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
      nullif(trim(new.raw_user_meta_data->>'name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'SkillSwap Member'
    ),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'avatar_url', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_conversation_member(conv_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.conversation_members
    where conversation_id = conv_id and user_id = auth.uid()
  );
$$;

create or replace function public.get_or_create_direct_conversation(
  other_user_id uuid,
  p_exchange_request_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  existing_conv uuid;
  new_conv uuid;
begin
  if me is null then
    raise exception 'Authentication required';
  end if;
  if other_user_id is null or other_user_id = me then
    raise exception 'Invalid partner';
  end if;

  select cm1.conversation_id into existing_conv
  from public.conversation_members cm1
  join public.conversation_members cm2 on cm1.conversation_id = cm2.conversation_id
  where cm1.user_id = me
    and cm2.user_id = other_user_id
    and (
      select count(*) from public.conversation_members cm3
      where cm3.conversation_id = cm1.conversation_id
    ) = 2
  limit 1;

  if existing_conv is not null then
    return existing_conv;
  end if;

  insert into public.conversations (exchange_request_id)
  values (p_exchange_request_id)
  returning id into new_conv;

  insert into public.conversation_members (conversation_id, user_id)
  values (new_conv, me), (new_conv, other_user_id);

  return new_conv;
end;
$$;

-- ============================================================================
-- 5. SAFE PROFILE BACKFILL FOR EXISTING AUTH USERS
-- ============================================================================

insert into public.profiles (id, full_name, email, avatar_url)
select
  u.id,
  coalesce(
    nullif(trim(u.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(u.raw_user_meta_data->>'name'), ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
    'SkillSwap Member'
  ),
  coalesce(u.email, ''),
  coalesce(u.raw_user_meta_data->>'avatar_url', '')
from auth.users u
on conflict (id) do nothing;

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS) & POLICIES (IDEMPOTENT)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.skills enable row level security;
alter table public.user_skills enable row level security;
alter table public.exchange_requests enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.sessions enable row level security;
alter table public.reviews enable row level security;
alter table public.notifications enable row level security;

-- profiles
drop policy if exists "Profiles are viewable by authenticated users" on public.profiles;
create policy "Profiles are viewable by authenticated users"
  on public.profiles for select to authenticated
  using (status = 'active' or id = auth.uid());

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles for insert to authenticated
  with check (id = auth.uid());

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- skills
drop policy if exists "Skills catalog is viewable by authenticated users" on public.skills;
create policy "Skills catalog is viewable by authenticated users"
  on public.skills for select to authenticated
  using (true);

drop policy if exists "Authenticated users can add skills to catalog" on public.skills;
create policy "Authenticated users can add skills to catalog"
  on public.skills for insert to authenticated
  with check (true);

-- user_skills
drop policy if exists "User skills are viewable by authenticated users" on public.user_skills;
create policy "User skills are viewable by authenticated users"
  on public.user_skills for select to authenticated
  using (true);

drop policy if exists "Users can insert their own skills" on public.user_skills;
create policy "Users can insert their own skills"
  on public.user_skills for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Users can update their own skills" on public.user_skills;
create policy "Users can update their own skills"
  on public.user_skills for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Users can delete their own skills" on public.user_skills;
create policy "Users can delete their own skills"
  on public.user_skills for delete to authenticated
  using (user_id = auth.uid());

-- exchange_requests
drop policy if exists "Users can view their own exchange requests" on public.exchange_requests;
create policy "Users can view their own exchange requests"
  on public.exchange_requests for select to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());

drop policy if exists "Users can send exchange requests" on public.exchange_requests;
create policy "Users can send exchange requests"
  on public.exchange_requests for insert to authenticated
  with check (sender_id = auth.uid() and receiver_id <> auth.uid());

drop policy if exists "Participants can update exchange requests" on public.exchange_requests;
create policy "Participants can update exchange requests"
  on public.exchange_requests for update to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid())
  with check (
    (receiver_id = auth.uid() and status in ('accepted', 'rejected'))
    or (sender_id = auth.uid() and status = 'cancelled')
  );

-- conversations
drop policy if exists "Members can view their conversations" on public.conversations;
create policy "Members can view their conversations"
  on public.conversations for select to authenticated
  using (public.is_conversation_member(id));

-- conversation_members
drop policy if exists "Members can view members of their conversations" on public.conversation_members;
create policy "Members can view members of their conversations"
  on public.conversation_members for select to authenticated
  using (public.is_conversation_member(conversation_id));

drop policy if exists "Members can update their own read timestamp" on public.conversation_members;
create policy "Members can update their own read timestamp"
  on public.conversation_members for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- messages
drop policy if exists "Conversation members can view messages" on public.messages;
create policy "Conversation members can view messages"
  on public.messages for select to authenticated
  using (public.is_conversation_member(conversation_id));

drop policy if exists "Conversation members can send messages" on public.messages;
create policy "Conversation members can send messages"
  on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_conversation_member(conversation_id));

drop policy if exists "Recipients can mark messages as read" on public.messages;
create policy "Recipients can mark messages as read"
  on public.messages for update to authenticated
  using (public.is_conversation_member(conversation_id) and sender_id <> auth.uid())
  with check (public.is_conversation_member(conversation_id) and sender_id <> auth.uid());

-- sessions
drop policy if exists "Participants can view their sessions" on public.sessions;
create policy "Participants can view their sessions"
  on public.sessions for select to authenticated
  using (host_id = auth.uid() or partner_id = auth.uid());

drop policy if exists "Authenticated users can schedule sessions as host" on public.sessions;
create policy "Authenticated users can schedule sessions as host"
  on public.sessions for insert to authenticated
  with check (host_id = auth.uid() and partner_id <> auth.uid());

drop policy if exists "Participants can update their sessions" on public.sessions;
create policy "Participants can update their sessions"
  on public.sessions for update to authenticated
  using (host_id = auth.uid() or partner_id = auth.uid())
  with check (host_id = auth.uid() or partner_id = auth.uid());

-- reviews
drop policy if exists "Reviews are viewable by authenticated users" on public.reviews;
create policy "Reviews are viewable by authenticated users"
  on public.reviews for select to authenticated
  using (true);

drop policy if exists "Users can create reviews for completed sessions they participated in" on public.reviews;
create policy "Users can create reviews for completed sessions they participated in"
  on public.reviews for insert to authenticated
  with check (
    reviewer_id = auth.uid()
    and reviewer_id <> reviewee_id
    and (
      session_id is null
      or exists (
        select 1 from public.sessions s
        where s.id = session_id
          and s.status = 'completed'
          and (s.host_id = auth.uid() or s.partner_id = auth.uid())
      )
    )
  );

-- notifications
drop policy if exists "Users can view their own notifications" on public.notifications;
create policy "Users can view their own notifications"
  on public.notifications for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Authenticated users can create notifications for others" on public.notifications;
create policy "Authenticated users can create notifications for others"
  on public.notifications for insert to authenticated
  with check (true);

drop policy if exists "Users can update their own notifications" on public.notifications;
create policy "Users can update their own notifications"
  on public.notifications for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Users can delete their own notifications" on public.notifications;
create policy "Users can delete their own notifications"
  on public.notifications for delete to authenticated
  using (user_id = auth.uid());

-- ============================================================================
-- 7. STORAGE BUCKET & POLICIES (Profile Avatars)
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "Avatar images are publicly accessible" on storage.objects;
create policy "Avatar images are publicly accessible"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "Users can upload their own avatar" on storage.objects;
create policy "Users can upload their own avatar"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users can update their own avatar" on storage.objects;
create policy "Users can update their own avatar"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users can delete their own avatar" on storage.objects;
create policy "Users can delete their own avatar"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================================
-- 8. REALTIME PUBLICATION (IDEMPOTENT)
-- ============================================================================

do $$
declare
  tbl text;
begin
  foreach tbl in array array['messages', 'notifications', 'exchange_requests', 'sessions']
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

-- ============================================================================
-- 9. SEED SKILLS CATALOG (IDEMPOTENT)
-- ============================================================================

insert into public.skills (name, category)
values
  ('Python', 'Data'),
  ('SQL', 'Data'),
  ('Data Visualization', 'Data'),
  ('Machine Learning', 'Data'),
  ('React', 'Engineering'),
  ('TypeScript', 'Engineering'),
  ('JavaScript', 'Engineering'),
  ('Node.js', 'Engineering'),
  ('Next.js', 'Engineering'),
  ('Git & GitHub', 'Engineering'),
  ('Docker', 'DevOps'),
  ('UI/UX Design', 'Design'),
  ('Figma', 'Design'),
  ('Tailwind CSS', 'Design'),
  ('HTML & CSS', 'Design'),
  ('UI Prototyping', 'Design'),
  ('Accessibility', 'Design'),
  ('Excel & Analytics', 'Business'),
  ('Product Management', 'Business'),
  ('Public Speaking', 'Communication')
on conflict do nothing;
