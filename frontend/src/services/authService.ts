import { isSupabaseConfigured, supabase } from '../lib/supabase';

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
  async signUp(email: string, password: string, fullName: string) {
    ensureConfigured();
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullName.trim(),
          name: fullName.trim(),
        },
        emailRedirectTo: `${window.location.origin}/`,
      },
    });
    if (error) throw formatAuthError(error);
    return data;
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
