import express from 'express';
import { pathToFileURL } from 'node:url';
import admin from '../api/admin.js';
import assistant from '../api/assistant.js';
import community from '../api/community.js';
import dailyMeetingToken from '../api/daily-meeting-token.js';
import exchanges from '../api/exchanges.js';
import learningResources from '../api/learning-resources.js';
import messages from '../api/messages.js';
import profile from '../api/profile.js';
import recovery from '../api/recovery.js';
import sessions from '../api/sessions.js';
import signup from '../api/signup.js';
import skills from '../api/skills.js';
import workspace from '../api/workspace.js';
import { getFrontendOrigins, isAllowedOrigin } from './origin.js';

const apiHandlers = {
  '/api/admin': admin,
  '/api/assistant': assistant,
  '/api/community': community,
  '/api/daily-meeting-token': dailyMeetingToken,
  '/api/exchanges': exchanges,
  '/api/learning-resources': learningResources,
  '/api/messages': messages,
  '/api/profile': profile,
  '/api/sessions': sessions,
  '/api/skills': skills,
  '/api/workspace': workspace,
  '/api/signup': signup,
  '/api/recovery': recovery,
};
const frontendOrigins = getFrontendOrigins();
const app = express();

app.disable('x-powered-by');
app.locals.apiRoutes = Object.keys(apiHandlers);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (typeof origin === 'string') {
    if (!isAllowedOrigin(origin, req.headers.host, frontendOrigins)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.vary('Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  return next();
});
app.use(express.json({ limit: '16kb' }));

for (const [path, handler] of Object.entries(apiHandlers)) {
  app.all(path, handler);
}

app.use((req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) console.error(error);
  const message = status === 400
    ? 'Invalid JSON request.'
    : 'Could not complete the request. Please try again.';
  return res.status(status).json({ error: message });
});

export { app, apiHandlers };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid TCP port number.');
  }
  app.listen(port, '0.0.0.0', () => {
    console.log(`SkillSwap API listening on 0.0.0.0:${port}`);
  });
}
