// Commands to the cloud (utils/cloudCommands.ts, controllers/cloud.controller.ts;
// phase 5 step 2): the settings, a signature the cloud accepts (checked here the
// way nesi-pharma's services/adminCommands.js checks it), the cloud's answers,
// and the pharmacy page's invites. A stand-in cloud answers over HTTP.
// Import order matters: the fake first.
/* eslint-disable @typescript-eslint/no-explicit-any -- JSON answers */
import { db } from './helpers/fakePrisma';
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createHash, generateKeyPairSync, verify, KeyObject } from 'crypto';
import { call, seedLicence, seedPlan } from './helpers/http';
import { cloudLink, cloudCommand, signCommand, CloudError } from '../src/utils/cloudCommands';
import { keyId } from '../src/utils/licenceToken';
import cloud from '../src/controllers/cloud.controller';

const pemOf = (key: KeyObject) => key.export({ type: 'pkcs8', format: 'pem' }).toString();
const pair = generateKeyPairSync('ed25519');
const ADMIN_USER = { id: 'admin-1', role: 'ADMIN', email: 'admin@adurofie.test' };

/** The cloud's check of a command (nesi-pharma services/adminCommands.js readCommand) */
function cloudReads(header: string | undefined, { method, path, body, publicKey = pair.publicKey }: { method: string; path: string; body: Buffer; publicKey?: KeyObject }) {
  const [prefix, payload, signature] = String(header || '').split('.');
  if (prefix !== 'v1' || !payload || !signature) return null;
  if (!verify(null, Buffer.from(`v1.${payload}`), publicKey, Buffer.from(signature, 'base64url'))) return null;
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  const good =
    claims.typ === 'cloud_command' &&
    claims.kid === keyId(publicKey) &&
    claims.method === method &&
    claims.path === path &&
    claims.body === createHash('sha256').update(body).digest('hex') &&
    /^[A-Za-z0-9_-]{16,64}$/.test(claims.nonce) &&
    Math.abs(Date.now() - Date.parse(claims.at)) <= 5 * 60 * 1000 &&
    typeof claims.admin?.id === 'string';
  return good ? claims : null;
}

describe('The cloud link settings', () => {
  test('need both the address and the key; a set one that can\'t work stops', () => {
    assert.equal(cloudLink({}), null);
    assert.equal(cloudLink({ CLOUD_URL: 'https://cloud.example.com' }), null);
    assert.equal(cloudLink({ CLOUD_COMMAND_KEY: pemOf(pair.privateKey) }), null);
    const link = cloudLink({ CLOUD_URL: 'https://cloud.example.com/', CLOUD_COMMAND_KEY: pemOf(pair.privateKey) })!;
    assert.equal(link.url, 'https://cloud.example.com');
    assert.equal(link.kid, keyId(pair.publicKey));
    // On one line with \n, as Render's form takes it
    const oneLine = pemOf(pair.privateKey).trim().replace(/\n/g, '\\n');
    assert.equal(cloudLink({ CLOUD_URL: 'http://localhost:3002', CLOUD_COMMAND_KEY: oneLine })!.kid, keyId(pair.publicKey));

    const key = pemOf(pair.privateKey);
    assert.throws(() => cloudLink({ CLOUD_URL: 'not an address', CLOUD_COMMAND_KEY: key }), /not an address/);
    assert.throws(() => cloudLink({ CLOUD_URL: 'http://cloud.example.com', CLOUD_COMMAND_KEY: key }), /https/);
    assert.throws(() => cloudLink({ CLOUD_URL: 'https://cloud.example.com/api', CLOUD_COMMAND_KEY: key }), /without a path/);
    assert.throws(() => cloudLink({ CLOUD_URL: 'https://cloud.example.com', CLOUD_COMMAND_KEY: 'garbage' }));
    const rsa = generateKeyPairSync('rsa', { modulusLength: 1024 }).privateKey;
    assert.throws(() => cloudLink({ CLOUD_URL: 'https://cloud.example.com', CLOUD_COMMAND_KEY: pemOf(rsa) }), /Ed25519/);
  });

  test('signs each command for its method, path and body, with a new once-only number', () => {
    const link = cloudLink({ CLOUD_URL: 'https://cloud.example.com', CLOUD_COMMAND_KEY: pemOf(pair.privateKey) })!;
    const body = Buffer.from(JSON.stringify({ pharmacyCode: 'kofi' }));
    const header = signCommand(link, { method: 'POST', path: '/api/v1/admin/invites', body, admin: { id: 'admin-1', email: 'a@b.test' } });
    const claims = cloudReads(header, { method: 'POST', path: '/api/v1/admin/invites', body });
    assert.ok(claims, 'the cloud takes it');
    assert.deepEqual(claims.admin, { id: 'admin-1', email: 'a@b.test' });
    assert.equal(cloudReads(header, { method: 'POST', path: '/api/v1/admin/invites', body: Buffer.from('{}') }), null, 'another body');
    assert.equal(cloudReads(header, { method: 'GET', path: '/api/v1/admin/invites', body }), null, 'another method');
    assert.equal(cloudReads(header, { method: 'POST', path: '/api/v1/admin/hello', body }), null, 'another path');
    assert.equal(cloudReads(header, { method: 'POST', path: '/api/v1/admin/invites', body, publicKey: generateKeyPairSync('ed25519').publicKey }), null, 'another key');
    const again = signCommand(link, { method: 'POST', path: '/api/v1/admin/invites', body, admin: { id: 'admin-1' } });
    assert.notEqual(cloudReads(again, { method: 'POST', path: '/api/v1/admin/invites', body }).nonce, claims.nonce);
  });
});

