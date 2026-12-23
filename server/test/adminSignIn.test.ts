/* eslint-disable @typescript-eslint/no-explicit-any -- answers and stand-ins of any shape */
// Admin sign-in: the lockout, and ending sign-ins (sign-out, password changes),
// through the real Express app. Import order matters: the fake first.
import { db } from './helpers/fakePrisma';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import bcrypt from 'bcryptjs';
import config from '../src/config';

// Every test signs in from this PC: the lock per account is what is tested here, and the
// limit per address has a server of its own below
config.rateLimit.maxFailedSignIns = 10_000;

const PASSWORD = 'Right-Password-1';
const NEW_PASSWORD = 'Another-Password-2';
const MINUTE = 60_000;
// Cheap hash: the cost doesn't matter to what is tested
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

let server: Server;
let base = '';
let user: Record<string, any>;

before(async () => {
  const { default: app } = await import('../src/app');
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.close();
});

const addAdmin = (fields: Record<string, unknown> = {}) =>
  db.insert('adminUser', {
    email: 'ama@example.com', password: passwordHash, firstName: 'Ama', lastName: 'Owusu', role: 'SUPER_ADMIN', ...fields,
  });

beforeEach(() => {
  db.reset();
  user = addAdmin();
});

async function send(method: string, path: string, body?: unknown, token?: string) {
  const response = await fetch(`${base}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: (await response.json()) as any };
}
const signIn = (password = PASSWORD, email = 'ama@example.com') => send('POST', '/auth/login', { email, password });
const profile = (token: string) => send('GET', '/auth/profile', undefined, token);
const refresh = (refreshToken: string) => send('POST', '/auth/refresh-token', { refreshToken });
const audit = () => db.table('auditLog').map((entry) => entry.description);
const minutesLeft = () => Math.round((user.lockedUntil.getTime() - Date.now()) / MINUTE);

async function tokens(password = PASSWORD) {
  const answer = await signIn(password);
  assert.equal(answer.status, 200, JSON.stringify(answer.body));
  return answer.body.data as { accessToken: string; refreshToken: string };
}

test('5 wrong passwords in a row lock the account, and then the right one is refused too', async () => {
  for (let i = 0; i < 5; i++) {
    const wrong = await signIn('wrong');
    assert.equal(wrong.status, 401);
    assert.equal(wrong.body.error, 'Invalid email or password');
  }
  assert.equal(minutesLeft(), 5);

  const right = await signIn();
  assert.equal(right.status, 429);
  assert.equal(right.body.error, 'Too many wrong passwords. Try again in 5 minutes.');
  assert.equal(user.failedSignIns, 5, 'a try during the lock is not counted');

  assert.equal(audit().length, 5, 'and not recorded');
  assert.equal(audit()[4], 'Failed sign-in for ama@example.com (5 in a row; locked for 5 minutes)');
  assert.ok(db.table('auditLog').every((entry) => entry.adminUserId === null && entry.entityId === user.id));
});

test('each further 5 locks for longer, up to an hour', async () => {
  const locks: number[] = [];
  for (let round = 0; round < 6; round++) {
    for (let i = 0; i < 5; i++) await signIn('wrong');
    locks.push(minutesLeft());
    user.lockedUntil = new Date(Date.now() - 1000);
  }
  assert.deepEqual(locks, [5, 10, 20, 40, 60, 60]);
});

test('a good sign-in after the lock ends starts the count again', async () => {
  user.failedSignIns = 5;
  user.lockedUntil = new Date(Date.now() - 1000);
  await tokens();
  assert.equal(user.failedSignIns, 0);
  assert.equal(user.lockedUntil, null);
  assert.ok(user.lastLogin);
});

test('30 tries sent at the same moment: only 5 passwords are checked', async () => {
  const answers = await Promise.all(Array.from({ length: 30 }, () => signIn('wrong')));
  assert.equal(answers.filter((a) => a.status === 401).length, 5);
  assert.equal(answers.filter((a) => a.status === 429).length, 25);
  assert.equal(user.failedSignIns, 5);
});

test('an unknown email, a wrong password and a switched-off account get the same answer', async () => {
  addAdmin({ email: 'off@example.com', isActive: false });
  const answers = [
    await signIn('wrong', 'nobody@example.com'),
    await signIn('wrong'),
    await signIn('wrong', 'off@example.com'),
  ];
  for (const answer of answers) {
    assert.deepEqual(answer, { status: 401, body: { success: false, error: 'Invalid email or password' } });
  }

  // Only whoever knows the password is told
  const known = await signIn(PASSWORD, 'off@example.com');
  assert.equal(known.status, 401);
  assert.equal(known.body.error, 'Account is disabled');
});

test('a sign-in with something other than text is a 400', async () => {
  for (const body of [{ email: { contains: '@' }, password: PASSWORD }, { email: 'ama@example.com', password: 12345678 }, {}]) {
    assert.equal((await send('POST', '/auth/login', body)).status, 400);
  }
  assert.equal(user.failedSignIns, 0);
});

test('signing out ends the sign-in on the server, once', async () => {
  const old = await tokens();
  assert.equal((await profile(old.accessToken)).status, 200);

  assert.equal((await send('POST', '/auth/logout', { refreshToken: old.refreshToken })).status, 200);
  assert.equal((await profile(old.accessToken)).status, 401);
  assert.equal((await refresh(old.refreshToken)).status, 401);
  assert.equal(audit().at(-1), 'Admin user logged out');

  // The old token can't sign the admin out of the next sign-in
  const next = await tokens();
  const entries = audit().length;
  assert.equal((await send('POST', '/auth/logout', { refreshToken: old.refreshToken })).status, 200);
  assert.equal((await profile(next.accessToken)).status, 200);
  assert.equal(audit().length, entries);
});

test('signing out without a good token changes nothing', async () => {
  const mine = await tokens();
  for (const body of [{}, { refreshToken: 'made up' }, { refreshToken: mine.accessToken }]) {
    assert.equal((await send('POST', '/auth/logout', body)).status, 200);
  }
  assert.equal((await profile(mine.accessToken)).status, 200);
});

test('a token from before this change is refused', async () => {
  const { default: jwt } = await import('jsonwebtoken');
  const payload = { userId: user.id, email: user.email, role: user.role };
  assert.equal((await profile(jwt.sign(payload, config.jwt.secret))).status, 401);
  const oldRefresh = jwt.sign(payload, config.jwt.refreshSecret);
  assert.equal((await refresh(oldRefresh)).status, 401);
  await send('POST', '/auth/logout', { refreshToken: oldRefresh });
  assert.equal(user.tokenVersion, 0);
});

test('changing the password ends the other sign-ins and answers new tokens for this one', async () => {
  const here = await tokens();
  const elsewhere = await tokens();

  const changed = await send(
    'POST', '/auth/change-password', { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }, here.accessToken
  );
  assert.equal(changed.status, 200);
  for (const old of [here, elsewhere]) {
    assert.equal((await profile(old.accessToken)).status, 401);
    assert.equal((await refresh(old.refreshToken)).status, 401);
  }
  assert.equal((await profile(changed.body.data.accessToken)).status, 200);
  assert.equal((await refresh(changed.body.data.refreshToken)).status, 200);

  assert.equal((await signIn()).status, 401);
  assert.equal((await signIn(NEW_PASSWORD)).status, 200);
});

test('wrong current passwords count towards the lock', async () => {
  const { accessToken } = await tokens();
  const change = (currentPassword: string) =>
    send('POST', '/auth/change-password', { currentPassword, newPassword: NEW_PASSWORD }, accessToken);

  for (let i = 0; i < 5; i++) assert.equal((await change('wrong')).status, 400);
  const locked = await change(PASSWORD);
  assert.equal(locked.status, 429);
  assert.equal(user.password, passwordHash);
  assert.equal(audit().at(-1), 'Wrong current password for ama@example.com (5 in a row; locked for 5 minutes)');
});

test("a super admin's reset ends the admin's sign-ins and lifts a lock", async () => {
  const { accessToken } = await tokens();
  const kofi = addAdmin({ email: 'kofi@example.com', role: 'ADMIN' });
  const kofis = (await signIn(PASSWORD, 'kofi@example.com')).body.data;
  for (let i = 0; i < 5; i++) await signIn('wrong', 'kofi@example.com');

  const reset = await send('POST', `/admin-users/${kofi.id}/reset-password`, { newPassword: NEW_PASSWORD }, accessToken);
  assert.equal(reset.status, 200);
  assert.equal((await profile(kofis.accessToken)).status, 401);
  assert.equal((await signIn(NEW_PASSWORD, 'kofi@example.com')).status, 200);
});

test('an account switched off and on again needs a new sign-in', async () => {
  const { accessToken } = await tokens();
  const kofi = addAdmin({ email: 'kofi@example.com', role: 'ADMIN' });
  const kofis = (await signIn(PASSWORD, 'kofi@example.com')).body.data;

  for (const isActive of [false, true]) {
    const answer = await send('PUT', `/admin-users/${kofi.id}`, { isActive }, accessToken);
    assert.equal(answer.status, 200);
    assert.equal(answer.body.data.tokenVersion, undefined);
    assert.equal((await profile(kofis.accessToken)).status, 401);
  }
  assert.equal(kofi.tokenVersion, 1);
  assert.deepEqual(db.table('auditLog').at(-1)!.newValue, { isActive: true });
});

test('an admin with a history can not be deleted, only switched off', async () => {
  const { accessToken } = await tokens();
  const kofi = addAdmin({ email: 'kofi@example.com', firstName: 'Kofi', lastName: 'Asante', role: 'ADMIN' });
  const maker = addAdmin({ email: 'esi@example.com', firstName: 'Esi', lastName: 'Badu', role: 'ADMIN' });
  const fresh = addAdmin({ email: 'new@example.com', firstName: 'New', lastName: 'Admin', role: 'VIEWER' });
  assert.equal((await signIn(PASSWORD, 'kofi@example.com')).status, 200);
  db.insert('license', { licenseKey: 'TEST-0000', generatedById: maker.id });

  for (const person of [kofi, maker]) {
    const refused = await send('DELETE', `/admin-users/${person.id}`, undefined, accessToken);
    assert.equal(refused.status, 409, JSON.stringify(refused.body));
    assert.match(refused.body.error, /switch off Active instead/);
    assert.ok(db.table('adminUser').some((row) => row.id === person.id));
  }
  assert.equal(db.table('license')[0].generatedById, maker.id);

  assert.equal((await send('PUT', `/admin-users/${kofi.id}`, { isActive: false }, accessToken)).status, 200);
  assert.equal((await signIn(PASSWORD, 'kofi@example.com')).status, 401);
  assert.ok(db.table('auditLog').some((entry) => entry.adminUserId === kofi.id), 'the history keeps the name');

  // Someone who never did anything can go
  assert.equal((await send('DELETE', `/admin-users/${fresh.id}`, undefined, accessToken)).status, 200);
  assert.ok(audit().includes('Deleted admin user: new@example.com'));
});

test('no answer or audit entry carries the lock, the token version or the hash', async () => {
  const { accessToken } = await tokens();
  await signIn('wrong');
  await send('POST', '/auth/change-password', { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }, accessToken);
  const again = await tokens(NEW_PASSWORD);
  const seen = JSON.stringify([
    (await profile(again.accessToken)).body,
    (await send('GET', '/admin-users', undefined, again.accessToken)).body,
    (await send('GET', `/admin-users/${user.id}`, undefined, again.accessToken)).body,
    db.table('auditLog'),
  ]);
  assert.doesNotMatch(seen, /failedSignIns|lockedUntil|tokenVersion|\$2[aby]\$/);
});
