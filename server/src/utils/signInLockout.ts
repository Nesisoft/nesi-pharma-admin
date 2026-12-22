import prisma from '../lib/prisma';

/**
 * Sign-in lockout for admin users, the same rule as the desktop app's
 * (nesi-pharma backend/src/services/signInLockout.js): 5 wrong passwords in a
 * row lock the account for 5 minutes, then 10, 20, 40 and at most 60 minutes
 * for each further 5. The count is on the admin user's row, so it doesn't
 * depend on the caller's address or on this process staying up. A good sign-in,
 * a password change or a reset by a super admin clears it.
 *
 * While an account is locked even the right password is refused, otherwise the
 * lock would let the guessing go on.
 */
export const FAILURES_BEFORE_LOCK = 5;
export const FIRST_LOCK_MINUTES = 5;
export const MAX_LOCK_MINUTES = 60;

// As for licences: Prisma's defaults are too short for a cold start
const ATTEMPT_TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 } as const;

/** Minutes an account is locked for after this many wrong passwords in a row: 0 except at each 5th */
export function lockMinutesAfter(failures: number): number {
  if (failures < FAILURES_BEFORE_LOCK || failures % FAILURES_BEFORE_LOCK !== 0) return 0;
  const locks = failures / FAILURES_BEFORE_LOCK;
  return Math.min(MAX_LOCK_MINUTES, FIRST_LOCK_MINUTES * 2 ** (locks - 1));
}

/** Whole minutes (rounded up) until the lock ends; 0 when there is none */
export function minutesLocked(lockedUntil: Date | null, at = Date.now()): number {
  if (!lockedUntil || lockedUntil.getTime() <= at) return 0;
  return Math.ceil((lockedUntil.getTime() - at) / 60_000);
}

export function lockedMessage(minutes: number): string {
  return `Too many wrong passwords. Try again in ${minutes === 1 ? '1 minute' : `${minutes} minutes`}.`;
}

export interface PasswordAttempt {
  /** Minutes left on a lock that was already there: don't check the password */
  lockedFor: number;
  /** Wrong passwords in a row, if this one turns out wrong too */
  failures: number;
  /** Minutes the account is locked for, if this one turns out wrong */
  locksFor: number;
}

/**
 * Count a password attempt BEFORE checking the password, with the user's row
 * locked: tries sent at the same moment are counted one after the other, so
 * they can't all slip in ahead of the lock. When the password turns out right,
 * write CLEAR_LOCKOUT.
 */
export function countPasswordAttempt(userId: string): Promise<PasswordAttempt> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "admin_users" WHERE "id" = ${userId} FOR UPDATE`;
    const user = await tx.adminUser.findUniqueOrThrow({
      where: { id: userId },
      select: { failedSignIns: true, lockedUntil: true },
    });

    const lockedFor = minutesLocked(user.lockedUntil);
    if (lockedFor > 0) return { lockedFor, failures: user.failedSignIns, locksFor: 0 };

    const failures = user.failedSignIns + 1;
    const locksFor = lockMinutesAfter(failures);
    await tx.adminUser.update({
      where: { id: userId },
      data: {
        failedSignIns: failures,
        ...(locksFor > 0 && { lockedUntil: new Date(Date.now() + locksFor * 60_000) }),
      },
    });
    return { lockedFor: 0, failures, locksFor };
  }, ATTEMPT_TX_OPTIONS);
}

/** What a right password or a reset writes: a fresh count, no lock */
export const CLEAR_LOCKOUT = { failedSignIns: 0, lockedUntil: null } as const;
