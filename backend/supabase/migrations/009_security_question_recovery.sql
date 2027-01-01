create table if not exists public.account_recovery (
  user_id uuid primary key references auth.users(id) on delete cascade,
  question_key text not null check (question_key in ('first_pet', 'first_school', 'birth_city', 'childhood_friend')),
  answer_hash text not null,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

alter table public.account_recovery enable row level security;
revoke all on table public.account_recovery from anon, authenticated;
grant all on table public.account_recovery to service_role;

create or replace function public.store_account_recovery_answer(
  p_user_id uuid,
  p_question text,
  p_answer text
)
returns void
language plpgsql
security definer
set search_path = public, extensions, auth
as $$
begin
  if p_user_id is null
    or p_question not in ('first_pet', 'first_school', 'birth_city', 'childhood_friend')
    or p_answer is null
    or char_length(btrim(p_answer)) not between 1 and 100 then
    raise exception 'Invalid account recovery details.';
  end if;

  insert into public.account_recovery (user_id, question_key, answer_hash)
  values (p_user_id, p_question, crypt(lower(btrim(p_answer)), gen_salt('bf', 12)))
  on conflict (user_id) do update
  set question_key = excluded.question_key,
      answer_hash = excluded.answer_hash,
      failed_attempts = 0,
      locked_until = null;
end;
$$;

create or replace function public.verify_account_recovery_answer(
  p_email text,
  p_question text,
  p_answer text
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions, auth
as $$
declare
  v_user_id uuid;
  stored_question text;
  stored_hash text;
  attempt_count integer;
  lock_expiration timestamptz;
begin
  if p_email is null
    or p_question not in ('first_pet', 'first_school', 'birth_city', 'childhood_friend')
    or p_answer is null
    or char_length(btrim(p_answer)) not between 1 and 100 then
    return null;
  end if;

  select u.id into v_user_id
  from auth.users as u
  where lower(u.email) = lower(btrim(p_email))
  limit 1;
  if v_user_id is null then
    return null;
  end if;

  select r.question_key, r.answer_hash, r.failed_attempts, r.locked_until
  into stored_question, stored_hash, attempt_count, lock_expiration
  from public.account_recovery as r
  where r.user_id = v_user_id
  for update;
  if not found or lock_expiration > now() then
    return null;
  end if;

  if stored_question = p_question and crypt(lower(btrim(p_answer)), stored_hash) = stored_hash then
    update public.account_recovery
    set failed_attempts = 0, locked_until = null
    where account_recovery.user_id = v_user_id;
    return v_user_id;
  end if;

  attempt_count := attempt_count + 1;
  update public.account_recovery
  set failed_attempts = attempt_count,
      locked_until = case when attempt_count >= 5 then now() + interval '15 minutes' else null end
  where account_recovery.user_id = v_user_id;
  return null;
end;
$$;

revoke all on function public.store_account_recovery_answer(uuid, text, text) from public, anon, authenticated;
revoke all on function public.verify_account_recovery_answer(text, text, text) from public, anon, authenticated;
grant execute on function public.store_account_recovery_answer(uuid, text, text) to service_role;
grant execute on function public.verify_account_recovery_answer(text, text, text) to service_role;

notify pgrst, 'reload schema';
