-- Per-user chat history controls. Clearing or hiding a chat does not remove
-- messages for the other conversation member.
alter table public.conversation_members
  add column if not exists cleared_at timestamptz,
  add column if not exists hidden_at timestamptz;

-- A sender may remove their own message from the shared conversation. The
-- conversation membership check keeps non-members from deleting messages.
drop policy if exists "Senders can delete their own messages" on public.messages;
create policy "Senders can delete their own messages"
  on public.messages for delete to authenticated
  using (
    sender_id = auth.uid()
    and public.is_conversation_member(conversation_id)
  );

-- Make the newly added columns visible to PostgREST without waiting for a
-- periodic schema refresh.
notify pgrst, 'reload schema';
