import db from './db-client.js';
import { account, fail, method, rows, route, text } from '../server/helpers.js';

const chatInstructions = `You are the SkillSwap website assistant. Answer brief questions about using this website in a friendly, practical way, usually in 1–3 short sentences.

You can explain these features: members create or update a profile and list skills they can teach or want to learn; Explore Skills helps find members and mentors; users can request a two-way skill exchange and message a partner; sessions can be scheduled after an exchange is accepted; Meetings and the schedule show sessions and meeting links; Resources contains shared learning materials; My Learning and My Teaching show the member's learning and teaching activity; Settings contains account and privacy controls.

Only answer questions about SkillSwap and how to use its features. For unrelated requests, politely say you can help with SkillSwap questions. Do not claim to see or change a user's account, messages, schedule, or data. If you are unsure about a feature, say so and point the user to the relevant page.`;

async function chat(req, res) {
  if (req.method !== 'POST') return method();

  await account(db, req, true);
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) fail(503, 'The website assistant is not configured yet.');

  const input = req.body?.messages;
  if (!Array.isArray(input) || input.length === 0) fail(400, 'Write a question first.');

  const messages = input.slice(-12).map((message) => {
    if (!message || !['user', 'assistant'].includes(message.role)) {
      fail(400, 'That chat message is not valid.');
    }
    const content = text(message.content, 800);
    if (!content) fail(400, 'Chat messages cannot be empty.');
    return { role: message.role, content };
  });
  if (messages.at(-1)?.role !== 'user') fail(400, 'Send a question to continue.');

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      messages: [{ role: 'system', content: chatInstructions }, ...messages],
      max_tokens: 300,
      temperature: 0.3,
    }),
  });

  if (!response.ok) {
    if (response.status === 429) fail(503, 'The assistant is busy right now. Please try again shortly.');
    fail(502, 'The assistant could not answer right now. Please try again.');
  }

  const result = await response.json();
  const answer = text(result.choices?.[0]?.message?.content, 1800);
  if (!answer) fail(502, 'The assistant returned an empty answer. Please try again.');
  return res.json({ answer });
}

export default route(async (req, res) => {
  if (req.method === 'POST') return chat(req, res);
  if (req.method !== 'GET') return method();

  const me = await account(db, req);
  const skill = text(req.query?.skill, 80);
  const library = await rows(db.from('ss_resources').select('*').order('position').limit(100));
  const yours = me
    ? await rows(db.from('ss_skills').select('name,level').eq('person_id', me.id).eq('direction', 'learn'))
    : [];
  const norm = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
  const options = [...new Set(library.map((resource) => resource.skill))];
  const goal = skill || yours.find((item) => options.some((option) => norm(option) === norm(item.name)))?.name || options[0] || '';

  return res.json({
    options,
    goal,
    resources: library.filter((resource) => norm(resource.skill) === norm(goal)),
    mode: 'curated',
  });
});
