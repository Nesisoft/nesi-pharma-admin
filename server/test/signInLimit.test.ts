// The limit on failed sign-ins per address. A file of its own: the limiter counts in the
// process's memory, and each test file is a process.
import { db } from './helpers/fakePrisma';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import bcrypt from 'bcryptjs';
import config from '../src/config';

test('20 failed sign-ins from one address stop further ones; good ones do not count', async (t) => {
  // One proxy, so a test request can come from another address
  config.trustProxy = 1;
  const { default: app } = await import('../src/app');
  const server = app.listen(0);
  t.after(() => server.close());
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/auth/login`;

  db.insert('adminUser', { email: 'ama@example.com', password: bcrypt.hashSync('Right-Password-1', 4), firstName: 'Ama', lastName: 'Owusu' });
  const signIn = async (email: string, password: string, from = '203.0.113.7') =>
    (await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': from },
      body: JSON.stringify({ email, password }),
    })).status;

  for (let i = 0; i < 3; i++) assert.equal(await signIn('ama@example.com', 'Right-Password-1'), 200);
  // No password: refused before any hashing, and still a failure
  for (let i = 0; i < 20; i++) assert.equal(await signIn(`nobody${i}@example.com`, ''), 400);

  assert.equal(await signIn('ama@example.com', 'Right-Password-1'), 429);
  assert.equal(await signIn('ama@example.com', 'Right-Password-1', '203.0.113.8'), 200);
});
