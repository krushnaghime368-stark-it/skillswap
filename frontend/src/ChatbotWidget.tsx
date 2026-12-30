import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageCircle, Send, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { assistantService, type AssistantChatMessage } from './services/assistantService';

const suggestedQuestions = [
  'How do I find a mentor?',
  'When can I schedule a meeting?',
  'Where are shared resources?',
];

export function ChatbotWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<AssistantChatMessage[]>([
    { role: 'assistant', content: 'Hi! Ask me a quick question about using SkillSwap.' },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const logEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (open) logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, busy, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  async function sendQuestion(question = input) {
    const content = question.trim();
    if (!content || busy) return;

    const next = [...messages, { role: 'user' as const, content }];
    setMessages(next);
    setInput('');
    setError('');
    setBusy(true);
    try {
      const answer = await assistantService.ask(next);
      setMessages((current) => [...current, { role: 'assistant', content: answer }]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The assistant could not answer right now.');
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendQuestion();
  }

  return (
    <div className="chatbot-widget">
      <AnimatePresence>
        {open && (
          <motion.section
            className="chatbot-panel"
            role="dialog"
            aria-label="SkillSwap chatbot"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.16 }}
          >
            <header className="chatbot-header">
              <span className="chatbot-avatar"><Sparkles size={19} /></span>
              <div><strong>SkillSwap Help</strong><small>Ask a quick website question</small></div>
              <button type="button" className="chatbot-close" onClick={() => setOpen(false)} aria-label="Close chatbot">
                <X size={18} />
              </button>
            </header>
            <div className="chatbot-log" role="log" aria-live="polite" aria-relevant="additions text">
              {messages.map((message, index) => (
                <div className={`chatbot-message ${message.role}`} key={`${index}-${message.role}`}>
                  <span>{message.role === 'assistant' ? 'SkillSwap Help' : 'You'}</span>
                  <p>{message.content}</p>
                </div>
              ))}
              {busy && <div className="chatbot-thinking" role="status">Thinking…</div>}
              <div ref={logEndRef} />
            </div>
            {messages.length === 1 && (
              <div className="chatbot-suggestions" aria-label="Suggested questions">
                {suggestedQuestions.map((question) => (
                  <button type="button" key={question} disabled={busy} onClick={() => void sendQuestion(question)}>
                    {question}
                  </button>
                ))}
              </div>
            )}
            {error && <p className="chatbot-error" role="alert">{error}</p>}
            <form className="chatbot-form" onSubmit={submit}>
              <input
                ref={inputRef}
                aria-label="Ask SkillSwap Help"
                placeholder="Type your question…"
                maxLength={800}
                value={input}
                onChange={(event) => setInput(event.target.value)}
              />
              <button type="submit" aria-label="Send question" disabled={busy || !input.trim()}>
                <Send size={17} />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
      <button
        type="button"
        className={`chatbot-launcher ${open ? 'open' : ''}`}
        aria-label={open ? 'Close SkillSwap chatbot' : 'Open SkillSwap chatbot'}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X size={24} /> : <MessageCircle size={25} />}
        {!open && <span className="chatbot-launcher-sparkle"><Sparkles size={12} /></span>}
      </button>
    </div>
  );
}
