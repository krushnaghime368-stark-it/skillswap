import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const { createDailyMeetingTokenHandler } = await import('./daily-meeting-token.js');

const sessionId = '8f4d8aa4-00b8-4a7b-91b7-f2c02100e110';
const hostId = 'user-host';
const partnerId = 'user-partner';
const exchangeId = 'exchange-1';

function createDatabase({ userId = hostId, exchangeStatus = 'accepted' } = {}) {
  return {
    auth: {
      getUser: async (token) => ({
        data: { user: token ? { id: userId, email: 'host@example.test', user_metadata: { full_name: 'Host User' } } : null },
        error: token ? null : new Error('Missing token'),
      }),
    },
    from(table) {
      const filters = {};
      const query = {
        select() { return query; },
        eq(column, value) { filters[column] = value; return query; },
        async maybeSingle() {
          if (table === 'sessions' && filters.id === sessionId) {
            return {
              data: {
                id: sessionId,
                host_id: hostId,
                partner_id: partnerId,
                exchange_request_id: exchangeId,
                status: 'scheduled',
                starts_at: new Date(Date.now() - 60_000).toISOString(),
              },
              error: null,
            };
          }
          if (table === 'exchange_requests' && filters.id === exchangeId) {
            return {
              data: { id: exchangeId, sender_id: hostId, receiver_id: partnerId, status: exchangeStatus },
              error: null,
            };
          }
          return { data: null, error: null };
        },
      };
      return query;
    },
  };
}

function createResponse(status, body) {
  return {
    status,
    ok: status >= 200 && status < 300,
    text: async () => JSON.stringify(body),
  };
}

async function invoke(handler, { authorization = 'Bearer valid-token', body = { sessionId } } = {}) {
  const result = { status: 200, headers: {}, body: null };
  const response = {
    setHeader(name, value) { result.headers[name] = value; },
    status(status) { result.status = status; return response; },
    json(body) { result.body = body; return response; },
    end() { return response; },
  };
  await handler({ method: 'POST', headers: { authorization }, body }, response);
  return result;
}

test('rejects callers without a Supabase bearer token before contacting Daily', async () => {
  let dailyRequests = 0;
  const handler = createDailyMeetingTokenHandler({
    database: createDatabase(),
    fetchImpl: async () => { dailyRequests += 1; return createResponse(200, {}); },
    env: { DAILY_API_KEY: 'test-daily-key', DAILY_DOMAIN: 'skill-swap99.daily.co' },
  });

  const result = await invoke(handler, { authorization: '' });

  assert.equal(result.status, 401);
  assert.equal(dailyRequests, 0);
});

test('rejects authenticated users who are not session participants', async () => {
  let dailyRequests = 0;
  const handler = createDailyMeetingTokenHandler({
    database: createDatabase({ userId: 'unrelated-user' }),
    fetchImpl: async () => { dailyRequests += 1; return createResponse(200, {}); },
    env: { DAILY_API_KEY: 'test-daily-key', DAILY_DOMAIN: 'skill-swap99.daily.co' },
  });

  const result = await invoke(handler);

  assert.equal(result.status, 403);
  assert.equal(dailyRequests, 0);
});

test('rejects participants when their exchange is not accepted', async () => {
  let dailyRequests = 0;
  const handler = createDailyMeetingTokenHandler({
    database: createDatabase({ exchangeStatus: 'pending' }),
    fetchImpl: async () => { dailyRequests += 1; return createResponse(200, {}); },
    env: { DAILY_API_KEY: 'test-daily-key', DAILY_DOMAIN: 'skill-swap99.daily.co' },
  });

  const result = await invoke(handler);

  assert.equal(result.status, 403);
  assert.equal(dailyRequests, 0);
});

test('creates a private participant token for the verified session room', async () => {
  const dailyRequests = [];
  const handler = createDailyMeetingTokenHandler({
    database: createDatabase(),
    fetchImpl: async (url, options) => {
      dailyRequests.push({ url, options });
      if (url.endsWith(`/rooms/skillswap-${sessionId.replace(/-/g, '')}`)) {
        return createResponse(404, { error: 'not found' });
      }
      if (url.endsWith('/rooms')) {
        const body = JSON.parse(options.body);
        assert.equal(body.privacy, 'private');
        assert.equal(body.properties.max_participants, 2);
        return createResponse(200, {
          privacy: 'private',
          url: `https://skill-swap99.daily.co/skillswap-${sessionId.replace(/-/g, '')}`,
        });
      }
      assert.ok(url.endsWith('/meeting-tokens'));
      const body = JSON.parse(options.body);
      assert.equal(body.properties.room_name, `skillswap-${sessionId.replace(/-/g, '')}`);
      assert.equal(body.properties.user_id, hostId);
      assert.equal(body.properties.user_name, 'Host User');
      assert.ok(body.properties.exp > Math.floor(Date.now() / 1000));
      assert.ok(body.properties.exp <= Math.floor(Date.now() / 1000) + 15 * 60);
      return createResponse(200, { token: 'short-lived-token' });
    },
    env: { DAILY_API_KEY: 'test-daily-key', DAILY_DOMAIN: 'skill-swap99.daily.co' },
  });

  const result = await invoke(handler);

  assert.equal(result.status, 200);
  assert.equal(result.body.token, 'short-lived-token');
  assert.equal(result.body.url, `https://skill-swap99.daily.co/skillswap-${sessionId.replace(/-/g, '')}`);
  assert.equal(dailyRequests.length, 3);
});
