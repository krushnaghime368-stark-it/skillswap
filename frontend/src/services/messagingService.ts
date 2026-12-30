import { supabase } from '../lib/supabase';
import type { ConversationSummary, Message, Profile } from '../types/database';
import { notificationService } from './notificationService';

export const messagingService = {
  async getOrCreateDirectConversation(partnerId: string, exchangeRequestId?: string): Promise<string> {
    const { data, error } = await supabase.rpc('get_or_create_direct_conversation', {
      other_user_id: partnerId,
      p_exchange_request_id: exchangeRequestId ?? null,
    });
    if (error) throw error;
    return data as string;
  },

  async listConversations(userId: string, profiles: Profile[]): Promise<ConversationSummary[]> {
    const { data: myMemberships, error: memErr } = await supabase
      .from('conversation_members')
      .select('conversation_id, cleared_at, hidden_at')
      .eq('user_id', userId);

    if (memErr) throw memErr;
    const membershipByConversation = new Map((myMemberships ?? []).map((membership) => [
      membership.conversation_id as string,
      membership as { conversation_id: string; cleared_at: string | null; hidden_at: string | null },
    ]));
    const convIds = [...membershipByConversation.keys()];
    if (!convIds.length) return [];

    const [{ data: allMembers, error: allMemErr }, { data: recentMsgs, error: msgErr }] = await Promise.all([
      supabase
        .from('conversation_members')
        .select('conversation_id, user_id')
        .in('conversation_id', convIds),
      supabase
        .from('messages')
        .select('*')
        .in('conversation_id', convIds)
        .order('created_at', { ascending: false })
        .limit(500),
    ]);

    if (allMemErr) throw allMemErr;
    if (msgErr) throw msgErr;

    const profileMap = new Map(profiles.map((p) => [p.id, p]));
    const msgsByConv = new Map<string, Message[]>();
    for (const m of (recentMsgs ?? []) as Message[]) {
      const list = msgsByConv.get(m.conversation_id) ?? [];
      list.push(m);
      msgsByConv.set(m.conversation_id, list);
    }

    const summaries: ConversationSummary[] = [];
    for (const convId of convIds) {
      const otherMember = (allMembers ?? []).find(
        (m) => m.conversation_id === convId && m.user_id !== userId
      );
      if (!otherMember) continue;

      let partner = profileMap.get(otherMember.user_id as string);
      if (!partner) {
        const { data: fetchedPartner } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', otherMember.user_id)
          .maybeSingle();
        if (!fetchedPartner) continue;
        partner = fetchedPartner as Profile;
      }

      const membership = membershipByConversation.get(convId);
      const convMsgs = (msgsByConv.get(convId) ?? []).filter((message) =>
        !membership?.cleared_at || new Date(message.created_at).getTime() > new Date(membership.cleared_at).getTime()
      );
      const lastMessage = convMsgs[0] ?? null;
      if (membership?.hidden_at && (!lastMessage || new Date(lastMessage.created_at).getTime() <= new Date(membership.hidden_at).getTime())) continue;
      const unreadCount = convMsgs.filter((m) => m.sender_id !== userId && !m.is_read).length;

      summaries.push({
        conversationId: convId,
        partner,
        lastMessage,
        unreadCount,
      });
    }

    return summaries.sort((a, b) => {
      const ta = a.lastMessage ? new Date(a.lastMessage.created_at).getTime() : 0;
      const tb = b.lastMessage ? new Date(b.lastMessage.created_at).getTime() : 0;
      return tb - ta;
    });
  },

  async listMessages(conversationId: string, userId: string): Promise<Message[]> {
    const { data: membership, error: membershipError } = await supabase
      .from('conversation_members')
      .select('cleared_at')
      .eq('conversation_id', conversationId)
      .eq('user_id', userId)
      .maybeSingle();
    if (membershipError) throw membershipError;

    let query = supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .limit(300);
    if (membership?.cleared_at) query = query.gt('created_at', membership.cleared_at);
    const { data, error } = await query;

    if (error) throw error;
    return (data ?? []) as Message[];
  },

  async deleteMessage(message: Message, userId: string): Promise<void> {
    if (message.sender_id !== userId) throw new Error('You can delete only messages you sent.');
    if (message.attachment_path) {
      const { error: storageError } = await supabase.storage.from('chat-attachments').remove([message.attachment_path]);
      if (storageError) throw storageError;
    }
    const { error } = await supabase
      .from('messages')
      .delete()
      .eq('id', message.id)
      .eq('sender_id', userId);
    if (error) throw error;
  },

  async clearConversationForMe(conversationId: string, userId: string): Promise<void> {
    const { error } = await supabase
      .from('conversation_members')
      .update({ cleared_at: new Date().toISOString(), hidden_at: null })
      .eq('conversation_id', conversationId)
      .eq('user_id', userId);
    if (error) throw error;
  },

  async hideConversationForMe(conversationId: string, userId: string): Promise<void> {
    const { error } = await supabase
      .from('conversation_members')
      .update({ hidden_at: new Date().toISOString() })
      .eq('conversation_id', conversationId)
      .eq('user_id', userId);
    if (error) throw error;
  },

  async sendMessage(
    conversationId: string,
    senderId: string,
    senderName: string,
    recipientId: string,
    content: string,
    attachment?: File
  ): Promise<Message> {
    const trimmed = content.trim().slice(0, 2500);
    if (!trimmed && !attachment) throw new Error('Write a message or attach a file before sending.');

    const allowedTypes = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);
    if (attachment && !allowedTypes.has(attachment.type)) throw new Error('Attach a PDF, PNG, JPEG, or WebP file.');
    if (attachment && (attachment.size < 1 || attachment.size > 25 * 1024 * 1024)) throw new Error('Attachments must be smaller than 25 MB.');

    let attachmentPath: string | undefined;
    if (attachment) {
      const safeName = attachment.name.trim().replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-120) || 'attachment';
      attachmentPath = `${conversationId}/${senderId}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage.from('chat-attachments').upload(attachmentPath, attachment, {
        cacheControl: '3600',
        contentType: attachment.type,
        upsert: false,
      });
      if (uploadError) throw uploadError;
    }

    const { data, error } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: senderId,
        content: trimmed || `Shared a file: ${attachment?.name ?? ''}`,
        ...(attachment ? {
          attachment_path: attachmentPath,
          attachment_name: attachment.name.trim().slice(0, 180),
          attachment_mime: attachment.type,
          attachment_size: attachment.size,
        } : {}),
      })
      .select('*')
      .single();

    if (error) {
      if (attachmentPath) await supabase.storage.from('chat-attachments').remove([attachmentPath]);
      throw error;
    }

    await notificationService.createNotification({
      userId: recipientId,
      type: 'message',
      title: `New message from ${senderName}`,
      body: (trimmed || `Attachment: ${attachment?.name ?? ''}`).slice(0, 140),
      link: `/messages?partner=${senderId}`,
    });

    return data as Message;
  },

  async createAttachmentUrl(storagePath: string): Promise<string> {
    const { data, error } = await supabase.storage.from('chat-attachments').createSignedUrl(storagePath, 3600);
    if (error) throw error;
    return data.signedUrl;
  },

  async markConversationAsRead(conversationId: string, userId: string): Promise<void> {
    const now = new Date().toISOString();
    const [{ error: msgErr }, { error: memErr }] = await Promise.all([
      supabase
        .from('messages')
        .update({ is_read: true, read_at: now })
        .eq('conversation_id', conversationId)
        .neq('sender_id', userId)
        .eq('is_read', false),
      supabase
        .from('conversation_members')
        .update({ last_read_at: now })
        .eq('conversation_id', conversationId)
        .eq('user_id', userId),
    ]);

    if (msgErr) throw msgErr;
    if (memErr) throw memErr;
  },
};
