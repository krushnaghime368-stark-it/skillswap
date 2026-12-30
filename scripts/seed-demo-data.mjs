import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const root = process.cwd();
const seedTag = 'skillswap-demo-v1';
const credentialsPath = resolve(root, '.demo-accounts.local.json');

function readEnvFile(path) {
  if (!existsSync(path)) return {};
  return Object.fromEntries(readFileSync(path, 'utf8').split(/\r?\n/)
    .map((line) => line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/))
    .filter(Boolean)
    .map(([, key, raw]) => [key, raw.replace(/^(['"])(.*)\1$/, '$2')]));
}

const localEnv = readEnvFile(resolve(root, '.env'));
const seedEnv = readEnvFile(resolve(root, '.env.seed.local'));
const supabaseUrl = process.env.SUPABASE_URL || seedEnv.SUPABASE_URL || localEnv.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || seedEnv.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error('Set SUPABASE_SERVICE_ROLE_KEY in .env.seed.local. SUPABASE_URL is optional when VITE_SUPABASE_URL is present in .env.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const members = [
  ['Ava Morgan', 'UX designer focused on accessible products.', 'Design', 'UX Design', 'Python'],
  ['Daniel Kim', 'Frontend developer who enjoys teaching React patterns.', 'Engineering', 'React', 'Product Design'],
  ['Priya Shah', 'Product designer interested in research and prototyping.', 'Design', 'Product Design', 'Data Analysis'],
  ['Mateo Rivera', 'Data analyst who makes complex ideas easier to understand.', 'Analytics', 'Data Analysis', 'Spanish'],
  ['Grace Chen', 'Photographer and visual storyteller.', 'Creative', 'Photography', 'Digital Marketing'],
  ['Noah Williams', 'Marketing specialist building thoughtful campaigns.', 'Marketing', 'Digital Marketing', 'Photography'],
  ['Leila Haddad', 'Bilingual tutor and community language learner.', 'Languages', 'Spanish', 'Public Speaking'],
  ['Ethan Brooks', 'Clear communicator and experienced workshop host.', 'Communication', 'Public Speaking', 'Excel'],
  ['Sofia Patel', 'Operations coordinator and spreadsheet power user.', 'Business', 'Excel', 'Video Editing'],
  ['Amir Hassan', 'Video editor creating short educational stories.', 'Creative', 'Video Editing', 'Graphic Design'],
  ['Chloe Martin', 'Graphic designer learning to build for the web.', 'Creative', 'Graphic Design', 'React'],
  ['Lucas Nguyen', 'Web developer exploring user research methods.', 'Engineering', 'Web Development', 'UX Research'],
];

const priorCredentials = existsSync(credentialsPath)
  ? JSON.parse(readFileSync(credentialsPath, 'utf8'))
  : [];
const priorByEmail = new Map(priorCredentials.map((row) => [row.email, row]));

async function findUsersByEmail(emails) {
  const found = new Map();
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const user of data.users) {
      if (emails.has(user.email?.toLowerCase())) found.set(user.email.toLowerCase(), user);
    }
    if (data.users.length < 1000) break;
  }
  return found;
}

const emails = new Set(members.map((_, i) => `member${String(i + 1).padStart(2, '0')}@skillswap-demo.test`));
const existingUsers = await findUsersByEmail(emails);
const accounts = [];

for (const [index, [name]] of members.entries()) {
  const email = `member${String(index + 1).padStart(2, '0')}@skillswap-demo.test`;
  const previous = priorByEmail.get(email);
  let user = existingUsers.get(email);
  let password = previous?.password;

  if (user && user.app_metadata?.skillswap_demo_seed !== seedTag) {
    throw new Error(`The email ${email} already belongs to a non-demo account. No password was changed.`);
  }

  if (!password) password = `${randomBytes(12).toString('base64url')}Aa1!`;
  if (user) {
    if (!previous?.password) {
      const { data, error } = await supabase.auth.admin.updateUserById(user.id, { password });
      if (error) throw error;
      user = data.user;
    }
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name },
      app_metadata: { skillswap_demo_seed: seedTag },
    });
    if (error) throw error;
    user = data.user;
    existingUsers.set(email, user);
  }
  accounts.push({ id: user.id, email, password, name });
}

