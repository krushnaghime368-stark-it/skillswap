import db from './db-client.js';
import { assertSameOrigin, fail, method, route, text } from '../server/helpers.js';

const recoveryQuestions = new Set(['first_pet', 'first_school', 'birth_city', 'childhood_friend']);

export default route(async (req, res) => {
  if (req.method !== 'POST') return method();
  assertSameOrigin(req);

  const email = text(req.body?.email, 254).toLowerCase();
  const question = text(req.body?.question, 40);
  const answer = text(req.body?.answer, 100).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email address.');
  if (!recoveryQuestions.has(question) || !answer) fail(400, 'Choose your recovery question and enter its answer.');
  if (password.length < 8 || password.length > 128) fail(400, 'Your password must be between 8 and 128 characters.');

  const { data: userId, error: verificationError } = await db.rpc('verify_account_recovery_answer', {
    p_email: email,
    p_question: question,
    p_answer: answer,
  });
  if (verificationError) throw verificationError;
  if (typeof userId !== 'string') {
    fail(400, 'Those recovery details are incorrect or temporarily locked. You can also request an email reset link.');
  }

  const { error: updateError } = await db.auth.admin.updateUserById(userId, { password });
  if (updateError) throw updateError;

  return res.json({ message: 'Password updated. You can now sign in.' });
});
