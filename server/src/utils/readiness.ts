import prisma from '../lib/prisma';

/**
 * Can the server do its work? It answers for its database too, for a monitor
 * that emails when it can't. Render's own check stays on /api/health: a
 * restart doesn't bring a database back.
 */
export async function databaseAnswers(timeoutMs = 5000): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`No answer in ${timeoutMs} ms`)), timeoutMs);
      }),
    ]);
    return true;
  } catch (error) {
    console.error('The database does not answer:', (error as Error).message);
    return false;
  } finally {
    clearTimeout(timer);
  }
}