// Save private login details immediately so a later data error cannot lose them.
writeFileSync(credentialsPath, `${JSON.stringify(accounts, null, 2)}\n`, { mode: 0o600 });

const profiles = members.map(([name, bio, category, teachName, learnName], index) => ({
  id: accounts[index].id,
  full_name: name,
  email: accounts[index].email,
  headline: `${category} skill exchange member`,
  bio,
  interests: `${teachName}, ${learnName}`,
  languages: index % 3 === 0 ? 'English, Spanish' : 'English',
  availability: index % 2 === 0 ? 'Weekday evenings' : 'Weekends',
  location: ['Austin, TX', 'Toronto, ON', 'London, UK', 'Singapore'][index % 4],
  onboarded: true,
  status: 'active',
}));

const { error: profileError } = await supabase.from('profiles').upsert(profiles, { onConflict: 'id' });
if (profileError) throw profileError;

const skillNames = [...new Set(members.flatMap(([, , , teach, learn]) => [teach, learn]))];
const skills = new Map();
for (const name of skillNames) {
  const { data: existing, error: selectError } = await supabase.from('skills').select('*').ilike('name', name).limit(1).maybeSingle();
  if (selectError) throw selectError;
  if (existing) {
    skills.set(name, existing);
    continue;
  }
  const category = members.find((member) => member[3] === name || member[4] === name)?.[2] || 'General';
  const { data, error } = await supabase.from('skills').insert({ name, category }).select('*').single();
  if (error) throw error;
  skills.set(name, data);
}

const userSkills = members.flatMap(([, , , teachName, learnName], index) => [
  { user_id: accounts[index].id, skill_id: skills.get(teachName).id, direction: 'teach', proficiency_level: ['Intermediate', 'Advanced', 'Beginner'][index % 3], description: `Happy to share practical ${teachName} skills and examples.` },
  { user_id: accounts[index].id, skill_id: skills.get(learnName).id, direction: 'learn', proficiency_level: ['Beginner', 'Intermediate'][index % 2], description: `Looking to build confidence in ${learnName}.` },
]);
const { error: userSkillsError } = await supabase.from('user_skills').upsert(userSkills, { onConflict: 'user_id,skill_id,direction' });
if (userSkillsError) throw userSkillsError;

const exchanges = [];
for (let index = 0; index < members.length; index += 1) {
  const next = (index + 1) % members.length;
  const status = index < 7 ? 'accepted' : index < 10 ? 'pending' : index === 10 ? 'rejected' : 'cancelled';
  const marker = `[skillswap-demo-v1] exchange ${String(index + 1).padStart(2, '0')}`;
  const input = {
    sender_id: accounts[index].id,
    receiver_id: accounts[next].id,
    offered_skill_id: skills.get(members[index][3]).id,
    wanted_skill_id: skills.get(members[index][4]).id,
    offered_skill_name: members[index][3],
    wanted_skill_name: members[index][4],
    message: marker,
    status,
  };
  const { data: existing, error: lookupError } = await supabase.from('exchange_requests').select('*')
    .eq('sender_id', input.sender_id).eq('receiver_id', input.receiver_id).eq('message', marker).limit(1).maybeSingle();
  if (lookupError) throw lookupError;
  let exchange = existing;
  if (!exchange) {
    const { data, error } = await supabase.from('exchange_requests').insert(input).select('*').single();
    if (error) throw error;
    exchange = data;
  }
  exchanges.push(exchange);
}

