// Feature categories (Features > Categories) and the features' category check.
// Import order matters: the fake first.
import { db } from './helpers/fakePrisma';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { call } from './helpers/http';
import categories from '../src/controllers/featureCategory.controller';
import features from '../src/controllers/feature.controller';
import { BUILT_IN_CATEGORIES } from '../src/utils/featureCategories';

const SUPER = { id: 'super-1', role: 'SUPER_ADMIN' };
const keys = () => db.table('featureCategory').map((c) => c.key).sort();
const row = (key: string) => db.table('featureCategory').find((c) => c.key === key)!;

beforeEach(() => {
  db.reset();
});

test('the first list adds the built-in categories and any a feature uses, with counts', async () => {
  db.insert('feature', { key: 'multiPc', name: 'Multi-PC (LAN)', category: 'system' });
  db.insert('feature', { key: 'auditLog', name: 'Audit Log', category: 'system', archivedAt: new Date() });
  db.insert('feature', { key: 'kiosk', name: 'Kiosk', category: 'self_service' });

  const answer = await call(categories.listFeatureCategories);
  assert.equal(answer.status, 200);
  const list = answer.body.data as { key: string; name: string; color: string; sortOrder: number; featureCount: number }[];
  assert.deepEqual(list.map((c) => c.key), [...BUILT_IN_CATEGORIES.map((c) => c.key), 'self_service']);
  const system = list.find((c) => c.key === 'system')!;
  assert.equal(system.name, 'Security & system');
  assert.equal(system.featureCount, 2, 'archived features count too');
  const found = list.find((c) => c.key === 'self_service')!;
  assert.deepEqual([found.name, found.color, found.sortOrder, found.featureCount], ['Self Service', 'gray', 9, 1]);
  assert.equal(list.find((c) => c.key === 'pharmacy')!.featureCount, 0);
});

test('the list is filled once: a deleted category stays deleted, and lists side by side add no copies', async () => {
  await Promise.all([call(categories.listFeatureCategories), call(categories.listFeatureCategories)]);
  assert.equal(db.table('featureCategory').length, BUILT_IN_CATEGORIES.length);

  const deleted = await call(categories.deleteFeatureCategory, { params: { id: row('pharmacy').id }, user: SUPER });
  assert.equal(deleted.status, 200);
  await call(categories.listFeatureCategories);
  assert.ok(!keys().includes('pharmacy'));
});

test('adding a category checks the key, name, colour and order', async () => {
  const created = await call(categories.createFeatureCategory, {
    body: { key: ' Point of Sale ', name: ' Point of sale ', color: 'blue' },
    user: SUPER,
  });
  assert.equal(created.status, 201);
  assert.deepEqual(
    [created.body.data.key, created.body.data.name, created.body.data.color, created.body.data.featureCount],
    ['point_of_sale', 'Point of sale', 'blue', 0]
  );
  // After the built-in ones, which the first write fills in
  assert.equal(created.body.data.sortOrder, 9);

  const refused = async (body: Record<string, unknown>) => {
    const answer = await call(categories.createFeatureCategory, { body, user: SUPER });
    assert.equal(answer.status, 400, JSON.stringify(body));
    return answer.body.error as string;
  };
  assert.match(await refused({ key: 'point_of_sale', name: 'Again' }), /already exists/);
  assert.match(await refused({ key: 'SYSTEM', name: 'System again' }), /already exists/);
  assert.match(await refused({ key: '1st', name: 'Numbered' }), /must start with a letter/);
  assert.match(await refused({ key: 'a'.repeat(41), name: 'Long' }), /at most 40/);
  assert.match(await refused({ key: 'tools', name: '  ' }), /Name is required/);
  assert.match(await refused({ key: 'tools', name: 'Tools', color: '#ff0000' }), /colour/);
  assert.match(await refused({ key: 'tools', name: 'Tools', sortOrder: -1 }), /whole number/);
  assert.match(await refused({ key: 'tools', name: 'Tools', sortOrder: 1.5 }), /whole number/);
  assert.ok(!keys().includes('tools'));

  const ordered = await call(categories.createFeatureCategory, { body: { key: 'tools', name: 'Tools', sortOrder: 0 }, user: SUPER });
  assert.equal(ordered.status, 201);
  assert.equal(row('tools').sortOrder, 0);
  assert.equal(row('tools').color, 'gray');
});

