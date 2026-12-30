import db from './db-client.js';
import { account, fail, method, rows, route, text } from '../server/helpers.js';
import { answerAssistant } from '../assistant/chat.js';

async function chat(req, res) {
  if (req.method !== 'POST') return method();

  await account(db, req, true);
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) fail(503, 'The website assistant is not configured yet.');
  const answer = await answerAssistant(req.body?.messages, apiKey, process.env.GROQ_MODEL);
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
