import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { apiUrl } from './api';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readResponseBody(response: Response): Promise<Record<string, unknown>> {
  const body = await response.text();
  if (!body.trim()) return {};

  try {
    const parsed: unknown = JSON.parse(body);
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function ensureConfigured() {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.');
  }
}

function formatAuthError(error: unknown): Error {
  const msg = error instanceof Error ? error.message : 'Authentication failed.';
  if (/email rate limit exceeded/i.test(msg)) {
    return new Error(
      'Supabase email rate limit exceeded (default built-in limit is ~2–4 emails/hour). For testing, disable "Confirm email" in Supabase Dashboard → Authentication → Providers → Email, or wait before trying again.'
    );
  }
  return error instanceof Error ? error : new Error(msg);
}

export const authService = {
  async signUp(email: string, password: string, fullName: string, recoveryQuestion: string, recoveryAnswer: string) {
    ensureConfigured();
    const response = await fetch(apiUrl('/api/signup'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        recoveryQuestion,
        recoveryAnswer: recoveryAnswer.trim(),
        emailRedirectTo: `${window.location.origin}/`,
      }),
    });
    const result = await readResponseBody(response);
    if (!response.ok) {
      throw formatAuthError(new Error(typeof result.error === 'string' ? result.error : 'Unable to create your account.'));
    }
    const session = result.session;
    if (
      isRecord(session)
      && typeof session.access_token === 'string'
      && typeof session.refresh_token === 'string'
    ) {
      const { data, error } = await supabase.auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      });
      if (error) throw formatAuthError(error);
      return { ...result, session: data.session };
    }
    return result;
  },

  async resetPasswordWithQuestion(email: string, question: string, answer: string, password: string) {
    ensureConfigured();
    const response = await fetch(apiUrl('/api/recovery'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), question, answer: answer.trim(), password }),
    });
    const result = await readResponseBody(response);
    if (!response.ok) {
      throw new Error(typeof result.error === 'string' ? result.error : 'Unable to verify recovery details.');
    }
    return result;
  },

  async signIn(email: string, password: string) {
    ensureConfigured();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;
    return data;
  },

  async signOut() {
    ensureConfigured();
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },

  async sendPasswordResetEmail(email: string) {
    ensureConfigured();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/#/reset-password`,
    });
    if (error) throw formatAuthError(error);
  },

  async updatePassword(newPassword: string) {
    ensureConfigured();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
  },
};
