/**
 * The cloud's pharmacies on the admin platform (roadmap section 8 in
 * ../nesi-pharma, phase 5 step 2; owner's decisions 2026-12-10). Every answer
 * is read live from the cloud with a signed command (utils/cloudCommands.ts):
 * this platform keeps no copy of the cloud's records. Each change is also in
 * this platform's audit log; never an invite code (it is shown once).
 *
 * Support staff look; Admins make invites and suspend or allow a pharmacy on
 * the cloud (routes/cloud.routes.ts, routes/pharmacy.routes.ts). Suspending
 * a pharmacy here (its licences) doesn't touch the cloud: "Suspend on the
 * cloud" is its own action. Admins also free a PC (phase 5 step 3): its token
 * stops working and its branches have no PC, so a new PC can be set up for
 * each.
 */
import { Request, Response } from 'express';
import { AuditAction } from '@prisma/client';
import prisma from '../lib/prisma';
import { sendSuccess, sendCodedError, sendNotFound } from '../utils/apiResponse';
import { cloudCommand, cloudLink, CloudError, CommandAdmin } from '../utils/cloudCommands';
import { readPlanFeatures } from '../utils/licensePlan';

/* eslint-disable @typescript-eslint/no-explicit-any -- the cloud's answers are JSON passed on */

const adminOf = (req: Request): CommandAdmin => ({ id: req.user!.id, email: req.user!.email });

function failed(res: Response, error: unknown, what: string) {
  if (error instanceof CloudError) return sendCodedError(res, error.status, error.code, error.message);
  console.error(`${what}:`, error);
  return sendCodedError(res, 500, 'SERVER_ERROR', `${what} failed`);
}

// Is the link set up? (A set but unusable setting stops the server at start)
function linkIsSetUp(): boolean {
  try {
    return Boolean(cloudLink());
  } catch {
    return false;
  }
}

async function audit(req: Request, action: AuditAction, entityType: string, entityId: string, description: string, newValue?: Record<string, unknown>) {
  await prisma.auditLog.create({
    data: {
      action,
      entityType,
      entityId,
      adminUserId: req.user?.id,
      description,
      newValue: newValue as any,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    },
  });
}

/** The admin platform's pharmacies by id, for the cloud's rows that name one */
async function adminPharmaciesOf(rows: Array<{ adminPharmacyId: string | null }>) {
  const ids = [...new Set(rows.map((row) => row.adminPharmacyId).filter(Boolean))] as string[];
  if (!ids.length) return new Map<string, any>();
  const found = await prisma.pharmacy.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, status: true } });
  return new Map(found.map((pharmacy) => [pharmacy.id, pharmacy]));
}

/** GET /api/cloud/status: is a cloud set up, and does it take this server's commands? */
export async function getCloudStatus(req: Request, res: Response): Promise<void> {
  if (!linkIsSetUp()) {
    sendSuccess(res, { configured: false, reachable: false });
    return;
  }
  try {
    const hello = await cloudCommand('GET', '/hello', { admin: adminOf(req) });
    sendSuccess(res, {
      configured: true,
      reachable: true,
      address: cloudLink()!.url,
      serverTime: hello.serverTime,
      clockDifferenceMs: Date.parse(hello.serverTime) - Date.now(),
      schema: hello.schema,
    });
  } catch (error) {
    if (!(error instanceof CloudError)) {
      failed(res, error, 'Checking the cloud');
      return;
    }
    sendSuccess(res, { configured: true, reachable: false, address: cloudLink()!.url, error: { code: error.code, message: error.message } });
  }
}

/** GET /api/cloud/pharmacies: every pharmacy on the cloud, with the admin platform's pharmacy it is */
export async function getCloudPharmacies(req: Request, res: Response): Promise<void> {
  try {
    const { pharmacies } = await cloudCommand('GET', '/pharmacies', { admin: adminOf(req) });
    const admins = await adminPharmaciesOf(pharmacies);
    sendSuccess(res, {
      pharmacies: pharmacies.map((row: any) => ({ ...row, adminPharmacy: row.adminPharmacyId ? admins.get(row.adminPharmacyId) || null : null })),
    });
  } catch (error) {
    failed(res, error, "Reading the cloud's pharmacies");
  }
}

