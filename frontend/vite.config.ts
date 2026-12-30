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

export default defineConfig(async ({ mode }) => {
  const projectRoot = fileURLToPath(new URL('..', import.meta.url));
  const env = loadEnv(mode, projectRoot, '');
  const plugins = [react(), tailwindcss(), chatbotDevApi(env)];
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
