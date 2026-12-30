import { supabase } from '../lib/supabase';
import type { Notification, NotificationType } from '../types/database';

export const notificationService = {
  async listNotifications(userId: string): Promise<Notification[]> {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) throw error;
    return (data ?? []) as Notification[];
  },

  async createNotification(input: {
    userId: string;
    type: NotificationType;
    title: string;
    body?: string;
    link?: string;
  }): Promise<void> {
    const { error } = await supabase.from('notifications').insert({
      user_id: input.userId,
      type: input.type,
      title: input.title.trim().slice(0, 200),
      body: (input.body ?? '').trim().slice(0, 1000),
      link: (input.link ?? '').trim().slice(0, 300),
    });
    if (error) {
      // Notifications are non-blocking side effects; log without breaking primary action
      console.error('Failed to create notification:', error.message);
    }
  },

  async markAsRead(notificationId: string): Promise<void> {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId);

    if (error) throw error;
  },

  async markAllAsRead(userId: string): Promise<void> {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false);

    if (error) throw error;
  },

  async deleteNotification(userId: string, notificationId: string): Promise<void> {
    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', notificationId)
      .eq('user_id', userId);
    if (error) throw error;
  },

  async clearAll(userId: string): Promise<void> {
    const { error } = await supabase.from('notifications').delete().eq('user_id', userId);
    if (error) throw error;
  },
};
