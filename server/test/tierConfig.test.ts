// Tier Configs: rewriting a plan's features must never be seen half done.
// Import order matters: the fake first.
import { db } from './helpers/fakePrisma';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { call, seedLicence, seedPlan } from './helpers/http';
import tierConfig from '../src/controllers/tierConfig.controller';
import { tierLimits } from '../src/utils/tierLimits';

beforeEach(() => {
  db.reset();
});

test('sync replaces the plan\'s features in one transaction', async () => {
  const tier = seedPlan('GOLD_TIER', { customers: true, backupRestore: true });
  const extra = db.insert('feature', { key: 'prescriptions', name: 'Prescriptions' });
  const customers = db.table('feature').find((f) => f.key === 'customers')!;

  const answer = await call(tierConfig.syncTierFeatures, {
    params: { code: 'GOLD_TIER' },
    body: { featureIds: [customers.id, extra.id] },
  });
  assert.equal(answer.status, 200);

  const [deleteTx] = db.txIdsOf('tierFeature', 'deleteMany');
  assert.ok(deleteTx, 'the delete runs inside a transaction');
  assert.deepEqual(db.txIdsOf('tierFeature', 'createMany'), [deleteTx]);

  const enabled = Object.fromEntries(
    db.table('tierFeature')
      .filter((tf) => tf.tierId === tier.id)
      .map((tf) => [db.table('feature').find((f) => f.id === tf.featureId)!.key, tf.isEnabled])
  );
  assert.deepEqual(enabled, { customers: true, backupRestore: false, prescriptions: true });
});

test('switching single features updates them in one transaction', async () => {
  seedPlan('GOLD_TIER', { customers: true, backupRestore: true });
  const [customers, backups] = ['customers', 'backupRestore'].map((key) => db.table('feature').find((f) => f.key === key)!);

  const answer = await call(tierConfig.updateTierFeatures, {
    params: { code: 'GOLD_TIER' },
    body: { features: [{ featureId: customers.id, isEnabled: false }, { featureId: backups.id, isEnabled: false }] },
  });
  assert.equal(answer.status, 200);
  const txIds = db.txIdsOf('tierFeature', 'upsert');
  assert.equal(txIds.length, 2);
  assert.ok(txIds[0] && txIds.every((id) => id === txIds[0]));
  assert.ok(db.table('tierFeature').every((tf) => tf.isEnabled === false));
});

test('a plan keeps its PC limit (maxPcs) and licences send it, empty as unlimited', async () => {
  const created = await call(tierConfig.createTierConfig, {
    body: { code: 'GOLD_TIER', name: 'Gold', maxUsers: 5, maxPcs: 3, displayOrder: 4 },
  });
  assert.equal(created.status, 201);
  const row = () => db.table('licenseTierConfig').find((t) => t.code === 'GOLD_TIER')!;
  assert.equal(row().maxPcs, 3);
  assert.equal(tierLimits(row()).maxPcs, 3);

  const updated = await call(tierConfig.updateTierConfig, { params: { code: 'GOLD_TIER' }, body: { maxPcs: 5 } });
  assert.equal(updated.status, 200);
  assert.equal(row().maxPcs, 5);

  // Other changes leave it alone; empty means unlimited (-1 to the app)
  await call(tierConfig.updateTierConfig, { params: { code: 'GOLD_TIER' }, body: { name: 'Gold plan' } });
  assert.equal(row().maxPcs, 5);
  await call(tierConfig.updateTierConfig, { params: { code: 'GOLD_TIER' }, body: { maxPcs: null } });
  assert.equal(row().maxPcs, null);
  assert.equal(tierLimits(row()).maxPcs, -1);
});

const audits = () => db.table('auditLog').map((entry) => entry.action);

test('a new plan gets every feature, on or off, and comes last unless told where', async () => {
  seedPlan('GOLD_TIER', { customers: true, backupRestore: true }, { displayOrder: 7 });
  const customers = db.table('feature').find((f) => f.key === 'customers')!;
  const created = await call(tierConfig.createTierConfig, { body: { code: 'SILVER', name: 'Silver', price: 500, featureIds: [customers.id] } });
  assert.equal(created.status, 201);
  const silver = db.table('licenseTierConfig').find((t) => t.code === 'SILVER')!;
  assert.deepEqual([silver.price, silver.displayOrder, silver.isDefault], [500, 8, false]);

  const features = await call(tierConfig.getTierFeatures, { params: { code: 'SILVER' } });
  assert.deepEqual(
    Object.fromEntries(features.body.data.features.map((f: { key: string; isEnabled: boolean }) => [f.key, f.isEnabled])),
    { backupRestore: false, customers: true }
  );
  assert.deepEqual(audits(), ['CREATE']);

  for (const body of [{ code: 'SILVER', name: 'Again' }, { code: 'silver plus', name: 'X' }, { code: 'NAMELESS' }]) {
    assert.equal((await call(tierConfig.createTierConfig, { body })).status, 400);
  }
});

