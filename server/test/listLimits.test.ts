// Lists answer at most 100 rows and trends at most 366 days whatever is asked
// for, and licence checks older than a year are removed. Import order matters:
// the fake first.
import { db } from './helpers/fakePrisma';
import { test, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import { call, daysFromNow, seedLicence, seedPlan } from './helpers/http';
import licences from '../src/controllers/license.controller';
import dashboard from '../src/controllers/dashboard.controller';
import { daysFrom, limitFrom, pageFrom } from '../src/utils/queryNumbers';
import { removeOldChecks } from '../src/utils/checkHistory';

beforeEach(() => {
  db.reset();
  seedPlan('GOLD_TIER');
});

describe('numbers in a list address', () => {
  test('whole numbers within the most allowed; the usual one otherwise', () => {
    assert.equal(limitFrom('25', 10), 25);
    assert.equal(limitFrom('100000', 10), 100);
    assert.equal(limitFrom(undefined, 10), 10);
    assert.equal(limitFrom('lots', 10), 10);
    assert.equal(limitFrom('-5', 10), 1);
    assert.equal(limitFrom('0', 10), 1);
    assert.equal(limitFrom(['7', '9'], 10), 7);
    assert.equal(daysFrom('14', 30), 14);
    assert.equal(daysFrom('99999999', 30), 366);
    assert.equal(pageFrom('3'), 3);
    assert.equal(pageFrom('-1'), 1);
    assert.equal(pageFrom('1e99'), 1);
  });

  test('the licences list and the trends keep to them', async () => {
    for (let i = 0; i < 105; i += 1) seedLicence({});
    const list = await call(licences.getLicenses, { query: { limit: '5000' } });
    assert.equal(list.status, 200);
    assert.equal(list.body.data.length, 100);
    const next = await call(licences.getLicenses, { query: { limit: '5000', page: '2' } });
    assert.equal(next.body.data.length, 5);

    const trends = await call(dashboard.getLicenseTrends, { query: { days: '100000000' } });
    assert.equal(trends.status, 200);
    assert.equal(trends.body.data.length, 367);
  });
});

describe('licence check history', () => {
  test('keeps a year', async () => {
    const licence = seedLicence({});
    for (const days of [-400, -366, -364, 0]) {
      db.insert('licenseVerification', { licenseId: licence.id, isValid: true, verifiedAt: daysFromNow(days) });
    }
    assert.equal(await removeOldChecks(), 2);
    assert.equal(db.table('licenseVerification').length, 2);
    assert.equal(await removeOldChecks(), 0);
  });
});
