/**
 * The cloud's pharmacies (phase 5 steps 2 and 3): read live from the cloud
 * through this platform's server (/api/cloud, /api/pharmacies/:id/cloud),
 * which signs each command. Support staff look; admins make invites, suspend
 * or allow a pharmacy on the cloud, and free a PC.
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
  pcs: { count: number; stopped?: number; lastSeenAt: string | null };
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
  // Who freed it (null: a new join of that PC replaced the token)
  revokedBy?: string | null;
  // Why it stopped syncing, as it last said
  stopped?: { code: string; at: string | null } | null;
}

export interface CloudProblem {
  code: string;
  message: string;
}

/** Who may make invites and suspend on the cloud (the server checks it too) */
export const canActOnCloud = (role?: string) => role === 'ADMIN' || role === 'SUPER_ADMIN';

export const seenText = (at: string | null) => (at ? `${formatDistanceToNow(new Date(at))} ago` : 'Not yet');

const STOPPED_REASONS: Record<string, string> = {
  DATA_RESTORED: 'restored from a backup',
};

/** A PC's state: syncing, stopped (and why), freed or replaced */
export function pcState(pc: CloudPc): { text: string; tone: 'ok' | 'problem' | 'off' } {
  if (pc.revokedAt) return { text: pc.revokedBy ? `Freed by ${pc.revokedBy}` : 'Replaced by a new join', tone: 'off' };
  if (pc.stopped) return { text: `Stopped: ${STOPPED_REASONS[pc.stopped.code] || pc.stopped.code}`, tone: 'problem' };
  return { text: 'Syncing', tone: 'ok' };
}

/** A PC's branches, as one line */
export const branchesText = (pc: CloudPc) =>
  pc.branches.map((branch) => (branch.name ? `${branch.name}${branch.code ? ` (${branch.code})` : ''}` : 'A removed branch')).join(', ');

export const NOT_SET_UP =
  "No cloud is set up yet. Once it is hosted, this platform's server needs CLOUD_URL and CLOUD_COMMAND_KEY (npm run cloud:keygen).";