test('changing a price keeps the old one in the audit log and leaves the features alone', async () => {
  seedPlan('GOLD_TIER', { customers: true }, { price: 999 });
  const answer = await call(tierConfig.updateTierConfig, { params: { code: 'GOLD_TIER' }, body: { price: 1200 } });
  assert.equal(answer.status, 200);
  const [entry] = db.table('auditLog');
  assert.deepEqual([entry.previousValue.price, entry.newValue], [999, { price: 1200 }]);
  assert.equal(db.table('tierFeature').length, 1);
  assert.equal((await call(tierConfig.updateTierConfig, { params: { code: 'NONE' }, body: { price: 1 } })).status, 404);
});

test('a plan in use can\'t be archived or deleted, a built-in one never', async () => {
  seedPlan('GOLD_TIER', { customers: true });
  seedPlan('STANDARD', { customers: true }, { isDefault: true });
  const licence = seedLicence({ tierCode: 'GOLD_TIER', status: 'ACTIVE' });
  const run = async (action: 'archiveTierConfig' | 'deleteTierConfig' | 'restoreTierConfig', code: string) =>
    (await call(tierConfig[action], { params: { code } })).status;

  assert.equal(await run('archiveTierConfig', 'GOLD_TIER'), 400);
  assert.equal(await run('deleteTierConfig', 'GOLD_TIER'), 400);
  assert.equal(await run('archiveTierConfig', 'STANDARD'), 400);
  assert.equal(await run('deleteTierConfig', 'STANDARD'), 400);
  assert.equal(await run('archiveTierConfig', 'NONE'), 404);
  assert.deepEqual(audits(), []);

  // Revoked: it can be archived, but its licence still names it
  licence.status = 'REVOKED';
  assert.equal(await run('archiveTierConfig', 'GOLD_TIER'), 200);
  assert.equal(await run('archiveTierConfig', 'GOLD_TIER'), 400);
  assert.equal(await run('deleteTierConfig', 'GOLD_TIER'), 400);
  assert.deepEqual((await call(tierConfig.getTierConfigs)).body.data.map((t: { code: string }) => t.code), ['STANDARD']);
  assert.equal(await run('restoreTierConfig', 'GOLD_TIER'), 200);
  assert.equal(await run('restoreTierConfig', 'GOLD_TIER'), 400);

  licence.tierCode = 'STANDARD';
  assert.equal(await run('deleteTierConfig', 'GOLD_TIER'), 200);
  assert.deepEqual(audits(), ['DELETE', 'UPDATE', 'DELETE']);
  assert.equal(db.table('tierFeature').length, 1, "the deleted plan's features go with it");
});

test('the list and one plan name only the features switched on; the order can be changed', async () => {
  seedPlan('GOLD_TIER', { customers: true, backupRestore: false }, { displayOrder: 2 });
  seedPlan('STANDARD', { customers: true }, { displayOrder: 1 });
  const list = await call(tierConfig.getTierConfigs);
  assert.deepEqual(list.body.data.map((t: { code: string; features: object }) => [t.code, t.features]), [
    ['STANDARD', { customers: true }],
    ['GOLD_TIER', { customers: true }],
  ]);
  const one = await call(tierConfig.getTierConfig, { params: { code: 'GOLD_TIER' } });
  assert.deepEqual(one.body.data.features, { customers: true, backupRestore: false });
  assert.equal((await call(tierConfig.getTierConfig, { params: { code: 'NONE' } })).status, 404);

  const orders = [{ code: 'GOLD_TIER', displayOrder: 1 }, { code: 'STANDARD', displayOrder: 2 }];
  const reordered = await call(tierConfig.reorderTiers, { body: { orders } });
  assert.deepEqual(reordered.body.data.map((t: { code: string }) => t.code), ['GOLD_TIER', 'STANDARD']);
});

test('lists that aren\'t lists are refused and change nothing', async () => {
  seedPlan('GOLD_TIER', { customers: true });
  assert.equal((await call(tierConfig.syncTierFeatures, { params: { code: 'GOLD_TIER' }, body: {} })).status, 400);
  assert.equal((await call(tierConfig.updateTierFeatures, { params: { code: 'GOLD_TIER' }, body: {} })).status, 400);
  assert.equal((await call(tierConfig.reorderTiers, { body: {} })).status, 400);
  assert.equal(db.table('tierFeature').length, 1);
});