/** GET /api/cloud/pharmacies/:code: one pharmacy on the cloud, its PCs and waiting invites */
export async function getCloudPharmacy(req: Request, res: Response): Promise<void> {
  try {
    const answer = await cloudCommand('GET', `/pharmacies/${encodeURIComponent(req.params.code)}`, { admin: adminOf(req) });
    const admins = await adminPharmaciesOf([answer.pharmacy]);
    sendSuccess(res, { ...answer, adminPharmacy: answer.pharmacy.adminPharmacyId ? admins.get(answer.pharmacy.adminPharmacyId) || null : null });
  } catch (error) {
    failed(res, error, 'Reading a pharmacy on the cloud');
  }
}

function setCloudStatus(action: 'suspend' | 'activate') {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      const { pharmacy } = await cloudCommand('POST', `/pharmacies/${encodeURIComponent(req.params.code)}/${action}`, { admin: adminOf(req) });
      await audit(
        req,
        action === 'suspend' ? AuditAction.DEACTIVATE : AuditAction.ACTIVATE,
        'CloudPharmacy',
        pharmacy.code,
        action === 'suspend' ? `Suspended ${pharmacy.name} (${pharmacy.code}) on the cloud` : `Allowed ${pharmacy.name} (${pharmacy.code}) on the cloud again`,
        { status: pharmacy.status }
      );
      sendSuccess(res, { pharmacy }, action === 'suspend' ? 'Suspended on the cloud' : 'Allowed on the cloud again');
    } catch (error) {
      failed(res, error, action === 'suspend' ? 'Suspending on the cloud' : 'Allowing on the cloud');
    }
  };
}

/** POST /api/cloud/pharmacies/:code/suspend: its requests and PCs are refused at once */
export const suspendCloudPharmacy = setCloudStatus('suspend');
/** POST /api/cloud/pharmacies/:code/activate */
export const activateCloudPharmacy = setCloudStatus('activate');

/**
 * POST /api/cloud/pharmacies/:code/pcs/:id/free: the PC's token stops working
 * at once and its branches have no PC (any PC, the main PC too). What it never
 * sent stays on it.
 */
export async function freeCloudPc(req: Request, res: Response): Promise<void> {
  try {
    const code = encodeURIComponent(req.params.code);
    const { pc, branches } = await cloudCommand('POST', `/pharmacies/${code}/pcs/${encodeURIComponent(req.params.id)}/free`, { admin: adminOf(req) });
    const names = branches.map((branch: any) => branch.name || 'a removed branch').join(', ');
    await audit(req, AuditAction.REVOKE, 'CloudPc', pc.id, `Freed the PC ${pc.name || pc.deviceId} of ${req.params.code} on the cloud${names ? ` (${names})` : ''}`, {
      pharmacyCode: req.params.code,
      deviceId: pc.deviceId,
      branches: branches.map((branch: any) => branch.id),
    });
    sendSuccess(res, { pc, branches }, 'The PC is freed');
  } catch (error) {
    failed(res, error, 'Freeing a PC on the cloud');
  }
}

// The pharmacy's licences that can join the cloud: not revoked, and a plan with Cloud Sync
async function licencesFor(pharmacyId: string) {
  const licences = await prisma.license.findMany({
    where: { pharmacyId },
    orderBy: { createdAt: 'desc' },
    select: { id: true, licenseKey: true, tier: true, tierCode: true, status: true, expiresAt: true },
  });
  const answer = [];
  for (const licence of licences) {
    const features = await readPlanFeatures(prisma, licence);
    answer.push({
      id: licence.id,
      licenseKey: licence.licenseKey,
      tierCode: licence.tierCode,
      status: licence.status,
      expiresAt: licence.expiresAt,
      includesCloudSync: features?.cloudSync === true,
    });
  }
  return answer;
}

/**
 * GET /api/pharmacies/:id/cloud: the pharmacy page's Cloud section: whether
 * a cloud is set up, the pharmacy on it (or null), its waiting invites and the
 * licences an invite can be made for. The cloud not answering is said, not
 * an error (the rest of the page still shows).
 */
