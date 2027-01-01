import { createClient } from '@supabase/supabase-js';
import db from './db-client.js';
import { assertSameOrigin, fail, method, route, text } from '../server/helpers.js';

const recoveryQuestions = new Set(['first_pet', 'first_school', 'birth_city', 'childhood_friend']);

export default route(async (req, res) => {
  if (req.method !== 'POST') return method();
  assertSameOrigin(req);

  const email = text(req.body?.email, 254).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const fullName = text(req.body?.fullName, 60);
  const recoveryQuestion = text(req.body?.recoveryQuestion, 40);
  const recoveryAnswer = text(req.body?.recoveryAnswer, 100);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email address.');
  if (password.length < 8 || password.length > 128) fail(400, 'Your password must be between 8 and 128 characters.');
  if (!fullName) fail(400, 'Enter your name.');
  if (!recoveryQuestions.has(recoveryQuestion) || !recoveryAnswer) {
    fail(400, 'Choose a security question and enter its answer.');
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY
    || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    || process.env.VITE_SUPABASE_ANON_KEY
    || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !anonKey) fail(503, 'Supabase authentication is not configured.');

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const requestOrigin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  const requestedRedirect = text(req.body?.emailRedirectTo, 500);
  let emailRedirectTo;
  if (requestOrigin && requestedRedirect) {
    try {
      const origin = new URL(requestOrigin);
      const redirect = new URL(requestedRedirect);
      if (redirect.origin !== origin.origin || !['http:', 'https:'].includes(redirect.protocol)) {
        fail(400, 'Invalid email confirmation redirect.');
      }
      emailRedirectTo = redirect.toString();
    } catch (error) {
      if (error instanceof Error && 'status' in error) throw error;
      fail(400, 'Invalid email confirmation redirect.');
    }
  }

  const { data, error } = await authClient.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, name: fullName },
      ...(emailRedirectTo ? { emailRedirectTo } : {}),
    },
  });
  if (error) throw error;

  if (data.user?.id && data.user.email?.toLowerCase() === email) {
    const { error: recoveryError } = await db.rpc('store_account_recovery_answer', {
      p_user_id: data.user.id,
      p_question: recoveryQuestion,
      p_answer: recoveryAnswer,
    });
    if (recoveryError) {
      const { error: cleanupError } = await db.auth.admin.deleteUser(data.user.id);
      if (cleanupError) console.error('Unable to roll back an incomplete signup.', cleanupError);
      throw recoveryError;
    }
  }

  return res.json({ user: data.user, session: data.session });
});
