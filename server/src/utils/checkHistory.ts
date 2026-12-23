import prisma from '../lib/prisma';

/**
 * Every licence check of every pharmacy adds a row to license_verifications.
 * Rows older than a year go: at the start and once a day.
 */
const KEEP_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

export async function removeOldChecks(now = new Date()): Promise<number> {
  const { count } = await prisma.licenseVerification.deleteMany({
    where: { verifiedAt: { lt: new Date(now.getTime() - KEEP_DAYS * DAY_MS) } },
  });
  return count;
}

export function startCheckHistoryCleanup(everyMs = DAY_MS): () => void {
  const run = async () => {
    try {
      const count = await removeOldChecks();
      if (count) console.log(`Removed ${count} licence checks older than a year`);
    } catch (error) {
      console.error('Could not remove old licence checks:', (error as Error).message);
    }
  };
  void run();
  const timer = setInterval(run, everyMs);
  timer.unref();
  return () => clearInterval(timer);
}
