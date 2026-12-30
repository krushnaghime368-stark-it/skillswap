const chatInstructions = `You are the SkillSwap website assistant. Answer brief questions about using this website in a friendly, practical way, usually in 1–3 short sentences.

You can explain these features: members create or update a profile and list skills they can teach or want to learn; Explore Skills helps find members and mentors; users can request a two-way skill exchange and message a partner; sessions can be scheduled after an exchange is accepted; Meetings and the schedule show sessions and meeting links; Resources contains shared learning materials; My Learning and My Teaching show the member's learning and teaching activity; Settings contains account and privacy controls.

Only answer questions about SkillSwap and how to use its features. For unrelated requests, politely say you can help with SkillSwap questions. Do not claim to see or change a user's account, messages, schedule, or data. If you are unsure about a feature, say so and point the user to the relevant page.`;

function reject(status, message) {
  throw Object.assign(new Error(message), { status });
}

function boundedText(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export async function answerAssistant(messagesInput, apiKey, model = 'openai/gpt-oss-20b') {
  if (!apiKey) reject(503, 'The website assistant is not configured yet.');
  if (!Array.isArray(messagesInput) || messagesInput.length === 0) reject(400, 'Write a question first.');

  const messages = messagesInput.slice(-12).map((message) => {
    if (!message || !['user', 'assistant'].includes(message.role)) {
      reject(400, 'That chat message is not valid.');
    }
    const content = boundedText(message.content, 800);
    if (!content) reject(400, 'Chat messages cannot be empty.');
    return { role: message.role, content };
  });
  if (messages.at(-1)?.role !== 'user') reject(400, 'Send a question to continue.');

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: chatInstructions }, ...messages],
      max_tokens: 300,
      temperature: 0.3,
    }),
  });

  if (!response.ok) {
    if (response.status === 429) reject(503, 'The assistant is busy right now. Please try again shortly.');
    if (response.status === 401 || response.status === 403) reject(502, 'Groq rejected the API key. Check GROQ_API_KEY in your server environment.');
    if (response.status === 400) reject(502, 'Groq rejected the model or request. Check the GROQ_MODEL setting.');
    reject(502, 'The assistant could not answer right now. Please try again.');
  }

  const result = await response.json();
  const answer = boundedText(result.choices?.[0]?.message?.content, 1800);
  if (!answer) reject(502, 'The assistant returned an empty answer. Please try again.');
  return answer;
}
