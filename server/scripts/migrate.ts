/**
 * Brings the database up to this version: applies the migrations in
 * prisma/migrations it doesn't have yet (npm run db:deploy, in Render's build).
 *
 * Until 2026-12-23 `prisma db push` made the tables, which keeps no record of
 * what was done. Such a database is taken over here once: when it is exactly
 * what prisma/schema.prisma describes, the migrations are marked as applied and
 * nothing in it changes. When it isn't, this stops before changing anything.
 *
 * A failure fails the build, so the version before goes on running.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';

const ROOT = path.join(__dirname, '..');
const SCHEMA = path.join('prisma', 'schema.prisma');

// The database's address stays in DATABASE_URL, never on a command line
function prisma(...args: string[]): number {
  const { status, error } = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), ...args], { cwd: ROOT, stdio: 'inherit' });
  if (error) throw error;
  return status ?? 1;
}

async function existingTables(): Promise<{ recorded: boolean; made: boolean }> {
  const client = new PrismaClient();
  try {
    const [answer] = await client.$queryRaw<{ recorded: boolean; made: boolean }[]>`
      SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS recorded,
             to_regclass('public.licenses') IS NOT NULL AS made`;
    return answer;
  } finally {
    await client.$disconnect();
  }
}

async function main(): Promise<number> {
  const { recorded, made } = await existingTables();
  if (made && !recorded) {
    console.log('This database was made without migrations: comparing it with prisma/schema.prisma.');
    const compared = prisma('migrate', 'diff', '--from-schema-datasource', SCHEMA, '--to-schema-datamodel', SCHEMA, '--exit-code');
    if (compared !== 0) {
      console.error('The database is not what prisma/schema.prisma describes (above: what differs), so nothing was changed. See README.md, Changing the database.');
      return 1;
    }
    const migrations = fs
      .readdirSync(path.join(ROOT, 'prisma', 'migrations'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    for (const name of migrations) {
      const marked = prisma('migrate', 'resolve', '--applied', name, '--schema', SCHEMA);
      if (marked !== 0) return marked;
    }
  }
  return prisma('migrate', 'deploy', '--schema', SCHEMA);
}

main()
  .then((status) => process.exit(status))
  .catch((error) => {
    console.error('The database could not be brought up to date:', error);
    process.exit(1);
  });