test('editing a category changes its name, description, colour and order, never its key', async () => {
  await call(categories.listFeatureCategories);
  const { id } = row('system');

  const edited = await call(categories.updateFeatureCategory, {
    params: { id },
    body: { key: 'system', name: 'System & network', description: 'Security, users and the shop network', color: 'blue', sortOrder: 2 },
    user: SUPER,
  });
  assert.equal(edited.status, 200);
  assert.deepEqual(
    [row('system').name, row('system').description, row('system').color, row('system').sortOrder],
    ['System & network', 'Security, users and the shop network', 'blue', 2]
  );

  const renamed = await call(categories.updateFeatureCategory, { params: { id }, body: { key: 'network' }, user: SUPER });
  assert.equal(renamed.status, 400);
  assert.match(renamed.body.error, /key can't be changed/);
  assert.ok(keys().includes('system'));

  const emptyName = await call(categories.updateFeatureCategory, { params: { id }, body: { name: '' }, user: SUPER });
  assert.equal(emptyName.status, 400);
  const cleared = await call(categories.updateFeatureCategory, { params: { id }, body: { description: '' }, user: SUPER });
  assert.equal(cleared.status, 200);
  assert.equal(row('system').description, null);

  const missing = await call(categories.updateFeatureCategory, { params: { id: 'nope' }, body: { name: 'X' }, user: SUPER });
  assert.equal(missing.status, 404);
});

test('a category a feature uses (archived ones too) can\'t be deleted', async () => {
  db.insert('feature', { key: 'apiAccess', name: 'API Access', category: 'enterprise', archivedAt: new Date() });
  await call(categories.listFeatureCategories);

  const refused = await call(categories.deleteFeatureCategory, { params: { id: row('enterprise').id }, user: SUPER });
  assert.equal(refused.status, 409);
  assert.match(refused.body.error, /1 feature uses this category/);
  assert.ok(keys().includes('enterprise'));

  db.table('feature').splice(0);
  const deleted = await call(categories.deleteFeatureCategory, { params: { id: row('enterprise').id }, user: SUPER });
  assert.equal(deleted.status, 200);
  assert.ok(!keys().includes('enterprise'));
});

test('a feature\'s category must be in the list, also on a database from before the list', async () => {
  // No categories yet: the check fills them in first
  const created = await call(features.createFeature, {
    body: { key: 'multiPc', name: 'Multi-PC (LAN)', category: 'system' },
    user: SUPER,
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.category, 'system');

  const unknown = await call(features.createFeature, { body: { key: 'kiosk', name: 'Kiosk', category: 'kiosks' }, user: SUPER });
  assert.equal(unknown.status, 400);
  assert.match(unknown.body.error, /from the list/);
  assert.equal(db.table('feature').length, 1);

  const { id } = created.body.data;
  const moved = await call(features.updateFeature, { params: { id }, body: { category: 'enterprise' }, user: SUPER });
  assert.equal(moved.status, 200);
  assert.equal(db.table('feature')[0].category, 'enterprise');
  const movedAway = await call(features.updateFeature, { params: { id }, body: { category: 'kiosks' }, user: SUPER });
  assert.equal(movedAway.status, 400);
  assert.equal(db.table('feature')[0].category, 'enterprise');

  // Without a category it goes to General, as before
  const plain = await call(features.createFeature, { body: { key: 'kiosk', name: 'Kiosk' }, user: SUPER });
  assert.equal(plain.status, 201);
  assert.equal(plain.body.data.category, 'general');
});
