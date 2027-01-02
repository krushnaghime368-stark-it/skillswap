import db from './db-client.js';
import { assertSameOrigin, fail, method, route, rows, text } from '../server/helpers.js';

const DAILY_API_URL = 'https://api.daily.co/v1';
const TOKEN_TTL_SECONDS = 15 * 60;
const SESSION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getDailyDomain(value) {
  const domain = text(value, 253).toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.daily\.co$/.test(domain)) {
    fail(503, 'DAILY_DOMAIN must be a Daily.co domain hostname.');
  }
  return domain;
}

async function dailyRequest(path, apiKey, fetchImpl, options = {}) {
  try {
    return await fetchImpl(`${DAILY_API_URL}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });
  } catch {
    console.error(`Daily API request failed: ${options.method || 'GET'} ${path}`);
    fail(502, 'Daily could not prepare this meeting. Please try again.');
  }
}

async function dailyJson(response, operation) {
  const raw = await response.text();
  let parsed = {};
  if (raw) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      fail(502, 'Daily returned an invalid response. Please try again.');
    }
  }
  if (!response.ok) {
    console.error(`Daily API ${operation} failed with status ${response.status}.`);
    fail(502, 'Daily could not prepare this meeting. Please try again.');
  }
  if (!isRecord(parsed)) fail(502, 'Daily returned an invalid response. Please try again.');
  return parsed;
}

async function ensurePrivateRoom(roomName, domain, apiKey, fetchImpl) {
  const roomPath = `/rooms/${encodeURIComponent(roomName)}`;
  let response = await dailyRequest(roomPath, apiKey, fetchImpl);

  if (response.status === 404) {
    response = await dailyRequest('/rooms', apiKey, fetchImpl, {
      method: 'POST',
      body: JSON.stringify({
        name: roomName,
        privacy: 'private',
        properties: {
          enable_prejoin_ui: false,
          enable_screenshare: true,
          max_participants: 2,
        },
      }),
    });

    if (!response.ok && [400, 409].includes(response.status)) {
      response = await dailyRequest(roomPath, apiKey, fetchImpl);
    }
  }

  const room = await dailyJson(response, 'room lookup or creation');
  if (room.privacy !== 'private') {
    fail(502, 'The Daily meeting room is not private. Please contact support.');
  }
  if (typeof room.url !== 'string') fail(502, 'Daily returned an invalid room URL.');

  let roomUrl;
  try {
    roomUrl = new URL(room.url);
  } catch {
    fail(502, 'Daily returned an invalid room URL.');
  }
  if (
    roomUrl.protocol !== 'https:'
    || roomUrl.hostname.toLowerCase() !== domain
    || roomUrl.pathname !== `/${roomName}`
  ) {
    fail(502, 'Daily returned a room outside the configured domain.');
  }
  return roomUrl.toString();
}

export function createDailyMeetingTokenHandler({
  database = db,
  fetchImpl = fetch,
  env = process.env,
} = {}) {
  return route(async (req, res) => {
    if (req.method !== 'POST') return method();
    assertSameOrigin(req);

    const bearer = typeof req.headers.authorization === 'string'
      ? req.headers.authorization.match(/^Bearer (.+)$/i)?.[1]
      : undefined;
    if (!bearer) fail(401, 'Sign in to join this meeting.');

    const sessionId = text(req.body?.sessionId, 36);
    if (!SESSION_ID_PATTERN.test(sessionId)) fail(400, 'A valid session ID is required.');

    const apiKey = env.DAILY_API_KEY;
    const domain = getDailyDomain(env.DAILY_DOMAIN);
    if (!apiKey) fail(503, 'Daily meeting access is not configured on the backend.');

    const { data: authData, error: authError } = await database.auth.getUser(bearer);
    const user = authData?.user;
    if (authError || !user) fail(401, 'Your session expired. Please sign in again.');

    const session = await rows(
      database.from('sessions')
        .select('id,host_id,partner_id,exchange_request_id,status,starts_at')
        .eq('id', sessionId)
        .maybeSingle()
    );
    if (!session) fail(404, 'This session was not found.');
    if (user.id !== session.host_id && user.id !== session.partner_id) {
      fail(403, 'Only this session’s participants can join.');
    }
    if (!['scheduled', 'host_completed', 'partner_completed'].includes(session.status)) {
      fail(403, 'This session is no longer available.');
    }
    const startsAt = new Date(session.starts_at).getTime();
    if (!Number.isFinite(startsAt) || Date.now() < startsAt - 10 * 60_000) {
      fail(403, 'Meeting access opens 10 minutes before the scheduled start.');
    }
    if (!session.exchange_request_id) fail(403, 'This meeting is not linked to an accepted exchange.');

    const exchange = await rows(
      database.from('exchange_requests')
        .select('id,sender_id,receiver_id,status')
        .eq('id', session.exchange_request_id)
        .maybeSingle()
    );
    const isAcceptedPair = exchange?.status === 'accepted' && (
      (exchange.sender_id === session.host_id && exchange.receiver_id === session.partner_id)
      || (exchange.sender_id === session.partner_id && exchange.receiver_id === session.host_id)
    );
    if (!isAcceptedPair) fail(403, 'This meeting requires an accepted exchange between its participants.');

    const roomName = `skillswap-${session.id.replace(/-/g, '')}`;
    const roomUrl = await ensurePrivateRoom(roomName, domain, apiKey, fetchImpl);
    const expiresAt = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
    const metadataName = user.user_metadata?.full_name || user.user_metadata?.name;
    const userName = text(metadataName || user.email?.split('@')[0], 80) || 'SkillSwap participant';
    const tokenResponse = await dailyRequest('/meeting-tokens', apiKey, fetchImpl, {
      method: 'POST',
      body: JSON.stringify({
        properties: {
          room_name: roomName,
          user_id: user.id,
          user_name: userName,
          exp: expiresAt,
        },
      }),
    });
    const tokenData = await dailyJson(tokenResponse, 'meeting-token creation');
    if (typeof tokenData.token !== 'string' || !tokenData.token) {
      fail(502, 'Daily did not return a meeting token.');
    }

    return res.json({ url: roomUrl, token: tokenData.token, expiresAt });
  });
}

export default createDailyMeetingTokenHandler();
