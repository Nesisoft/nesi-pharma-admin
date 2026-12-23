// Pharmacies: adding, changing, suspending and deleting one, with the audit log
// each leaves. Import order matters: the fake first.
import { db } from './helpers/fakePrisma';
import { test, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import { call, daysFromNow, seedLicence, seedPlan } from './helpers/http';
import pharmacies from '../src/controllers/pharmacy.controller';
import pub from '../src/controllers/licensePublic.controller';

const seedPharmacy = (fields: Record<string, unknown> = {}) =>
  db.insert('pharmacy', { name: 'Hope Pharmacy', email: 'hope@example.com', status: 'ACTIVE', ...fields });
const row = (id: string) => db.table('pharmacy').find((p) => p.id === id)!;
const audits = () => db.table('auditLog').map((entry) => [entry.action, entry.entityId, entry.adminUserId]);

beforeEach(() => {
  db.reset();
});

describe('adding a pharmacy', () => {
  test('saves it with a lower-case email and leaves an audit entry', async () => {
    const answer = await call(pharmacies.createPharmacy, {
      body: { name: 'Hope Pharmacy', email: 'Hope@Example.com', phone: '0201234567', registrationNumber: ' PC-100 ', status: 'ACTIVE' },
    });
    assert.equal(answer.status, 201);
    const saved = row(answer.body.data.id);
    assert.deepEqual(
      [saved.email, saved.registrationNumber, saved.status, saved.country],
      ['hope@example.com', 'PC-100', 'ACTIVE', 'Ghana']
    );
    assert.deepEqual(audits(), [['CREATE', saved.id, 'admin-1']]);
  });

  test('any number of pharmacies can have no registration number', async () => {
    for (const email of ['a@example.com', 'b@example.com', 'c@example.com']) {
      const answer = await call(pharmacies.createPharmacy, { body: { name: email, email, registrationNumber: '' } });
      assert.equal(answer.status, 201);
    }
    assert.deepEqual(db.table('pharmacy').map((p) => p.registrationNumber), [null, null, null]);
  });

  test('says which detail another pharmacy already has', async () => {
    seedPharmacy({ registrationNumber: 'PC-100' });
    const email = await call(pharmacies.createPharmacy, { body: { name: 'Two', email: 'HOPE@example.com' } });
    assert.deepEqual([email.status, email.body.error], [409, 'Another pharmacy already has this email address']);
    const number = await call(pharmacies.createPharmacy, { body: { name: 'Two', email: 'two@example.com', registrationNumber: 'PC-100' } });
    assert.deepEqual([number.status, number.body.error], [409, 'Another pharmacy already has this registration number']);
    assert.equal(db.table('pharmacy').length, 1);
    assert.deepEqual(audits(), []);
  });

  test('refuses one without a name or email, or with an unknown status', async () => {
    for (const body of [{ email: 'a@example.com' }, { name: 'A' }, { name: 'A', email: 'a@example.com', status: 'OPEN' }]) {
      assert.equal((await call(pharmacies.createPharmacy, { body })).status, 400);
    }
    assert.equal(db.table('pharmacy').length, 0);
  });
});

describe('changing a pharmacy', () => {
  test('changes only what was sent and keeps the old details in the audit log', async () => {
    const pharmacy = seedPharmacy({ city: 'Accra', phone: '020' });
    const answer = await call(pharmacies.updatePharmacy, { params: { id: pharmacy.id }, body: { city: 'Tema', registrationNumber: '' } });
    assert.equal(answer.status, 200);
    assert.deepEqual([row(pharmacy.id).city, row(pharmacy.id).phone, row(pharmacy.id).registrationNumber], ['Tema', '020', null]);
    const [entry] = db.table('auditLog');
    assert.equal(entry.previousValue.city, 'Accra');
    assert.deepEqual(entry.newValue, { city: 'Tema', registrationNumber: null });
  });

  test("refuses another pharmacy's email, and an unknown pharmacy", async () => {
    seedPharmacy();
    const other = seedPharmacy({ email: 'other@example.com' });
    const taken = await call(pharmacies.updatePharmacy, { params: { id: other.id }, body: { email: 'hope@example.com' } });
    assert.equal(taken.status, 409);
    assert.equal(row(other.id).email, 'other@example.com');
    // Its own email again is no clash
    assert.equal((await call(pharmacies.updatePharmacy, { params: { id: other.id }, body: { email: 'other@example.com' } })).status, 200);
    assert.equal((await call(pharmacies.updatePharmacy, { params: { id: 'nobody' }, body: { name: 'X' } })).status, 404);
  });
});

describe('suspending, activating and deleting', () => {
  test("a suspended pharmacy's licence stops, and works again once activated", async () => {
    seedPlan('GOLD_TIER');
    const pharmacy = seedPharmacy();
    const licence = seedLicence({ pharmacyId: pharmacy.id, status: 'ACTIVE', activatedAt: daysFromNow(-1), expiresAt: daysFromNow(364) });
    const verify = () => call(pub.verifyLicense, { body: { licenseKey: licence.licenseKey } });

    const suspended = await call(pharmacies.suspendPharmacy, { params: { id: pharmacy.id }, body: { reason: 'Unpaid' } });
    assert.equal(suspended.status, 200);
    assert.equal((await verify()).body.code, 'PHARMACY_SUSPENDED');
    assert.match(db.table('auditLog')[0].description, /Reason: Unpaid/);
    assert.equal((await call(pharmacies.suspendPharmacy, { params: { id: pharmacy.id } })).status, 400);

    assert.equal((await call(pharmacies.activatePharmacy, { params: { id: pharmacy.id } })).status, 200);
    assert.equal((await verify()).body.data.valid, true);
    assert.equal((await call(pharmacies.activatePharmacy, { params: { id: pharmacy.id } })).status, 400);
    assert.deepEqual(audits().map(([action]) => action), ['DEACTIVATE', 'ACTIVATE']);
  });

  test('one with licences can\'t be deleted; one without is, and the audit log keeps its details', async () => {
    const kept = seedPharmacy();
    seedLicence({ pharmacyId: kept.id });
    assert.equal((await call(pharmacies.deletePharmacy, { params: { id: kept.id } })).status, 400);
    assert.ok(row(kept.id));

    const gone = seedPharmacy({ name: 'Old', email: 'old@example.com' });
    assert.equal((await call(pharmacies.deletePharmacy, { params: { id: gone.id } })).status, 200);
    assert.equal(row(gone.id), undefined);
    const [entry] = db.table('auditLog');
    assert.deepEqual([entry.action, entry.previousValue.email], ['DELETE', 'old@example.com']);
  });

  test('an unknown pharmacy is a 404 everywhere', async () => {
    for (const action of [pharmacies.getPharmacy, pharmacies.suspendPharmacy, pharmacies.activatePharmacy, pharmacies.deletePharmacy]) {
      assert.equal((await call(action, { params: { id: 'nobody' } })).status, 404);
    }
  });
});

describe('the list and its counts', () => {
  test('searches every detail, filters, and pages', async () => {
    seedPharmacy({ region: 'Ashanti', registrationNumber: 'PC-7' });
    seedPharmacy({ name: 'Grace', email: 'grace@example.com', status: 'PENDING', phone: '0550001111' });
    const names = async (query: Record<string, string>) =>
      (await call(pharmacies.getPharmacies, { query })).body.data.map((p: { name: string }) => p.name).sort();
    assert.deepEqual(await names({}), ['Grace', 'Hope Pharmacy']);
    assert.deepEqual(await names({ search: 'pc-7' }), ['Hope Pharmacy']);
    assert.deepEqual(await names({ search: '0550' }), ['Grace']);
    assert.deepEqual(await names({ status: 'PENDING' }), ['Grace']);
    assert.deepEqual(await names({ region: 'Ashanti' }), ['Hope Pharmacy']);
    const page = await call(pharmacies.getPharmacies, { query: { page: '2', limit: '1' } });
    assert.equal(page.body.data.length, 1);
    assert.equal(page.body.meta.total, 2);
  });

  test('counts by status and region', async () => {
    seedPharmacy({ region: 'Ashanti' });
    seedPharmacy({ email: 'b@example.com', region: 'Ashanti', status: 'SUSPENDED', createdAt: daysFromNow(-40) });
    seedPharmacy({ email: 'c@example.com' });
    const { data } = (await call(pharmacies.getPharmacyStats)).body;
    assert.deepEqual(data, { total: 3, byStatus: { ACTIVE: 2, SUSPENDED: 1 }, byRegion: { Ashanti: 2 }, last30Days: 2 });
  });
});
