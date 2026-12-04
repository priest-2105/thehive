import { createHmac, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  BlobAccessError, BlobError, BlobNotFoundError, BlobPreconditionFailedError, BlobServiceNotAvailable,
  BlobServiceRateLimited, BlobStoreNotFoundError, BlobStoreSuspendedError, get, head, put
} from '@vercel/blob';
import { competitionId, deriveTournament } from './tournament.js';

const path = `${competitionId}/results.json`;
const cookieName = 'hive_session';
const sessionMs = 12 * 60 * 60 * 1000;

export function reply(res, status, data) { res.status(status).json(data); }
export function method(req, res, allowed) {
  if (allowed.includes(req.method)) return true;
  res.setHeader('Allow', allowed.join(', '));
  reply(res, 405, { error: 'Method not allowed.' });
  return false;
}
function blobToken() {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) throw new Error('Connect a private Vercel Blob store to this project.');
  return token;
}
export function passwordConfigured() {
  if (!process.env.ADMIN_PASSWORD) throw new Error('Set ADMIN_PASSWORD in Vercel Environment Variables.');
}
function signature(value) { return createHmac('sha256', process.env.ADMIN_PASSWORD).update(value).digest('hex'); }
function equal(a, b) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function verifyPassword(value) {
  passwordConfigured();
  if (typeof value !== 'string') return false;
  return equal(createHash('sha256').update(value).digest('hex'), createHash('sha256').update(process.env.ADMIN_PASSWORD).digest('hex'));
}
export function sessionCookie(req) {
  const value = `${Date.now()}.${randomBytes(12).toString('hex')}`;
  return `${cookieName}=${value}.${signature(value)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${sessionMs / 1000}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`;
}
export function clearCookie() { return `${cookieName}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`; }
export function authorized(req) {
  if (!process.env.ADMIN_PASSWORD) return false;
  const cookie = (req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith(`${cookieName}=`));
  const parts = cookie?.slice(cookieName.length + 1).split('.');
  if (!parts || parts.length !== 3) return false;
  const [time, nonce, mac] = parts;
  const age = Date.now() - Number(time);
  return Number.isFinite(age) && age >= 0 && age < sessionMs && /^[a-f0-9]{24}$/.test(nonce) && equal(mac, signature(`${time}.${nonce}`));
}
export function requireAdmin(req, res) {
  if (!process.env.ADMIN_PASSWORD) {
    reply(res, 503, { error: 'Set ADMIN_PASSWORD in Vercel Environment Variables.' });
    return false;
  }
  if (authorized(req)) return true;
  reply(res, 401, { error: 'Sign in to manage results.' });
  return false;
}
export function currentCompetition(req, res) {
  if (req.body?.competitionId === competitionId) return true;
  reply(res, 409, { error: 'Reload the app to manage the current competition.' });
  return false;
}
export async function readResults({ forUpdate = false } = {}) {
  const token = blobToken();
  let metadata;
  if (forUpdate) {
    // Capture the storage version before reading the body. Concurrent changes will reject the write.
    try { metadata = await head(path, { token }); }
    catch (error) {
      if (error instanceof BlobNotFoundError) return { results: {}, etag: null };
      throw error;
    }
    if (!metadata.etag) throw new Error('Missing results version');
  }
  const file = await get(metadata?.url ?? path, { access: 'private', useCache: false, token });
  if (!file) {
    if (metadata) throw new BlobPreconditionFailedError();
    return { results: {}, etag: null };
  }
  const stored = await new Response(file.stream).json();
  if (!stored?.results || typeof stored.results !== 'object' || Array.isArray(stored.results)) throw new Error('Invalid results document');
  return { results: deriveTournament(stored.results).results, etag: metadata?.etag ?? null };
}
export async function writeResults(results, etag) {
  await put(path, JSON.stringify({ results, updatedAt: new Date().toISOString() }), {
    access: 'private', token: blobToken(), addRandomSuffix: false, allowOverwrite: Boolean(etag),
    ...(etag ? { ifMatch: etag } : {}), contentType: 'application/json', cacheControlMaxAge: 60
  });
}
function isWriteConflict(error) {
  return error instanceof BlobPreconditionFailedError || (error instanceof BlobError && /already exists/i.test(error.message));
}

function failureResponse(error) {
  if (isWriteConflict(error)) return [409, 'score_conflict', 'Results changed during the save. Reopen this match to see the latest score.'];
  if (error instanceof BlobServiceRateLimited || /Failed to fetch blob: 429\b/.test(error.message)) return [429, 'storage_rate_limit', 'Tournament storage is busy. Wait a moment before saving again.'];
  if (error instanceof BlobAccessError || /Failed to fetch blob: 40[13]\b/.test(error.message)) return [503, 'storage_access', 'Tournament storage denied access. Check the production Blob connection and its read-write token.'];
  if (error instanceof BlobStoreSuspendedError) return [503, 'store_suspended', 'Vercel has suspended the tournament store. Check its status and usage in the Vercel dashboard.'];
  if (error instanceof BlobStoreNotFoundError) return [503, 'store_missing', 'The connected tournament store could not be found. Check the production Blob connection.'];
  if (error instanceof BlobServiceNotAvailable || error.message === 'fetch failed') return [503, 'storage_unavailable', 'Tournament storage is temporarily unavailable. Try again shortly.'];
  if (error instanceof SyntaxError || error.message === 'Invalid results document') return [500, 'results_format', 'The saved tournament file could not be read. Check the stored JSON before editing scores.'];
  if (error.message === 'Missing results version') return [503, 'storage_version', 'Storage did not return a version for the results file. Try the save again.'];
  if (/^(Connect a private|Set ADMIN_PASSWORD)/.test(error.message)) return [503, 'configuration', error.message];
  return [500, 'tournament_error', 'The tournament request failed. Check the Vercel function log for this request.'];
}

export async function handle(res, task, { retryScoreConflict = false } = {}) {
  try {
    await task();
  } catch (error) {
    // The score handler rereads the file and rechecks the match and its previous score on every attempt.
    if (retryScoreConflict && isWriteConflict(error)) return handle(res, task);
    const [status, code, message] = failureResponse(error);
    if (error instanceof BlobServiceRateLimited && error.retryAfter > 0) res.setHeader('Retry-After', String(error.retryAfter));
    if (status !== 409) console.error('Tournament request failed', { code, type: error.constructor.name, cause: error.cause?.code });
    reply(res, status, { error: message, code });
  }
}
