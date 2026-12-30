import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { messagingService } from '../services/messagingService';
import type { ConversationSummary, Message, Profile } from '../types/database';

export function useMessages(profiles: Profile[], activePartnerId?: string) {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string>('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const activeConversationId =
    selectedConversationId ||
    (activePartnerId
      ? conversations.find((c) => c.partner.id === activePartnerId)?.conversationId ?? ''
      : conversations[0]?.conversationId ?? '');

  const loadConversations = useCallback(async () => {
    if (!user || !isSupabaseConfigured) return;
    try {
      const list = await messagingService.listConversations(user.id, profiles);
      setConversations(list);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load conversations.');
    } finally {
      setLoading(false);
    }
  }, [user, profiles]);

  useEffect(() => {
    if (!user || !isSupabaseConfigured) return;
    let active = true;
    messagingService
      .listConversations(user.id, profiles)
      .then((list) => {
        if (!active) return;
        setConversations(list);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load conversations.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, profiles]);

  // Ensure conversation exists when a partner is selected via ?partner=...
  useEffect(() => {
    if (!user || !activePartnerId || activePartnerId === user.id || !isSupabaseConfigured) {
      return;
    }

    const existing = conversations.find((c) => c.partner.id === activePartnerId);
    if (existing) return;

    let cancelled = false;
    messagingService
      .getOrCreateDirectConversation(activePartnerId)
      .then((convId) => {
        if (!cancelled) {
          setSelectedConversationId(convId);
          void loadConversations();
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not open conversation.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user, activePartnerId, conversations, loadConversations]);

  const loadMessages = useCallback(async () => {
    if (!user || !activeConversationId || !isSupabaseConfigured) {
      return;
    }
    try {
      const list = await messagingService.listMessages(activeConversationId, user.id);
      setMessages(list);
      const hasUnread = list.some((m) => m.sender_id !== user.id && !m.is_read);
      if (hasUnread) {
        await messagingService.markConversationAsRead(activeConversationId, user.id);
        void loadConversations();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load messages.');
    }
  }, [user, activeConversationId, loadConversations]);

  useEffect(() => {
    if (!user || !activeConversationId || !isSupabaseConfigured) {
      return;
    }
    let active = true;
    messagingService
      .listMessages(activeConversationId, user.id)
      .then(async (list) => {
        if (!active) return;
        setMessages(list);
        const hasUnread = list.some((m) => m.sender_id !== user.id && !m.is_read);
        if (hasUnread) {
          await messagingService.markConversationAsRead(activeConversationId, user.id);
          if (active) void loadConversations();
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load messages.');
      });
    return () => {
      active = false;
    };
  }, [user, activeConversationId, loadConversations]);

  // Realtime subscription for messages
  useEffect(() => {
    if (!user || !isSupabaseConfigured) return;

    const channel = supabase
      .channel(`messages-${user.id}-${activeConversationId || 'all'}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        (payload) => {
          const row = (payload.new ?? payload.old) as Partial<Message> | undefined;
          if (!activeConversationId || !row?.conversation_id || row.conversation_id === activeConversationId) {
            void loadMessages();
          }
          void loadConversations();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, activeConversationId, loadMessages, loadConversations]);

  useEffect(() => {
    if (!user || !isSupabaseConfigured) return;
    const channel = supabase.channel('skillswap-presence', { config: { presence: { key: user.id } } });
    channel.on('presence', { event: 'sync' }, () => {
      setOnlineUserIds(Object.keys(channel.presenceState()));
    });
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') void channel.track({ user_id: user.id, online_at: new Date().toISOString() });
    });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user]);

  return {
    conversations,
    activeConversationId,
    setActiveConversationId: setSelectedConversationId,
    messages,
    loading,
    error,
    onlineUserIds,
    reload: loadMessages,
    reloadConversations: loadConversations,
  };
}
