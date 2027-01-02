import db from './db-client.js';
import { assertSameOrigin, fail, method, route, text } from '../server/helpers.js';

const BUCKET = 'learning-materials';
const SIGNED_URL_TTL_SECONDS = 600; // 10 minutes
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function sanitizeDownloadFilename(name, fallback = 'learning-material') {
  const cleaned = text(name, 160).replace(/[^\w.\- ]+/g, '_').trim();
  return cleaned || fallback;
}

export function createLearningResourcesHandler({ database = db } = {}) {
  return route(async (req, res) => {
    assertSameOrigin(req);

    if (req.method !== 'POST') {
      return method();
    }

    // 1. Verify authenticated user via Supabase Auth JWT.
    const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) {
      fail(401, 'Sign in to access learning materials.');
    }

    const { data: userData, error: authError } = await database.auth.getUser(token);
    const user = userData?.user;
    if (authError || !user?.id) {
      fail(401, 'Your session has expired. Please sign in again.');
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const resourceId = text(body.resourceId, 80);
    const exchangeId = text(body.exchangeId, 80);
    const download = body.download === true;

    if (!UUID_PATTERN.test(resourceId)) {
      fail(400, 'Invalid resource identifier.');
    }
    if (exchangeId && !UUID_PATTERN.test(exchangeId)) {
      fail(400, 'Invalid exchange identifier.');
    }

    // 2. Fetch the resource and verify it exists and belongs to the requested learning room.
    const { data: resource, error: resourceError } = await database
      .from('learning_resources')
      .select('id, exchange_id, uploader_id, title, file_path, file_type, file_size, original_filename')
      .eq('id', resourceId)
      .maybeSingle();

    if (resourceError) {
      console.error('learning-resources lookup failed:', resourceError.message);
      fail(500, 'Could not verify learning material.');
    }
    if (!resource) {
      fail(404, 'Learning material not found.');
    }

    if (exchangeId && resource.exchange_id !== exchangeId) {
      fail(403, 'This resource does not belong to the requested learning room.');
    }

    // Ensure the storage path itself is scoped to the exact exchange ID.
    if (!resource.file_path || resource.file_path.split('/')[0] !== resource.exchange_id) {
      fail(403, 'This resource path is invalid for this learning room.');
    }

    // 3. Verify the exchange is accepted and active.
    const { data: exchange, error: exchangeError } = await database
      .from('exchange_requests')
      .select('id, sender_id, receiver_id, status')
      .eq('id', resource.exchange_id)
      .maybeSingle();

    if (exchangeError) {
      console.error('exchange lookup failed:', exchangeError.message);
      fail(500, 'Could not verify exchange authorization.');
    }
    if (!exchange) {
      fail(404, 'The associated skill exchange was not found.');
    }
    if (exchange.status !== 'accepted') {
      fail(403, 'Learning materials are only available for accepted exchanges.');
    }

    // 4. Verify the authenticated user belongs to that exchange.
    if (exchange.sender_id !== user.id && exchange.receiver_id !== user.id) {
      fail(403, 'You do not have permission to access this learning room.');
    }

    // 5. Generate a short-lived temporary signed URL from the private bucket.
    const downloadName = sanitizeDownloadFilename(resource.original_filename || resource.title);
    const { data: signedData, error: signError } = await database.storage
      .from(BUCKET)
      .createSignedUrl(
        resource.file_path,
        SIGNED_URL_TTL_SECONDS,
        download ? { download: downloadName } : undefined
      );

    if (signError || !signedData?.signedUrl) {
      console.error('signed url generation failed:', signError?.message);
      fail(502, 'Could not open this private file. Verify the file exists in Supabase Storage.');
    }

    return res.status(200).json({
      signedUrl: signedData.signedUrl,
      expiresIn: SIGNED_URL_TTL_SECONDS,
      expiresAt: new Date(Date.now() + SIGNED_URL_TTL_SECONDS * 1000).toISOString(),
      fileType: resource.file_type,
      fileName: downloadName,
    });
  });
}

export default createLearningResourcesHandler();
