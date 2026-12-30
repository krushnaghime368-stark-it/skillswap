-- Repair existing deployments where the chat history migration was not
-- applied or the database schema drifted from the checked-in migrations.
alter table public.conversation_members
  add column if not exists cleared_at timestamptz,
  add column if not exists hidden_at timestamptz;

-- Keep message deletion constrained to the authenticated sender and members.
drop policy if exists "Senders can delete their own messages" on public.messages;
create policy "Senders can delete their own messages"
  on public.messages for delete to authenticated
  using (
    sender_id = auth.uid()
    and public.is_conversation_member(conversation_id)
  );

notify pgrst, 'reload schema';
