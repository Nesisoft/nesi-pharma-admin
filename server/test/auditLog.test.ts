// The audit log's list, filters and counts. Import order matters: the fake first.
import { db } from './helpers/fakePrisma';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { call, daysFromNow } from './helpers/http';
import auditLog from '../src/controllers/auditLog.controller';

type Entry = { entityId: string; adminUser: Record<string, unknown> | null };
let ama: { id: string };

beforeEach(() => {
  db.reset();
  ama = db.insert('adminUser', { email: 'ama@example.com', password: 'hash', firstName: 'Ama', lastName: 'Mensah' }) as { id: string };
  const entry = (entityId: string, days: number, fields: Record<string, unknown> = {}) =>
    db.insert('auditLog', { action: 'UPDATE', entityType: 'Pharmacy', entityId, createdAt: daysFromNow(days), adminUserId: ama.id, ...fields });
  entry('old', -40);
  entry('middle', -10, { action: 'DELETE' });
  entry('new', -1, { entityType: 'License', adminUserId: null });
});

const list = async (query: Record<string, string> = {}) => {
  const answer = await call(auditLog.getAuditLogs, { query });
  assert.equal(answer.status, 200);
  return answer.body as { data: Entry[]; meta: { total: number } };
};
const ids = async (query: Record<string, string>) => (await list(query)).data.map((entry) => entry.entityId);

test('lists the newest first, with who did it and never their password', async () => {
  const { data, meta } = await list();
  assert.deepEqual(data.map((entry) => entry.entityId), ['new', 'middle', 'old']);
  assert.equal(meta.total, 3);
  assert.deepEqual(data[1].adminUser, { id: ama.id, firstName: 'Ama', lastName: 'Mensah', email: 'ama@example.com' });
  assert.equal(data[0].adminUser, null);
});

test('filters by action, record, person and dates, and pages', async () => {
  assert.deepEqual(await ids({ action: 'DELETE' }), ['middle']);
  assert.deepEqual(await ids({ entityType: 'License' }), ['new']);
  assert.deepEqual(await ids({ entityId: 'old' }), ['old']);
  assert.deepEqual(await ids({ adminUserId: ama.id }), ['middle', 'old']);
  assert.deepEqual(await ids({ startDate: daysFromNow(-20).toISOString(), endDate: daysFromNow(-5).toISOString() }), ['middle']);
  assert.deepEqual(await ids({ page: '2', limit: '2' }), ['old']);
});

test("one record's history, and the last 30 days' counts", async () => {
  const history = await call(auditLog.getEntityAuditLogs, { params: { entityType: 'Pharmacy', entityId: 'middle' } });
  assert.deepEqual(history.body.data.map((entry: Entry) => entry.entityId), ['middle']);

  const { data } = (await call(auditLog.getAuditStats)).body;
  assert.deepEqual(data, { totalLast30Days: 2, byAction: { DELETE: 1, UPDATE: 1 }, byEntityType: { Pharmacy: 1, License: 1 } });
});

test('a failed read says so without the database\'s words', async () => {
  db.failWhen = (model) => (model === 'auditLog' ? new Error('connection to 10.0.0.1 refused') : undefined);
  for (const [action, params] of [[auditLog.getAuditLogs, {}], [auditLog.getEntityAuditLogs, { entityType: 'License', entityId: 'x' }], [auditLog.getAuditStats, {}]] as const) {
    const answer = await call(action, { params });
    assert.equal(answer.status, 500);
    assert.doesNotMatch(answer.body.error, /10\.0\.0\.1/);
  }
});
