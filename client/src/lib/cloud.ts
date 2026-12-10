/**
 * The cloud's pharmacies (phase 5 step 2): read live from the cloud through
 * this platform's server (/api/cloud, /api/pharmacies/:id/cloud), which signs
 * each command. Support staff look; admins make invites and suspend or allow
 * a pharmacy on the cloud.
 */
import { formatDistanceToNow } from 'date-fns';

export interface CloudPharmacy {
  code: string;
  name: string;
  status: 'active' | 'suspended';
  adminPharmacyId: string | null;
  licenceId: string | null;
  createdAt: string;
  update: { ok: boolean; at: string; error: { code: string; message: string } | null } | null;
  pcs: { count: number; lastSeenAt: string | null };
  adminPharmacy?: { id: string; name: string; status: string } | null;
}

export interface CloudInvite {
  pharmacyCode: string;
  name: string | null;
  createdAt: string;
  expiresAt: string;
  madeBy: string | null;
  licenceId: string | null;
}

export interface CloudPc {
  id: string;
  deviceId: string;
  name: string | null;
  branches: Array<{ id: string; name: string | null; code: string | null }>;
  createdAt: string;
  lastSeenAt: string | null;
  revokedAt: string | null;
}

export interface CloudProblem {
  code: string;
  message: string;
}

/** Who may make invites and suspend on the cloud (the server checks it too) */
export const canActOnCloud = (role?: string) => role === 'ADMIN' || role === 'SUPER_ADMIN';

export const seenText = (at: string | null) => (at ? `${formatDistanceToNow(new Date(at))} ago` : 'Not yet');

export const NOT_SET_UP =
  "No cloud is set up yet. Once it is hosted, this platform's server needs CLOUD_URL and CLOUD_COMMAND_KEY (npm run cloud:keygen).";
