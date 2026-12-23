// The feature catalogue (Features page): what the plans are made of.
// Import order matters: the fake first.
import { db } from './helpers/fakePrisma';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { call, seedPlan } from './helpers/http';
import features from '../src/controllers/feature.controller';
import { readPlanFeatures } from '../src/utils/licensePlan';
import { fakePrisma } from './helpers/fakePrisma';

const SUPER = { id: 'super-1', role: 'SUPER_ADMIN' };
const row = (key: string) => db.table('feature').find((f) => f.key === key)!;
const plan = () => readPlanFeatures(fakePrisma, { tier: 'BASIC', tierCode: 'GOLD_TIER' });

beforeEach(() => {
  db.reset();
  seedPlan('GOLD_TIER', { customers: true, backupRestore: true });
});

test('adds a feature once, however its key is typed', async () => {
  const added = await call(features.createFeature, { body: { key: ' home delivery ', name: 'Home Delivery', category: 'sales' }, user: SUPER });
  assert.equal(added.status, 201);
  assert.equal(added.body.data.key, 'home_delivery');
  for (const key of ['home_delivery', 'home delivery']) {
    const again = await call(features.createFeature, { body: { key, name: 'Copy' }, user: SUPER });
    assert.deepEqual([again.status, again.body.error], [400, 'A feature with this key already exists']);
  }
  for (const body of [{ key: '  ', name: 'X' }, { key: 'x' }]) {
    assert.equal((await call(features.createFeature, { body, user: SUPER })).status, 400);
  }
  assert.equal(db.table('feature').length, 3);
});

test("changes a feature, but not to another's key or an unknown category", async () => {
  const { id } = row('customers');
  const change = (body: Record<string, unknown>) => call(features.updateFeature, { params: { id }, body, user: SUPER });
  assert.equal((await change({ name: 'Customers', description: '' })).status, 200);
  assert.deepEqual([row('customers').name, row('customers').description], ['Customers', '']);
  assert.equal((await change({ key: 'backupRestore' })).status, 400);
  assert.equal((await change({ category: 'nowhere' })).status, 400);
  assert.equal(row('customers').category, 'general');
  assert.equal((await call(features.updateFeature, { params: { id: 'none' }, body: { name: 'X' }, user: SUPER })).status, 404);
});

test('an archived feature leaves the list and every plan until it is restored', async () => {
  const { id } = row('customers');
  const listed = async (query: Record<string, string> = {}) =>
    (await call(features.getFeatures, { query })).body.data.map((f: { key: string }) => f.key).sort();
  assert.equal((await plan())!.customers, true);

  assert.equal((await call(features.archiveFeature, { params: { id }, user: SUPER })).status, 200);
  assert.equal((await call(features.archiveFeature, { params: { id }, user: SUPER })).status, 400);
  assert.deepEqual(await listed(), ['backupRestore']);
  assert.deepEqual(await listed({ includeArchived: 'true' }), ['backupRestore', 'customers']);
  assert.equal('customers' in (await plan())!, false);

  assert.equal((await call(features.restoreFeature, { params: { id }, user: SUPER })).status, 200);
  assert.equal((await call(features.restoreFeature, { params: { id }, user: SUPER })).status, 400);
  assert.equal((await plan())!.customers, true);
});

test('reads one feature with the plans it is in, and deletes it for good', async () => {
  const { id } = row('customers');
  const one = await call(features.getFeature, { params: { id } });
  assert.deepEqual(one.body.data.tierFeatures.map((tf: { tier: { code: string } }) => tf.tier.code), ['GOLD_TIER']);
  assert.equal((await call(features.deleteFeature, { params: { id }, user: SUPER })).status, 200);
  assert.equal(row('customers'), undefined);
  for (const action of [features.getFeature, features.deleteFeature, features.archiveFeature, features.restoreFeature]) {
    assert.equal((await call(action, { params: { id }, user: SUPER })).status, 404);
  }
});
