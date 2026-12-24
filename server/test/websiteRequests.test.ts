// The website's forms (POST /api/public/requests) and the admin's Requests page
// behind them. Import order matters: the fake first.
import { db } from './helpers/fakePrisma';
import { test, before, after, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import app from '../src/app';
import requests from '../src/controllers/websiteRequest.controller';
import { generateAccessToken } from '../src/utils/jwt';
import { call, seedPlan } from './helpers/http';

const rows = () => db.table('websiteRequest');
const free = (fields: Record<string, unknown> = {}) => ({
  sendId: randomUUID(),
  kind: 'FREE_VERSION',
  name: 'Ama Mensah',
  pharmacyName: 'Hope Pharmacy',
  phone: '024 123 4567',
  email: 'Ama@Example.com',
  ...fields,
});
const licence = (fields: Record<string, unknown> = {}) => free({ kind: 'LICENCE', ...fields });
const send = (body: unknown) => call(requests.createWebsiteRequest, { body });

beforeEach(() => {
  db.reset();
  seedPlan('STANDARD');
});

describe('sending a form', () => {
  test('keeps the details, and answers only that they arrived', async () => {
    const answer = await send(free({ name: '  Ama Mensah ', town: 'Tema', region: 'Greater Accra', status: 'DONE', staffNotes: 'x' }));
    assert.deepEqual([answer.status, answer.body], [201, { success: true }]);
    const [row] = rows();
    assert.deepEqual(
      [row.kind, row.status, row.name, row.email, row.phone, row.town, row.region, row.staffNotes],
      ['FREE_VERSION', 'NEW', 'Ama Mensah', 'ama@example.com', '024 123 4567', 'Tema', 'Greater Accra', null]
    );
  });

  test('a licence request keeps what is wanted; the free form ignores it', async () => {
    const wanted = { need: 'CHANGE', planCode: 'STANDARD', pcs: '3', branches: 2, message: 'Call after 2pm' };
    assert.equal((await send(licence(wanted))).status, 201);
    assert.equal((await send(free(wanted))).status, 201);
    const kept = rows().map((row) => [row.need, row.planCode, row.pcs, row.branches, row.message]);
    assert.deepEqual(kept, [['CHANGE', 'STANDARD', 3, 2, 'Call after 2pm'], [null, null, null, null, null]]);
  });

  test('says what is wrong, field by field, and keeps nothing', async () => {
    const empty = await send({ kind: 'LICENCE', sendId: randomUUID(), pcs: 0 });
    assert.equal(empty.status, 422);
    assert.deepEqual(Object.keys(empty.body.errors).sort(), ['email', 'name', 'pcs', 'pharmacyName', 'phone']);
    const wrong: [Record<string, unknown>, string][] = [
      [{ kind: 'OTHER' }, 'kind'],
      [{ sendId: '1' }, 'sendId'],
      [{ email: 'ama@example' }, 'email'],
      [{ email: 'ama example.com' }, 'email'],
      [{ phone: 'call me' }, 'phone'],
      [{ phone: '12345' }, 'phone'],
      [{ name: 'x'.repeat(101) }, 'name'],
      [{ name: { a: 1 } }, 'name'],
      [{ kind: 'LICENCE', need: 'FREE' }, 'need'],
      [{ kind: 'LICENCE', planCode: 'NO_SUCH_PLAN' }, 'planCode'],
      [{ kind: 'LICENCE', branches: 2.5 }, 'branches'],
      [{ kind: 'LICENCE', message: 'x'.repeat(2001) }, 'message'],
    ];
    for (const [fields, field] of wrong) {
      const answer = await send(free(fields));
      assert.deepEqual([answer.status, Object.keys(answer.body.errors)], [422, [field]], field);
    }
    for (const body of [undefined, null, 'text', []]) assert.equal((await send(body)).status, 422);
    assert.equal(rows().length, 0);
  });

  test('phone numbers as people write them', async () => {
    for (const phone of ['0241234567', '+233 24 123 4567', '(024) 123-4567', '+44 20 7946 0958']) {
      assert.equal((await send(free({ phone }))).status, 201, phone);
    }
  });

  test('sent again after a lost answer, it is kept once', async () => {
    const body = free();
    assert.equal((await send(body)).status, 201);
    assert.equal((await send(body)).status, 201);
    assert.equal(rows().length, 1);
  });

  test('with the hidden box filled in, it is kept and marked, and the sender hears the same', async () => {
    assert.deepEqual(await send(free({ website: 'https://hope.example' })), { status: 201, body: { success: true } });
    for (const website of ['', '  ', undefined]) assert.equal((await send(free({ website }))).status, 201);
    assert.deepEqual(rows().map((row) => row.possibleSpam), [true, false, false, false]);
    // Nobody marks one from outside, and the box itself isn't kept
    await send(free({ possibleSpam: true }));
    assert.equal(rows()[4].possibleSpam, false);
    assert.doesNotMatch(JSON.stringify(rows()), /hope\.example/);
    // It still waits for an answer like any other
    assert.equal((await call(requests.countNewWebsiteRequests)).body.data.count, 5);
  });

  test("a failure is logged without the visitor's details", async (t) => {
    const log = t.mock.method(console, 'error', () => {});
    db.failWhen = (model) => (model === 'websiteRequest' ? new Error('Invalid value ama@example.com') : undefined);
    assert.equal((await send(free())).status, 500);
    assert.doesNotMatch(JSON.stringify(log.mock.calls.map((one) => one.arguments)), /ama@example/);
  });
});

describe('answering a request', () => {
  const seed = (fields: Record<string, unknown> = {}) => db.insert('websiteRequest', free({ email: 'ama@example.com', ...fields }));

  test('lists the newest first, by status, form and words', async () => {
    seed({ name: 'First', createdAt: new Date('2026-12-01') });
    seed({ name: 'Second', createdAt: new Date('2026-12-02'), kind: 'LICENCE', status: 'DONE' });
    seed({ name: 'Third', createdAt: new Date('2026-12-03'), pharmacyName: 'Peace Chemists' });
    const names = async (query: Record<string, string>) =>
      (await call(requests.getWebsiteRequests, { query })).body.data.map((one: { name: string }) => one.name);
    assert.deepEqual(await names({}), ['Third', 'Second', 'First']);
    assert.deepEqual(await names({ status: 'NEW' }), ['Third', 'First']);
    assert.deepEqual(await names({ kind: 'LICENCE' }), ['Second']);
    assert.deepEqual(await names({ search: 'peace' }), ['Third']);
    assert.deepEqual(await names({ status: 'NONSENSE' }), ['Third', 'Second', 'First']);
    assert.equal((await call(requests.countNewWebsiteRequests)).body.data.count, 2);
  });

  test("changes our side only, and the audit log holds none of the visitor's details", async () => {
    const row = seed();
    const pharmacy = db.insert('pharmacy', { name: 'Hope Pharmacy', email: 'hope@example.com' });
    const answer = await call(requests.updateWebsiteRequest, {
      params: { id: row.id },
      body: { status: 'CONTACTED', staffNotes: ' Rang ', pharmacyId: pharmacy.id, name: 'Changed' },
    });
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body.data.pharmacy, { id: pharmacy.id, name: 'Hope Pharmacy' });
    assert.deepEqual([rows()[0].status, rows()[0].staffNotes, rows()[0].name], ['CONTACTED', 'Rang', 'Ama Mensah']);
    const audits = db.table('auditLog');
    assert.equal(audits.length, 1);
    assert.doesNotMatch(JSON.stringify(audits), /Ama|example\.com|024|Rang/);

    // Notes alone leave no entry
    await call(requests.updateWebsiteRequest, { params: { id: row.id }, body: { staffNotes: '' } });
    assert.equal(rows()[0].staffNotes, null);
    assert.equal(audits.length, 1);
  });

  test('refuses an unknown status, pharmacy or request', async () => {
    const row = seed();
    const change = (id: string, body: unknown) => call(requests.updateWebsiteRequest, { params: { id }, body });
    assert.equal((await change(row.id, { status: 'LOST' })).status, 400);
    assert.equal((await change(row.id, { pharmacyId: 'nobody' })).status, 400);
    assert.equal((await change(row.id, { staffNotes: 'x'.repeat(2001) })).status, 400);
    assert.equal((await change('nobody', { status: 'DONE' })).status, 404);
    assert.equal((await call(requests.getWebsiteRequest, { params: { id: 'nobody' } })).status, 404);
    assert.equal(rows()[0].status, 'NEW');
  });
});

