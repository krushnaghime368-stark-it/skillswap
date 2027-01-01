import { supabase } from '../lib/supabase';
import { apiUrl } from './api';

export type AssistantChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export const assistantService = {
  async ask(messages: AssistantChatMessage[]) {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!data.session) throw new Error('Sign in again to use the assistant.');

    const response = await fetch(apiUrl('/api/assistant'), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${data.session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ messages }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(typeof result.error === 'string' ? result.error : 'The assistant could not answer right now.');
    }
    if (typeof result.answer !== 'string') throw new Error('The assistant returned an invalid reply.');
    return result.answer;
  },
};
