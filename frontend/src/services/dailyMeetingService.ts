import { supabase } from '../lib/supabase';
import { apiUrl } from './api';

export interface DailyMeetingAccess {
  url: string;
  token: string;
  expiresAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function requestDailyMeetingAccess(sessionId: string): Promise<DailyMeetingAccess> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new Error('Sign in again to join this meeting.');

  const response = await fetch(apiUrl('/api/daily-meeting-token'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ sessionId }),
  });
  const raw = await response.text();
  let body: unknown = {};
  if (raw.trim()) {
    try {
      body = JSON.parse(raw);
    } catch {
      body = {};
    }
  }

  const result = isRecord(body) ? body : {};
  if (!response.ok) {
    throw new Error(typeof result.error === 'string' ? result.error : 'Could not authorize this Daily meeting.');
  }
  if (
    typeof result.url !== 'string'
    || typeof result.token !== 'string'
    || typeof result.expiresAt !== 'number'
  ) {
    throw new Error('The meeting service returned an invalid authorization response.');
  }

  let roomUrl: URL;
  try {
    roomUrl = new URL(result.url);
  } catch {
    throw new Error('The meeting service returned an invalid room URL.');
  }
  if (roomUrl.protocol !== 'https:' || !roomUrl.hostname.endsWith('.daily.co')) {
    throw new Error('The meeting service returned an unexpected room URL.');
  }

  return { url: roomUrl.toString(), token: result.token, expiresAt: result.expiresAt };
}