describe('through the app', () => {
  let server: Server;
  let base = '';
  before(async () => {
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  });
  after(() => {
    server.close();
  });

  const ask = async (method: string, path: string, { role, body }: { role?: 'ADMIN' | 'SUPPORT' | 'VIEWER'; body?: unknown } = {}) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (role) {
      const user = db.insert('adminUser', { email: `${randomUUID()}@example.com`, password: 'x', firstName: role, lastName: 'User', role });
      headers.Authorization = `Bearer ${generateAccessToken({ userId: user.id, email: user.email, role, tokenVersion: 0 })}`;
    }
    const response = await fetch(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };

  test('anyone sends one; support reads and answers them; only an admin deletes one', async () => {
    assert.equal((await ask('POST', '/public/requests', { body: free() })).status, 201);
    const path = `/website-requests/${rows()[0].id}`;
    assert.equal((await ask('GET', '/public/requests')).status, 404);
    assert.equal((await ask('GET', '/website-requests')).status, 401);
    assert.equal((await ask('GET', '/website-requests', { role: 'VIEWER' })).status, 403);
    assert.equal((await ask('GET', '/website-requests', { role: 'SUPPORT' })).body.meta.total, 1);
    assert.equal((await ask('GET', '/website-requests/new-count', { role: 'SUPPORT' })).body.data.count, 1);
    assert.equal((await ask('GET', path, { role: 'SUPPORT' })).body.data.name, 'Ama Mensah');
    assert.equal((await ask('PUT', path, { role: 'SUPPORT', body: { status: 'CLOSED' } })).status, 200);
    assert.equal((await ask('DELETE', path, { role: 'SUPPORT' })).status, 403);
    assert.equal((await ask('DELETE', path, { role: 'ADMIN' })).status, 200);
    assert.equal(rows().length, 0);
    assert.equal((await ask('DELETE', path, { role: 'ADMIN' })).status, 404);
  });

  // Last: it uses up this address's forms for the hour
  test('one address can send 20 forms an hour', async () => {
    let last = { status: 0, body: {} as Record<string, unknown> };
    for (let i = 0; i < 20; i++) last = await ask('POST', '/public/requests', { body: free() });
    assert.deepEqual([last.status, last.body.code], [429, 'RATE_LIMITED']);
    assert.equal(rows().length, 19);
  });
});
