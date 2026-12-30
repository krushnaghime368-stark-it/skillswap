import { supabase } from '../lib/supabase';
import type { ExchangeRequest, ExchangeStatus } from '../types/database';
import { notificationService } from './notificationService';

export interface SendExchangeInput {
  receiverId: string;
  offeredSkillName: string;
  wantedSkillName: string;
  offeredSkillId?: string | null;
  wantedSkillId?: string | null;
  message?: string;
}

export const exchangeService = {
  async listUserExchanges(userId: string): Promise<ExchangeRequest[]> {
    const { data, error } = await supabase
      .from('exchange_requests')
      .select('*')
      .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) throw error;
    return (data ?? []) as ExchangeRequest[];
  },

  async sendRequest(senderId: string, senderName: string, input: SendExchangeInput): Promise<ExchangeRequest> {
    if (input.receiverId === senderId) {
      throw new Error('You cannot send an exchange request to yourself.');
    }

    const offered = input.offeredSkillName.trim().slice(0, 80);
    const wanted = input.wantedSkillName.trim().slice(0, 80);
    if (!offered || !wanted) {
      throw new Error('Please enter both the skill you offer and the skill you want to learn.');
    }

    // Duplicate pending request prevention (in either direction)
    const { data: existing, error: dupError } = await supabase
      .from('exchange_requests')
      .select('id, sender_id')
      .eq('status', 'pending')
      .or(
        `and(sender_id.eq.${senderId},receiver_id.eq.${input.receiverId}),and(sender_id.eq.${input.receiverId},receiver_id.eq.${senderId})`
      )
      .limit(1);

    if (dupError) throw dupError;
    if (existing && existing.length > 0) {
      const isIncoming = existing[0].sender_id === input.receiverId;
      throw new Error(
        isIncoming
          ? 'This partner has already sent you a pending exchange request. Review it in Exchange Requests.'
          : 'You already have a pending exchange request with this partner.'
      );
    }

    const { data, error } = await supabase
      .from('exchange_requests')
      .insert({
        sender_id: senderId,
        receiver_id: input.receiverId,
        offered_skill_id: input.offeredSkillId ?? null,
        wanted_skill_id: input.wantedSkillId ?? null,
        offered_skill_name: offered,
        wanted_skill_name: wanted,
        message: (input.message ?? '').trim().slice(0, 1200),
        status: 'pending',
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new Error('You already have a pending exchange request with this partner.');
      }
      throw error;
    }

    await notificationService.createNotification({
      userId: input.receiverId,
      type: 'exchange_request',
      title: 'New exchange request',
      body: `${senderName} wants to swap ${offered} for ${wanted}.`,
      link: '/exchanges',
    });

    return data as ExchangeRequest;
  },

  async updateStatus(
    exchange: ExchangeRequest,
    actorId: string,
    actorName: string,
    nextStatus: Extract<ExchangeStatus, 'accepted' | 'rejected' | 'cancelled'>
  ): Promise<ExchangeRequest> {
    if (exchange.status !== 'pending') {
      throw new Error('This exchange request has already been resolved.');
    }

    const isReceiverAction = exchange.receiver_id === actorId && (nextStatus === 'accepted' || nextStatus === 'rejected');
    const isSenderAction = exchange.sender_id === actorId && nextStatus === 'cancelled';

    if (!isReceiverAction && !isSenderAction) {
      throw new Error('You are not authorized to perform this action on this request.');
    }

    const { data, error } = await supabase
      .from('exchange_requests')
      .update({ status: nextStatus })
      .eq('id', exchange.id)
      .eq('status', 'pending')
      .select('*')
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      throw new Error('This exchange request has already been updated.');
    }

    const otherUserId = exchange.sender_id === actorId ? exchange.receiver_id : exchange.sender_id;

    if (nextStatus === 'accepted') {
      // Automatically ensure a direct conversation exists for accepted exchanges
      await supabase.rpc('get_or_create_direct_conversation', {
        other_user_id: otherUserId,
        p_exchange_request_id: exchange.id,
      });
    }

    const statusLabel = nextStatus === 'accepted' ? 'accepted' : nextStatus === 'rejected' ? 'declined' : 'cancelled';
    await notificationService.createNotification({
      userId: otherUserId,
      type: 'exchange_update',
      title: `Exchange request ${statusLabel}`,
      body: `${actorName} ${statusLabel} the ${exchange.offered_skill_name} ↔ ${exchange.wanted_skill_name} request.`,
      link: '/exchanges',
    });

    return data as ExchangeRequest;
  },
};