export async function getPharmacyCloud(req: Request, res: Response): Promise<void> {
  try {
    const pharmacy = await prisma.pharmacy.findUnique({ where: { id: req.params.id }, select: { id: true, name: true } });
    if (!pharmacy) {
      sendNotFound(res, 'Pharmacy');
      return;
    }
    const licences = await licencesFor(pharmacy.id);
    if (!linkIsSetUp()) {
      sendSuccess(res, { configured: false, reachable: false, onCloud: null, invites: [], licences });
      return;
    }
    try {
      const admin = adminOf(req);
      const { pharmacies } = await cloudCommand('GET', '/pharmacies', { admin, query: { adminPharmacyId: pharmacy.id } });
      const { invites } = await cloudCommand('GET', '/invites', { admin, query: { adminPharmacyId: pharmacy.id } });
      sendSuccess(res, { configured: true, reachable: true, onCloud: pharmacies[0] || null, invites, licences });
    } catch (error) {
      if (!(error instanceof CloudError)) throw error;
      sendSuccess(res, { configured: true, reachable: false, error: { code: error.code, message: error.message }, onCloud: null, invites: [], licences });
    }
  } catch (error) {
    failed(res, error, "Reading the pharmacy's cloud");
  }
}

/** GET /api/pharmacies/:id/cloud/codes?code=: a free code from its name, and whether `code` can be used */
export async function getPharmacyCodeCheck(req: Request, res: Response): Promise<void> {
  try {
    const pharmacy = await prisma.pharmacy.findUnique({ where: { id: req.params.id }, select: { id: true, name: true } });
    if (!pharmacy) {
      sendNotFound(res, 'Pharmacy');
      return;
    }
    const code = typeof req.query.code === 'string' ? req.query.code : null;
    const answer = await cloudCommand('GET', '/pharmacy-codes', { admin: adminOf(req), query: { name: pharmacy.name, code, adminPharmacyId: pharmacy.id } });
    sendSuccess(res, answer);
  } catch (error) {
    failed(res, error, 'Checking a pharmacy code');
  }
}

/**
 * POST /api/pharmacies/:id/cloud/invites { licenceId, pharmacyCode, days? }:
 * an invite code for the pharmacy's main PC to join the cloud with that
 * licence. The code is in this answer only; the audit log keeps who made it,
 * for which code and licence, and until when.
 */
export async function makeCloudInvite(req: Request, res: Response): Promise<void> {
  try {
    const pharmacy = await prisma.pharmacy.findUnique({ where: { id: req.params.id }, select: { id: true, name: true } });
    if (!pharmacy) {
      sendNotFound(res, 'Pharmacy');
      return;
    }
    const { licenceId, pharmacyCode, days } = req.body || {};
    const licence = typeof licenceId === 'string' ? await prisma.license.findUnique({ where: { id: licenceId } }) : null;
    if (!licence || licence.pharmacyId !== pharmacy.id) {
      sendCodedError(res, 400, 'LICENCE_NOT_FOUND', "Choose one of this pharmacy's licences");
      return;
    }
    if (licence.status === 'REVOKED') {
      sendCodedError(res, 400, 'LICENCE_REVOKED', 'That licence has been revoked: choose another');
      return;
    }
    const features = await readPlanFeatures(prisma, licence);
    if (features?.cloudSync !== true) {
      sendCodedError(res, 400, 'CLOUD_NOT_IN_PLAN', "That licence's plan doesn't include Cloud Sync: change its plan first, or choose another licence");
      return;
    }
    const made = await cloudCommand('POST', '/invites', {
      admin: adminOf(req),
      body: { pharmacyCode, name: pharmacy.name, days, adminPharmacyId: pharmacy.id, licenceId: licence.id },
    });
    await audit(req, AuditAction.GENERATE, 'CloudInvite', pharmacy.id, `Made a cloud invite for ${pharmacy.name} (${made.pharmacyCode})`, {
      pharmacyCode: made.pharmacyCode,
      licenceId: licence.id,
      expiresAt: made.expiresAt,
    });
    sendSuccess(res, made, 'Invite made: send the code to the pharmacy', 201);
  } catch (error) {
    failed(res, error, 'Making a cloud invite');
  }
}

export default {
  getCloudStatus,
  getCloudPharmacies,
  getCloudPharmacy,
  suspendCloudPharmacy,
  activateCloudPharmacy,
  freeCloudPc,
  getPharmacyCloud,
  getPharmacyCodeCheck,
  makeCloudInvite,
};
