import { supabase } from '../lib/supabase';
import type { ExchangeRequest, Session, SessionStatus } from '../types/database';
import { notificationService } from './notificationService';

export interface ScheduleSessionInput {
  partnerId: string;
  exchangeRequestId: string;
  title: string;
  skillName?: string;
  startsAt: string;
  durationMinutes: number;
  meetUrl?: string;
}

export interface UpdateSessionInput {
  notes?: string;
  resources?: string;
  meetUrl?: string;
  startsAt?: string;
  durationMinutes?: number;
  status?: SessionStatus;
}

function validateMeetUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim().slice(0, 500);
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    if (url.protocol === 'https:' || url.protocol === 'http:') return trimmed;
  } catch {
    // invalid URL
  }
  throw new Error('Enter a valid meeting URL (https://...).');
}

export function getJitsiMeetingUrl(roomName: string): string {
  const room = roomName.trim();
  if (!room) throw new Error('The meeting room is not available yet.');
  return `https://meet.jit.si/${encodeURIComponent(room)}#config.prejoinPageEnabled=false&config.startWithAudioMuted=true&config.disableDeepLinking=true`;
}

export const sessionService = {
  async getSessionForParticipant(sessionId: string): Promise<Session> {
    const { data, error } = await supabase.from('sessions').select('*').eq('id', sessionId).single();
    if (error) throw error;
    return data as Session;
  },

  async listUserSessions(userId: string): Promise<Session[]> {
    const { data, error } = await supabase
      .from('sessions')
      .select('*')
      .or(`host_id.eq.${userId},partner_id.eq.${userId}`)
      .order('starts_at', { ascending: true })
      .limit(200);

    if (error) throw error;
    return (data ?? []) as Session[];
  },

  async startNow(hostId: string, hostName: string, exchange: ExchangeRequest): Promise<{ session: Session; created: boolean }> {
    const accepted = await this.getAcceptedExchange(hostId, exchange.id);
    const partnerId = accepted.sender_id === hostId ? accepted.receiver_id : accepted.sender_id;
    const activeStatuses = ['scheduled', 'host_completed', 'partner_completed'];
    const { data: existing, error: existingError } = await supabase
      .from('sessions')
      .select('*')
      .eq('exchange_request_id', accepted.id)
      .eq('session_kind', 'instant')
      .in('status', activeStatuses)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing) return { session: existing as Session, created: false };

    const title = `${accepted.wanted_skill_name} / ${accepted.offered_skill_name} — Live session`.slice(0, 120);
    const startsAt = new Date().toISOString();
    const { data, error } = await supabase
      .from('sessions')
      .insert({
        host_id: hostId,
        partner_id: partnerId,
        exchange_request_id: accepted.id,
        title,
        skill_name: `${accepted.wanted_skill_name} / ${accepted.offered_skill_name}`.slice(0, 80),
        starts_at: startsAt,
        duration_minutes: 60,
        status: 'scheduled',
        session_kind: 'instant',
        meet_url: '',
        meeting_room_id: `skillswap-${crypto.randomUUID()}`,
      })
      .select('*')
      .single();

    if (error?.code === '23505') {
      const { data: active, error: activeError } = await supabase
        .from('sessions')
        .select('*')
        .eq('exchange_request_id', accepted.id)
        .eq('session_kind', 'instant')
        .in('status', activeStatuses)
        .maybeSingle();
      if (activeError) throw activeError;
      if (active) return { session: active as Session, created: false };
    }
    if (error) throw error;

    await notificationService.createNotification({
      userId: partnerId,
      type: 'session',
      title: 'Your exchange partner started a session',
      body: `${hostName} started a live ${accepted.wanted_skill_name} / ${accepted.offered_skill_name} session. Join now.`,
      link: `/meeting/${data.id}`,
    });
    return { session: data as Session, created: true };
  },

  async getAcceptedExchange(actorId: string, exchangeId: string): Promise<ExchangeRequest> {
    const { data, error } = await supabase
      .from('exchange_requests')
      .select('*')
      .eq('id', exchangeId)
      .eq('status', 'accepted')
      .single();
    if (error) throw error;
    const exchange = data as ExchangeRequest;
    if (exchange.sender_id !== actorId && exchange.receiver_id !== actorId) {
      throw new Error('Only members of this accepted exchange can create a session.');
    }
    return exchange;
  },

  async scheduleSession(hostId: string, hostName: string, input: ScheduleSessionInput): Promise<Session> {
    if (input.partnerId === hostId) {
      throw new Error('Choose a different learning partner.');
    }

    const exchange = await this.getAcceptedExchange(hostId, input.exchangeRequestId);
    const expectedPartner = exchange.sender_id === hostId ? exchange.receiver_id : exchange.sender_id;
    if (input.partnerId !== expectedPartner) throw new Error('The selected partner does not belong to this exchange.');

    const title = input.title.trim().slice(0, 120) || `${exchange.wanted_skill_name} / ${exchange.offered_skill_name} session`.slice(0, 120);
    const starts = new Date(input.startsAt);
    if (!Number.isFinite(starts.getTime()) || starts.getTime() <= Date.now()) {
      throw new Error('Choose a future date and time.');
    }

    const allowedDurations = [30, 45, 60];
    if (!allowedDurations.includes(input.durationMinutes)) {
      throw new Error('Select a valid session duration (30, 45, or 60 minutes).');
    }

    const meetUrl = validateMeetUrl(input.meetUrl);
    const end = new Date(starts.getTime() + input.durationMinutes * 60000).toISOString();
    const windowStart = new Date(starts.getTime() - 120 * 60000).toISOString();

    const { data: conflicts, error: conflictError } = await supabase
      .from('sessions')
      .select('starts_at, duration_minutes')
      .eq('status', 'scheduled')
      .or(`host_id.in.(${hostId},${input.partnerId}),partner_id.in.(${hostId},${input.partnerId})`)
      .lt('starts_at', end)
      .gte('starts_at', windowStart);

    if (conflictError) throw conflictError;
    const hasOverlap = (conflicts ?? []).some(
      (s) => new Date(s.starts_at).getTime() + s.duration_minutes * 60000 > starts.getTime()
    );
    if (hasOverlap) {
      throw new Error('One of the participants already has a scheduled session at that time.');
    }

    const { data, error } = await supabase
      .from('sessions')
      .insert({
        host_id: hostId,
        partner_id: input.partnerId,
        exchange_request_id: input.exchangeRequestId ?? null,
        title,
        skill_name: (input.skillName ?? '').trim().slice(0, 80),
        starts_at: starts.toISOString(),
        duration_minutes: input.durationMinutes,
        status: 'scheduled',
        meet_url: meetUrl,
        meeting_room_id: `skillswap-${crypto.randomUUID()}`,
      })
      .select('*')
      .single();

    if (error?.code === '23505') throw new Error('A session is already booked for this exchange at that start time.');
    if (error) throw error;

    await notificationService.createNotification({
      userId: input.partnerId,
      type: 'session',
      title: 'New session scheduled',
      body: `${hostName} scheduled "${title}".`,
      link: `/meeting/${data.id}`,
    });

    return data as Session;
  },

  async updateSession(
    session: Session,
    actorId: string,
    actorName: string,
    input: UpdateSessionInput
  ): Promise<Session> {
    if (session.host_id !== actorId && session.partner_id !== actorId) {
      throw new Error('You are not a participant in this session.');
    }

    const patch: Record<string, unknown> = {};
    if (input.notes !== undefined) patch.notes = input.notes.trim().slice(0, 8000);
    if (input.resources !== undefined) patch.resources = input.resources.trim().slice(0, 4000);
    if (input.meetUrl !== undefined) patch.meet_url = validateMeetUrl(input.meetUrl);

    if (input.startsAt !== undefined) {
      const nextStart = new Date(input.startsAt);
      if (!Number.isFinite(nextStart.getTime()) || nextStart.getTime() < Date.now()) {
        throw new Error('Rescheduled date & time must be in the future.');
      }
      patch.starts_at = nextStart.toISOString();
    }

    if (input.durationMinutes !== undefined) {
      if (![30, 45, 60, 90, 120].includes(input.durationMinutes)) {
        throw new Error('Select a valid session duration.');
      }
      patch.duration_minutes = input.durationMinutes;
    }

    if (input.status !== undefined) {
      if (session.status !== 'scheduled' || input.status !== 'cancelled') {
        throw new Error('This session status can no longer be changed.');
      }
      patch.status = input.status;
    }

    const { data, error } = await supabase
      .from('sessions')
      .update(patch)
      .eq('id', session.id)
      .select('*')
      .single();

    if (error) throw error;

    const otherUserId = session.host_id === actorId ? session.partner_id : session.host_id;
    if (input.status === 'cancelled') {
      await notificationService.createNotification({
        userId: otherUserId,
        type: 'session',
        title: `Session ${input.status}`,
        body: `${actorName} marked "${session.title}" as ${input.status}.`,
        link: `/learning-room?session=${session.id}`,
      });
    } else if (input.startsAt !== undefined) {
      await notificationService.createNotification({
        userId: otherUserId,
        type: 'session',
        title: 'Session rescheduled',
        body: `${actorName} rescheduled "${session.title}".`,
        link: `/learning-room?session=${session.id}`,
      });
    }

    return data as Session;
  },

  async confirmCompletion(sessionId: string): Promise<Session> {
    const { error } = await supabase.rpc('confirm_session_completion', { p_session_id: sessionId });
    if (error) throw error;
    const { data: session, error: readError } = await supabase.from('sessions').select('*').eq('id', sessionId).single();
    if (readError) throw readError;
    return session as Session;
  },
};