describe('Commands to the cloud', () => {
  let server: http.Server;
  let answer: (req: http.IncomingMessage, body: Buffer, claims: any) => { status: number; json?: unknown; text?: string };
  const seen: Array<{ method: string; path: string; body: any; claims: any }> = [];

  before(async () => {
    server = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        const body = Buffer.concat(chunks);
        const claims = cloudReads(req.headers['x-admin-command'] as string, { method: req.method!, path: req.url!, body });
        if (!claims) {
          res.writeHead(401, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: { code: 'COMMAND_NOT_SIGNED', message: "The command's signature is wrong." } }));
          return;
        }
        seen.push({ method: req.method!, path: req.url!, body: body.length ? JSON.parse(body.toString()) : null, claims });
        const reply = answer(req, body, claims);
        res.writeHead(reply.status, { 'content-type': reply.text ? 'text/html' : 'application/json' });
        res.end(reply.text ?? JSON.stringify(reply.json));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    process.env.CLOUD_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    process.env.CLOUD_COMMAND_KEY = pemOf(pair.privateKey);
  });

  after(() => {
    delete process.env.CLOUD_URL;
    delete process.env.CLOUD_COMMAND_KEY;
    server.close();
  });

  beforeEach(() => {
    db.reset();
    seen.length = 0;
    answer = () => ({ status: 200, json: { success: true, data: {} } });
  });

  const ok = (data: unknown) => ({ status: 200, json: { success: true, data } });
  const refusal = (status: number, code: string, message: string) => ({ status, json: { success: false, error: { code, message } } });

  test("gives the cloud's data; its refusals of this server never sign the admin out", async () => {
    answer = () => ok({ cloud: true, serverTime: new Date().toISOString(), schema: '052_x.js' });
    const hello = await cloudCommand('GET', '/hello', { admin: { id: 'admin-1', email: 'admin@adurofie.test' } });
    assert.equal(hello.cloud, true);
    assert.equal(seen[0].path, '/api/v1/admin/hello');
    assert.equal(seen[0].claims.admin.email, 'admin@adurofie.test');

    await cloudCommand('GET', '/pharmacies', { admin: { id: 'admin-1' }, query: { adminPharmacyId: 'ph 1', code: null } });
    assert.equal(seen[1].path, '/api/v1/admin/pharmacies?adminPharmacyId=ph+1', 'the query is signed as sent');

    for (const [status, code] of [
      [401, 'COMMAND_TOO_OLD'],
      [503, 'ADMIN_LINK_OFF'],
    ] as const) {
      answer = () => refusal(status, code, 'no');
      await assert.rejects(cloudCommand('GET', '/hello', { admin: { id: 'admin-1' } }), (error: CloudError) => {
        assert.equal(error.status, 502);
        assert.equal(error.code, 'CLOUD_REFUSED');
        assert.match(error.message, new RegExp(code));
        return true;
      });
    }
    answer = () => refusal(409, 'CODE_INVITED', "Another pharmacy's invite has the code");
    await assert.rejects(cloudCommand('POST', '/invites', { admin: { id: 'admin-1' }, body: {} }), { status: 409, code: 'CODE_INVITED' });
    answer = () => ({ status: 200, text: '<html>a login page</html>' });
    await assert.rejects(cloudCommand('GET', '/hello', { admin: { id: 'admin-1' } }), { status: 502, code: 'CLOUD_UNREACHABLE' });
    await assert.rejects(
      cloudCommand('GET', '/hello', { admin: { id: 'admin-1' }, link: cloudLink({ CLOUD_URL: 'http://127.0.0.1:9', CLOUD_COMMAND_KEY: pemOf(pair.privateKey) }) }),
      { status: 502, code: 'CLOUD_UNREACHABLE' }
    );
    await assert.rejects(cloudCommand('GET', '/hello', { admin: { id: 'admin-1' }, link: null }), { status: 503, code: 'CLOUD_NOT_SET_UP' });
  });

  test('the status says whether the cloud takes this server\'s commands', async () => {
    answer = () => ok({ cloud: true, serverTime: new Date().toISOString(), schema: '052_x.js' });
    const up = await call(cloud.getCloudStatus, { user: ADMIN_USER });
    assert.equal(up.status, 200);
    assert.equal(up.body.data.reachable, true);
    assert.ok(Math.abs(up.body.data.clockDifferenceMs) < 5000);
    answer = () => refusal(401, 'COMMAND_NOT_SIGNED', "The command was signed with a key this cloud doesn't have.");
    const refused = await call(cloud.getCloudStatus, { user: ADMIN_USER });
    assert.equal(refused.status, 200);
    assert.equal(refused.body.data.reachable, false);
    assert.equal(refused.body.data.error.code, 'CLOUD_REFUSED');
  });

  test("lists the cloud's pharmacies with the admin platform's pharmacy each one is; suspending is in the audit log", async () => {
    const pharmacy = db.insert('pharmacy', { name: 'Kofi Pharmacy', email: 'kofi@example.com', status: 'ACTIVE' });
    const row = { code: 'kofi', name: 'Kofi Pharmacy', status: 'active', adminPharmacyId: pharmacy.id, pcs: { count: 1, lastSeenAt: null } };
    answer = (req) => (req.url === '/api/v1/admin/pharmacies' ? ok({ pharmacies: [row, { ...row, code: 'old', adminPharmacyId: null }] }) : ok({ pharmacy: { ...row, status: 'suspended' } }));
    const listed = await call(cloud.getCloudPharmacies, { user: ADMIN_USER });
    assert.equal(listed.status, 200);
    assert.equal(listed.body.data.pharmacies[0].adminPharmacy.name, 'Kofi Pharmacy');
    assert.equal(listed.body.data.pharmacies[1].adminPharmacy, null);

    const suspended = await call(cloud.suspendCloudPharmacy, { user: ADMIN_USER, params: { code: 'kofi' } });
    assert.equal(suspended.status, 200);
    assert.equal(seen.at(-1)!.path, '/api/v1/admin/pharmacies/kofi/suspend');
    const [entry] = db.table('auditLog');
    assert.equal(entry.entityType, 'CloudPharmacy');
    assert.equal(entry.entityId, 'kofi');
    assert.equal(entry.action, 'DEACTIVATE');
    assert.equal(entry.adminUserId, 'admin-1');
  });

  test('frees a PC on the cloud, in the audit log; the cloud\'s refusal passes on', async () => {
    answer = () =>
      ok({
        pc: { id: 'pc-1', deviceId: 'device-abc', name: 'FRONT-DESK', branchIds: ['b-1'], revokedAt: '2026-12-10T12:00:00.000Z', revokedBy: 'admin@adurofie.test', stopped: null },
        branches: [{ id: 'b-1', name: 'Takoradi', code: 'TAK' }],
      });
    const freed = await call(cloud.freeCloudPc, { user: ADMIN_USER, params: { code: 'kofi', id: 'pc-1' } });
    assert.equal(freed.status, 200, JSON.stringify(freed.body));
    assert.equal(freed.body.data.pc.revokedBy, 'admin@adurofie.test');
    assert.equal(seen[0].method, 'POST');
    assert.equal(seen[0].path, '/api/v1/admin/pharmacies/kofi/pcs/pc-1/free');
    const [entry] = db.table('auditLog');
    assert.equal(entry.action, 'REVOKE');
    assert.equal(entry.entityType, 'CloudPc');
    assert.equal(entry.entityId, 'pc-1');
    assert.match(entry.description, /FRONT-DESK of kofi.*Takoradi/);

    answer = () => refusal(404, 'PC_NOT_FOUND', 'This pharmacy has no such PC on the cloud.');
    const missing = await call(cloud.freeCloudPc, { user: ADMIN_USER, params: { code: 'kofi', id: 'nothing' } });
    assert.equal(missing.status, 404);
    assert.equal(missing.body.code, 'PC_NOT_FOUND');
    assert.equal(db.table('auditLog').length, 1, 'nothing more in the audit log');
  });

  test("makes an invite for one of the pharmacy's licences whose plan has Cloud Sync; the code is never kept", async () => {
    seedPlan('ENTERPRISE', { cloudSync: true, customers: true });
    seedPlan('GOLD_TIER', { cloudSync: false, customers: true });
    const pharmacy = db.insert('pharmacy', { name: 'Cape Coast Pharmacy', email: 'cape@example.com', status: 'ACTIVE' });
    const other = db.insert('pharmacy', { name: 'Other', email: 'other@example.com', status: 'ACTIVE' });
    const enterprise = seedLicence({ pharmacyId: pharmacy.id, tierCode: 'ENTERPRISE', status: 'ACTIVE' });
    const gold = seedLicence({ pharmacyId: pharmacy.id, tierCode: 'GOLD_TIER', status: 'ACTIVE' });
    const revoked = seedLicence({ pharmacyId: pharmacy.id, tierCode: 'ENTERPRISE', status: 'REVOKED' });
    const theirs = seedLicence({ pharmacyId: other.id, tierCode: 'ENTERPRISE', status: 'ACTIVE' });
    const invite = (licenceId: string) =>
      call(cloud.makeCloudInvite, { user: ADMIN_USER, params: { id: pharmacy.id }, body: { licenceId, pharmacyCode: 'cape-coast', days: 7 } });

    assert.equal((await invite(theirs.id)).body.code, 'LICENCE_NOT_FOUND');
    assert.equal((await invite(revoked.id)).body.code, 'LICENCE_REVOKED');
    assert.equal((await invite(gold.id)).body.code, 'CLOUD_NOT_IN_PLAN');
    assert.equal(seen.length, 0, 'nothing asked of the cloud');

    answer = (req, body) => {
      const sent = JSON.parse(body.toString());
      return { status: 201, json: { success: true, data: { code: 'ABCD-EFGH-JKMN-PQRS', pharmacyCode: sent.pharmacyCode, name: sent.name, expiresAt: '2026-12-17T00:00:00.000Z' } } };
    };
    const made = await invite(enterprise.id);
    assert.equal(made.status, 201, JSON.stringify(made.body));
    assert.equal(made.body.data.code, 'ABCD-EFGH-JKMN-PQRS');
    assert.deepEqual(seen[0].body, { pharmacyCode: 'cape-coast', name: 'Cape Coast Pharmacy', days: 7, adminPharmacyId: pharmacy.id, licenceId: enterprise.id });
    const [entry] = db.table('auditLog');
    assert.equal(entry.entityType, 'CloudInvite');
    assert.equal(entry.action, 'GENERATE');
    assert.ok(!JSON.stringify(entry).includes('ABCD-EFGH'), "the audit log never keeps the code");

    // The cloud's refusal passes on
    answer = () => refusal(409, 'ALREADY_ON_CLOUD', 'This pharmacy is on the cloud already, as cape-coast.');
    const twice = await invite(enterprise.id);
    assert.equal(twice.status, 409);
    assert.equal(twice.body.code, 'ALREADY_ON_CLOUD');
  });

  test("the pharmacy's Cloud section: its licences, and the cloud's answer or why there is none", async () => {
    seedPlan('ENTERPRISE', { cloudSync: true });
    const pharmacy = db.insert('pharmacy', { name: 'Cape Coast Pharmacy', email: 'cape@example.com', status: 'ACTIVE' });
    const licence = seedLicence({ pharmacyId: pharmacy.id, tierCode: 'ENTERPRISE', status: 'ACTIVE' });
    answer = (req) => (req.url!.startsWith('/api/v1/admin/pharmacies') ? ok({ pharmacies: [] }) : ok({ invites: [{ pharmacyCode: 'cape-coast' }] }));
    const section = await call(cloud.getPharmacyCloud, { user: ADMIN_USER, params: { id: pharmacy.id } });
    assert.equal(section.status, 200);
    assert.equal(section.body.data.reachable, true);
    assert.equal(section.body.data.onCloud, null);
    assert.equal(section.body.data.invites.length, 1);
    assert.deepEqual(
      section.body.data.licences.map((row: any) => [row.id, row.includesCloudSync]),
      [[licence.id, true]]
    );
    assert.ok(seen.every((request) => request.path.includes(`adminPharmacyId=${pharmacy.id}`)));

    answer = () => refusal(500, 'INTERNAL_ERROR', 'boom');
    const down = await call(cloud.getPharmacyCloud, { user: ADMIN_USER, params: { id: pharmacy.id } });
    assert.equal(down.status, 200, 'the rest of the page still shows');
    assert.equal(down.body.data.reachable, false);
    assert.equal(down.body.data.licences.length, 1);

    const saved = process.env.CLOUD_URL;
    delete process.env.CLOUD_URL;
    try {
      const unset = await call(cloud.getPharmacyCloud, { user: ADMIN_USER, params: { id: pharmacy.id } });
      assert.equal(unset.body.data.configured, false);
      assert.equal((await call(cloud.getCloudStatus, { user: ADMIN_USER })).body.data.configured, false);
    } finally {
      process.env.CLOUD_URL = saved;
    }
    assert.equal((await call(cloud.getPharmacyCloud, { user: ADMIN_USER, params: { id: 'nobody' } })).status, 404);
  });
});