for (const exchange of exchanges.filter((item) => item.status === 'accepted')) {
  const { data: existing, error: lookupError } = await supabase.from('conversations').select('id')
    .eq('exchange_request_id', exchange.id).limit(1).maybeSingle();
  if (lookupError) throw lookupError;
  let conversationId = existing?.id;
  if (!conversationId) {
    const { data, error } = await supabase.from('conversations').insert({ exchange_request_id: exchange.id }).select('id').single();
    if (error) throw error;
    conversationId = data.id;
  }
  const membersRows = [exchange.sender_id, exchange.receiver_id].map((user_id) => ({ conversation_id: conversationId, user_id }));
  const { error: membersError } = await supabase.from('conversation_members').upsert(membersRows, { onConflict: 'conversation_id,user_id' });
  if (membersError) throw membersError;
  const { count, error: countError } = await supabase.from('messages').select('id', { count: 'exact', head: true }).eq('conversation_id', conversationId);
  if (countError) throw countError;
  if (!count) {
    const { error } = await supabase.from('messages').insert({
      conversation_id: conversationId,
      sender_id: exchange.sender_id,
      content: `Hi! I’m looking forward to exchanging ${exchange.offered_skill_name} for ${exchange.wanted_skill_name}.`,
    });
    if (error) throw error;
  }
}

for (const exchange of exchanges) {
  const marker = `[skillswap-demo-v1] ${exchange.id}`;
  const { data: existing, error: lookupError } = await supabase.from('notifications').select('id')
    .eq('user_id', exchange.receiver_id).eq('body', marker).limit(1).maybeSingle();
  if (lookupError) throw lookupError;
  if (!existing) {
    const type = exchange.status === 'pending' ? 'exchange_request' : 'exchange_update';
    const title = exchange.status === 'pending' ? 'Demo: new exchange request' : `Demo: exchange ${exchange.status}`;
    const { error } = await supabase.from('notifications').insert({
      user_id: exchange.receiver_id,
      type,
      title,
      body: marker,
      link: '/exchanges',
    });
    if (error) throw error;
  }
}

async function seedSessions() {
  const { error: schemaError } = await supabase.from('sessions').select('meeting_room_id').limit(0);
  if (schemaError) {
    if (!String(schemaError.message).includes('meeting_room_id') && !['42703', 'PGRST204'].includes(schemaError.code || '')) throw schemaError;
    console.warn('Skipped demo sessions because the live-meetings schema is not available. Apply migration 003_live_meetings.sql first.');
    return;
  }
  const accepted = exchanges.filter((exchange) => exchange.status === 'accepted').slice(0, 4);
  for (const [index, exchange] of accepted.entries()) {
    const title = `[Demo] ${exchange.wanted_skill_name} exchange session ${index + 1}`;
    const { data: existing, error: lookupError } = await supabase.from('sessions').select('id')
      .eq('exchange_request_id', exchange.id).eq('title', title).limit(1).maybeSingle();
    if (lookupError) throw lookupError;
    if (existing) continue;
    const past = index < 2;
    const startsAt = new Date(Date.now() + (past ? -(index + 4) : index + 1) * 86_400_000);
    const { error } = await supabase.from('sessions').insert({
      host_id: exchange.sender_id,
      partner_id: exchange.receiver_id,
      exchange_request_id: exchange.id,
      title,
      skill_name: exchange.wanted_skill_name,
      starts_at: startsAt.toISOString(),
      duration_minutes: index % 2 === 0 ? 60 : 45,
      status: past ? 'completed' : 'scheduled',
      meeting_room_id: `skillswap-demo-${randomUUID()}`,
      meet_url: '',
    });
    if (error) throw error;
  }
}

await seedSessions();
console.log(`Seeded ${accounts.length} demo accounts, profiles, skill listings, ${exchanges.length} exchange requests, accepted-exchange conversations and demo sessions where supported.`);
console.log(`Private credential copy: ${credentialsPath}`);
console.log('\nEmail / password / auth user ID');
for (const account of accounts) console.log(`${account.email} / ${account.password} / ${account.id}`);
