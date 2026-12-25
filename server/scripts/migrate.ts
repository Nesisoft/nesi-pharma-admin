/**
 * Brings the database up to this version: applies the migrations in
 * prisma/migrations it doesn't have yet (npm run db:deploy, in Render's build).
 *
 * Until 2026-12-23 `prisma db push` made the tables, which keeps no record of
 * what was done. Such a database is taken over here once: when it is exactly
 * what prisma/schema.prisma describes, the migrations are marked as applied and
 * nothing in it changes. When all it lacks is what the newest migrations make,
 * the ones before are marked and those are applied. When it differs in any other
 * way, this stops before changing anything. A migration that only corrects rows
 * never ran there (`db push` runs none) and can't be seen in that comparison, so
 * it is applied, not marked.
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

/** The statements that would make the database what prisma/schema.prisma describes; null when they can't be worked out */
function whatIsMissing(): string | null {
  const { status, error, stdout } = spawnSync(
    process.execPath,
    [require.resolve('prisma/build/index.js'), 'migrate', 'diff', '--from-schema-datasource', SCHEMA, '--to-schema-datamodel', SCHEMA, '--script'],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' }
  );
  if (error) throw error;
  return status === 0 ? statements(stdout) : null;
}

/** SQL without its comments and line breaks, to compare */
function statements(sql: string): string {
  return sql.replace(/^--.*$/gm, '').replace(/\s+/g, ' ').trim();
}

/** Does it only change rows, and no table? */
function onlyCorrectsRows(sql: string): boolean {
  return !/^\s*(CREATE|ALTER|DROP)\b/im.test(sql.replace(/^--.*$/gm, ''));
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
    const sqlOf = (name: string) => fs.readFileSync(path.join(ROOT, 'prisma', 'migrations', name, 'migration.sql'), 'utf8');
    const migrations = fs
      .readdirSync(path.join(ROOT, 'prisma', 'migrations'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((name) => !onlyCorrectsRows(sqlOf(name)))
      .sort();
    const missing = whatIsMissing();
    // How many of the migrations it has: all of them, or all but the newest ones
    let has = migrations.length;
    while (has > 0 && statements(migrations.slice(has).map(sqlOf).join('\n')) !== missing) has -= 1;
    if (has === 0) {
      prisma('migrate', 'diff', '--from-schema-datasource', SCHEMA, '--to-schema-datamodel', SCHEMA);
      console.error('The database is not what prisma/schema.prisma describes (above: what differs), so nothing was changed. See README.md, Changing the database.');
      return 1;
    }
    for (const name of migrations.slice(0, has)) {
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
