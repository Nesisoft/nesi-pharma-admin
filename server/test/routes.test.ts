// The licence routes through the real Express app (wiring, roles, rate
// limits), against the in-memory Prisma stand-in. Import order matters: the fake first.
import { db } from './helpers/fakePrisma';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import app from '../src/app';
import { generateAccessToken } from '../src/utils/jwt';
import { generateLicenseKey } from '../src/utils/licenseKey';
import { daysFromNow, daysLeft, licenceRow, seedLicence, seedPlan } from './helpers/http';

let server: Server;
let base = '';

before(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.close();
});

beforeEach(() => {
  db.reset();
  seedPlan('GOLD_TIER');
});

function tokenFor(role: 'SUPER_ADMIN' | 'ADMIN' | 'SUPPORT') {
  const user = db.insert('adminUser', {
    email: `${role.toLowerCase()}@example.com`,
    password: 'x',
    firstName: role,
    lastName: 'User',
    role,
  });
  return generateAccessToken({ userId: user.id, email: user.email, role, tokenVersion: 0 });
}

async function post(path: string, body: unknown, token?: string) {
  const response = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

test('the readiness address answers for the database, the health address only for the server', async () => {
  const ask = async (path: string) => (await fetch(`${base}${path}`)).status;
  assert.equal(await ask('/api/health/ready'), 200);
  db.answers = false;
  assert.equal(await ask('/api/health/ready'), 503);
  assert.equal(await ask('/api/health'), 200);
});

test('renew is wired and for admins only (support staff can only look)', async () => {
  const licence = seedLicence({ status: 'ACTIVE', activatedAt: daysFromNow(-300), expiresAt: daysFromNow(65) });

  const bySupport = await post(`/api/licenses/${licence.id}/renew`, { extendDays: 365 }, tokenFor('SUPPORT'));
  assert.equal(bySupport.status, 403);
  assert.equal(daysLeft(licenceRow(licence.id).expiresAt), 65);

  const byAdmin = await post(`/api/licenses/${licence.id}/renew`, { extendDays: 365 }, tokenFor('ADMIN'));
  assert.equal(byAdmin.status, 200);
  assert.equal(daysLeft(licenceRow(licence.id).expiresAt), 430);
});

test('suspend, lift suspension and PC deactivation are wired for admins', async () => {
  const licence = seedLicence({ status: 'ACTIVE', activatedAt: daysFromNow(-1), expiresAt: daysFromNow(364) });
  const activation = db.insert('licenseActivation', { licenseId: licence.id, deviceId: 'pc-1' });
  const token = tokenFor('ADMIN');

  assert.equal((await post(`/api/licenses/${licence.id}/suspend`, {}, token)).status, 200);
  assert.equal((await post(`/api/licenses/${licence.id}/unsuspend`, {}, token)).status, 200);
  const freed = await post(`/api/licenses/${licence.id}/activations/${activation.id}/deactivate`, {}, token);
  assert.equal(freed.status, 200);
  assert.equal(freed.body.data.currentActivations, 0);
});

test('feature categories: anyone signed in reads them, only super admins change them', async () => {
  const read = await fetch(`${base}/api/feature-categories`, { headers: { Authorization: `Bearer ${tokenFor('SUPPORT')}` } });
  assert.equal(read.status, 200);
  assert.ok(((await read.json()).data as { key: string }[]).some((category) => category.key === 'system'));

  const byAdmin = await post('/api/feature-categories', { key: 'tools', name: 'Tools' }, tokenFor('ADMIN'));
  assert.equal(byAdmin.status, 403);
  const bySuperAdmin = await post('/api/feature-categories', { key: 'tools', name: 'Tools' }, tokenFor('SUPER_ADMIN'));
  assert.equal(bySuperAdmin.status, 201);
  assert.equal(bySuperAdmin.body.data.key, 'tools');
});

test('plans change only through their own page: there is no action that puts typed-in ones back', async () => {
  const basic = db.insert('licenseTierConfig', { code: 'BASIC', name: 'Basic', price: 0, maxUsers: 1, maxProducts: 50 });
  const answer = await post('/api/tier-configs/reset', {}, tokenFor('SUPER_ADMIN'));
  assert.equal(answer.status, 404);
  assert.equal(db.table('licenseTierConfig').find((tier) => tier.id === basic.id)!.maxProducts, 50);
  assert.deepEqual(db.table('licenseTierConfig').map((tier) => tier.code).sort(), ['BASIC', 'GOLD_TIER']);
});

test('a body that is compressed or not JSON is refused as the request\'s fault, and never logged', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const send = async (body: string | Buffer, headers: Record<string, string> = {}) => {
    const response = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body,
    });
    return { status: response.status, body: await response.json() };
  };
  const compressed = await send(gzipSync(JSON.stringify({ email: 'a@example.com', password: 'x' })), { 'Content-Encoding': 'gzip' });
  assert.equal(compressed.status, 415);
  assert.equal(compressed.body.success, false);
  assert.equal((await send('{"password":"secret"')).status, 400);
  assert.equal(log.mock.callCount(), 0);
});

test('a public refusal carries its code through the app', async () => {
  const answer = await post('/api/public/license/verify', { licenseKey: generateLicenseKey('STANDARD'), deviceId: 'c4e7ba' });
  assert.equal(answer.status, 404);
  assert.deepEqual(answer.body, { success: false, error: 'License key not found', code: 'LICENSE_NOT_FOUND' });
});

// Last: it uses up this address's public quota for the minute
test('the public rate limit answers 429 with code RATE_LIMITED and the same text', async () => {
  let last = { status: 0, body: {} as Record<string, unknown> };
  for (let i = 0; i < 31; i++) {
    last = await post('/api/public/license/verify', { licenseKey: '' });
  }
  assert.equal(last.status, 429);
  assert.deepEqual(last.body, {
    success: false,
    error: 'Too many verification requests, please try again later.',
    code: 'RATE_LIMITED',
  });
});
