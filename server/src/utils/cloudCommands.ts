/**
 * Commands to the cloud server (roadmap section 8 in ../nesi-pharma, phase 5
 * step 2; owner's decisions 2026-12-10). This SERVER calls the cloud's
 * /api/v1/admin routes; a browser never does, so the key never leaves it.
 *
 * Settings (both optional; without them the Cloud pages say no cloud is set
 * up):
 * - CLOUD_URL: the cloud's address, an origin only (https://cloud.example.com;
 *   http only for localhost).
 * - CLOUD_COMMAND_KEY: this server's own Ed25519 private key for commands
 *   (never the licence key; made by `npm run cloud:keygen`), PEM, as it is or
 *   on one line with \n. The cloud trusts its public key
 *   (ADMIN_COMMAND_PUBLIC_KEYS there).
 *
 * Each command carries X-Admin-Command: "v1.<payload>.<signature>", payload
 * base64url JSON { typ: 'cloud_command', kid, method, path, body, at, nonce,
 * admin: { id, email } } (path with its query, body the SHA-256 hex of the
 * bytes sent), signature Ed25519 over "v1.<payload>", base64url. The cloud
 * refuses one signed more than 5 minutes from its own time, or sent twice
 * (nesi-pharma backend/src/services/adminCommands.js checks it: keep the two
 * in step).
 */
import { createHash, createPrivateKey, createPublicKey, KeyObject, randomBytes, sign } from 'crypto';
import { keyId } from './licenceToken';

export const COMMAND_HEADER = 'X-Admin-Command';
export const CLOUD_TIMEOUT_MS = 20_000;

export interface CloudLink {
  url: string;
  privateKey: KeyObject;
  kid: string;
}

export interface CommandAdmin {
  id: string;
  email?: string | null;
}

/** A command the cloud refused or didn't answer: status and code for this server's own answer */
export class CloudError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

let loaded: { from: string; link: CloudLink | null } | null = null;

/**
 * The cloud's address and this server's command key, or null while either
 * setting is missing. Throws when they are set but can't be used, so the
 * server doesn't start with a link that can never work.
 */
export function cloudLink(env: NodeJS.ProcessEnv = process.env): CloudLink | null {
  const rawUrl = (env.CLOUD_URL || '').trim();
  const rawKey = (env.CLOUD_COMMAND_KEY || '').trim();
  const from = `${rawUrl}\u0000${rawKey}`;
  if (loaded && loaded.from === from) return loaded.link;
  let link: CloudLink | null = null;
  if (rawUrl && rawKey) {
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      throw new Error('CLOUD_URL is not an address');
    }
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) throw new Error('CLOUD_URL must start with https://');
    if (url.pathname !== '/' || url.search || url.hash) throw new Error('CLOUD_URL is the cloud\'s address only, without a path');
    const pem = rawKey.includes('\\n') ? rawKey.replace(/\\n/g, '\n') : rawKey;
    const privateKey = createPrivateKey(pem);
    if (privateKey.asymmetricKeyType !== 'ed25519') throw new Error('CLOUD_COMMAND_KEY must be an Ed25519 private key');
    link = { url: url.origin, privateKey, kid: keyId(createPublicKey(privateKey)) };
  }
  loaded = { from, link };
  return link;
}

export const bodyHash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

/** The X-Admin-Command header for one request */
export function signCommand(
  link: CloudLink,
  { method, path, body, admin, at = new Date(), nonce = randomBytes(18).toString('base64url') }: {
    method: string;
    path: string;
    body: Buffer;
    admin: CommandAdmin;
    at?: Date;
    nonce?: string;
  }
): string {
  const claims = {
    typ: 'cloud_command',
    kid: link.kid,
    method,
    path,
    body: bodyHash(body),
    at: at.toISOString(),
    nonce,
    admin: { id: admin.id, email: admin.email || null },
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = sign(null, Buffer.from(`v1.${payload}`), link.privateKey).toString('base64url');
  return `v1.${payload}.${signature}`;
}

const NOT_SET_UP = 'No cloud is set up: this server needs CLOUD_URL and CLOUD_COMMAND_KEY.';

/**
 * Send one command and give back the cloud's data. Throws CloudError: 503
 * CLOUD_NOT_SET_UP, 502 CLOUD_UNREACHABLE (no answer, or not the cloud's),
 * 502 CLOUD_REFUSED (the cloud didn't take the command: its key, clock or
 * settings), or the cloud's own refusal (400, 404, 409, 410, 413) as it is.
 */
export async function cloudCommand<T = any>( // eslint-disable-line @typescript-eslint/no-explicit-any -- each command's answer has its own shape
  method: 'GET' | 'POST',
  apiPath: string,
  { admin, body, query, link = cloudLink() }: { admin: CommandAdmin; body?: unknown; query?: Record<string, string | null | undefined>; link?: CloudLink | null }
): Promise<T> {
  if (!link) throw new CloudError(503, 'CLOUD_NOT_SET_UP', NOT_SET_UP);
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(query || {})) if (value) search.set(name, value);
  const queryText = search.toString();
  const path = `/api/v1/admin${apiPath}${queryText ? `?${queryText}` : ''}`;
  const bytes = body === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body));
  const headers: Record<string, string> = { [COMMAND_HEADER]: signCommand(link, { method, path, body: bytes, admin }) };
  if (bytes.length) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`${link.url}${path}`, {
      method,
      headers,
      body: bytes.length ? bytes : undefined,
      signal: AbortSignal.timeout(CLOUD_TIMEOUT_MS),
      redirect: 'error',
    });
  } catch (error) {
    const why = (error as Error).name === 'TimeoutError' ? 'it took too long' : (error as Error).message;
    throw new CloudError(502, 'CLOUD_UNREACHABLE', `The cloud didn't answer (${why}).`);
  }
  let answer: { success?: boolean; data?: T; error?: { code?: string; message?: string } };
  try {
    answer = (await response.json()) as typeof answer;
  } catch {
    throw new CloudError(502, 'CLOUD_UNREACHABLE', `The cloud's address answered, but not as the cloud does (status ${response.status}).`);
  }
  if (response.ok && answer?.success) return answer.data as T;
  const code = answer?.error?.code || 'CLOUD_ERROR';
  const message = answer?.error?.message || `The cloud answered ${response.status}.`;
  // Its refusals of this server (a 401 here would sign the admin out)
  if (response.status === 401 || response.status === 403 || response.status === 503) {
    throw new CloudError(502, 'CLOUD_REFUSED', `The cloud refused the command (${code}): ${message}`);
  }
  if (response.status >= 500) throw new CloudError(502, code, `The cloud failed (${code}): ${message}`);
  throw new CloudError(response.status, code, message);
}
