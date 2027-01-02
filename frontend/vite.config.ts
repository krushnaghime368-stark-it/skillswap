import { defineConfig, loadEnv, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { answerAssistant } from '../backend/assistant/chat.js';

function json(res: ServerResponse, status: number, body: Record<string, string>) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function failure(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

function chatbotDevApi(env: Record<string, string>): Plugin {
  return {
    name: 'skillswap-chatbot-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/assistant', (req: IncomingMessage, res: ServerResponse, next) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          next();
          return;
        }

        void (async () => {
          const apiKey = env.GROQ_API_KEY;
          const supabaseUrl = env.VITE_SUPABASE_URL;
          const supabaseKey = env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY;
          if (!apiKey) throw failure(503, 'The website assistant is not configured yet.');
          if (!supabaseUrl || !supabaseKey) throw failure(503, 'Supabase is not configured for local chat.');

          const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
          if (!token) throw failure(401, 'Sign in to use the website assistant.');

          const sessionResponse = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, {
            headers: { apikey: supabaseKey, Authorization: `Bearer ${token}` },
          });
          if (!sessionResponse.ok) throw failure(401, 'Your session expired. Please sign in again.');

          let raw = '';
          for await (const chunk of req) {
            raw += chunk.toString();
            if (raw.length > 16_000) throw failure(413, 'That chat request is too long.');
          }
          let body: { messages?: unknown };
          try {
            body = JSON.parse(raw) as { messages?: unknown };
          } catch {
            throw failure(400, 'That chat request is not valid JSON.');
          }

          const answer = await answerAssistant(body.messages, apiKey, env.GROQ_MODEL);
          json(res, 200, { answer });
        })().catch((cause: unknown) => {
          const err: Error & { status?: number } = cause instanceof Error
            ? cause as Error & { status?: number }
            : new Error('The assistant could not answer right now.');
          json(res, err.status || 500, { error: err.status ? err.message : 'The assistant could not answer right now. Please try again.' });
        });
      });
    },
  };
}

function authDevApi(env: Record<string, string>): Plugin {
  return {
    name: 'skillswap-auth-dev-api',
    configureServer(server) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        const pathname = req.url?.split('?')[0];
        if (pathname !== '/api/signup' && pathname !== '/api/recovery') {
          next();
          return;
        }

        const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
        const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || env.VITE_SUPABASE_URL;
        const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY;
        if (!serviceKey || !supabaseUrl || !anonKey) {
          json(res, 503, { error: 'Supabase server credentials are not configured for authentication recovery.' });
          return;
        }

        process.env.NEXT_PUBLIC_SUPABASE_URL = supabaseUrl;
        process.env.SUPABASE_SERVICE_ROLE_KEY = serviceKey;
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = anonKey;
        process.env.VITE_SUPABASE_URL = supabaseUrl;
        process.env.VITE_SUPABASE_ANON_KEY = anonKey;

        let body: unknown = {};
        if (req.method === 'POST') {
          let raw = '';
          for await (const chunk of req) {
            raw += chunk.toString();
            if (raw.length > 16_000) {
              json(res, 413, { error: 'That authentication request is too large.' });
              return;
            }
          }
          try {
            body = JSON.parse(raw);
          } catch {
            json(res, 400, { error: 'That authentication request is not valid JSON.' });
            return;
          }
        }
        (req as IncomingMessage & { body?: unknown }).body = body;

        const adaptedResponse = {
          setHeader: res.setHeader.bind(res),
          status(status: number) {
            res.statusCode = status;
            return this;
          },
          json(payload: unknown) {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify(payload));
            return this;
          },
          end() {
            res.end();
            return this;
          },
        };

        try {
          let handler: (request: IncomingMessage, response: typeof adaptedResponse) => Promise<unknown>;
          if (pathname === '/api/signup') {
            // @ts-expect-error The Vercel API handler is JavaScript and uses the adapted response above.
            handler = (await import('../backend/api/signup.js')).default;
          } else {
            // @ts-expect-error The Vercel API handler is JavaScript and uses the adapted response above.
            handler = (await import('../backend/api/recovery.js')).default;
          }
          await handler(req, adaptedResponse);
        } catch (cause) {
          const error: Error & { status?: number } = cause instanceof Error
            ? cause as Error & { status?: number }
            : new Error('Authentication request failed.');
          const status = error.status || 500;
          if (status === 500) console.error(error);
          json(res, status, { error: status === 500 ? 'Could not complete the request. Please try again.' : error.message });
        }
      });
    },
  };
}

function dailyMeetingDevApi(env: Record<string, string>): Plugin {
  return {
    name: 'skillswap-daily-meeting-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/daily-meeting-token', (req: IncomingMessage, res: ServerResponse) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }

        const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
        const supabaseUrl = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || env.VITE_SUPABASE_URL;
        if (!serviceKey || !supabaseUrl || !env.DAILY_API_KEY || !env.DAILY_DOMAIN) {
          json(res, 503, { error: 'Daily meeting access is not configured for local development.' });
          return;
        }

        process.env.SUPABASE_URL = supabaseUrl;
        process.env.SUPABASE_SERVICE_ROLE_KEY = serviceKey;
        process.env.DAILY_API_KEY = env.DAILY_API_KEY;
        process.env.DAILY_DOMAIN = env.DAILY_DOMAIN;

        void (async () => {
          let body: unknown;
          if (req.method === 'POST') {
            let raw = '';
            for await (const chunk of req) {
              raw += chunk.toString();
              if (raw.length > 4_000) throw failure(413, 'That meeting request is too large.');
            }
            try {
              body = JSON.parse(raw);
            } catch {
              throw failure(400, 'That meeting request is not valid JSON.');
            }
          }
          (req as IncomingMessage & { body?: unknown }).body = body;

          const adaptedResponse = {
            setHeader: res.setHeader.bind(res),
            status(status: number) {
              res.statusCode = status;
              return this;
            },
            json(payload: unknown) {
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify(payload));
              return this;
            },
            end() {
              res.end();
              return this;
            },
          };

          // @ts-expect-error The API handler uses the Express response adapter above.
          const handler = (await import('../backend/api/daily-meeting-token.js')).default;
          await handler(req, adaptedResponse);
        })().catch((cause: unknown) => {
          const err: Error & { status?: number } = cause instanceof Error
            ? cause as Error & { status?: number }
            : new Error('The Daily meeting could not be prepared.');
          json(res, err.status || 500, { error: err.status ? err.message : 'The Daily meeting could not be prepared.' });
        });
      });
    },
  };
}

export default defineConfig(async ({ mode }) => {
  const projectRoot = fileURLToPath(new URL('..', import.meta.url));
  const env = loadEnv(mode, projectRoot, '');
  const plugins = [react(), tailwindcss(), chatbotDevApi(env), authDevApi(env), dailyMeetingDevApi(env)];
  try {
    // @ts-expect-error Optional dev-only source tagging plugin
    const m = await import('./.vite-source-tags.js');
    plugins.push(m.sourceTags());
  } catch {
    // Optional plugin not available
  }

  return {
    plugins,
    root: fileURLToPath(new URL('.', import.meta.url)),
    envDir: '..',
    server: { host: true, allowedHosts: true as const },
    envPrefix: ['VITE_'],
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            charts: ['recharts'],
            motion: ['framer-motion'],
            supabase: ['@supabase/supabase-js'],
          },
        },
      },
    },
  };
});
