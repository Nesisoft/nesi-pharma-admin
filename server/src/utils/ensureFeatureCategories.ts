import prisma from '../lib/prisma';
import { BUILT_IN_CATEGORIES, CategoryDefaults, titleCaseKey } from './featureCategories';

/**
 * Makes sure every category a feature uses is in the list. The first time
 * (no categories yet, as on a database from before the list) it adds the
 * built-in ones too. Safe to run side by side: a key added meanwhile is skipped.
 */
export async function ensureFeatureCategories(): Promise<void> {
  const [existing, used] = await Promise.all([
    prisma.featureCategory.findMany({ select: { key: true, sortOrder: true } }),
    prisma.feature.findMany({ select: { category: true } }),
  ]);
  const have = new Set(existing.map((category) => category.key));
  const missing = new Map<string, CategoryDefaults>();
  if (existing.length === 0) {
    for (const category of BUILT_IN_CATEGORIES) missing.set(category.key, category);
  }
  let next = Math.max(0, ...existing.map((c) => c.sortOrder), ...[...missing.values()].map((c) => c.sortOrder)) + 1;
  for (const { category } of used) {
    if (!category || have.has(category) || missing.has(category)) continue;
    const builtIn = BUILT_IN_CATEGORIES.find((c) => c.key === category);
    missing.set(category, builtIn ?? { key: category, name: titleCaseKey(category), color: 'gray', sortOrder: next++ });
  }
  if (missing.size > 0) {
    await prisma.featureCategory.createMany({ data: [...missing.values()], skipDuplicates: true });
  }
}

/** Null when `key` is a category in the list, else the message to show */
export async function categoryProblem(key: unknown): Promise<string | null> {
  if (typeof key !== 'string' || !key) return 'Choose a category';
  await ensureFeatureCategories();
  const found = await prisma.featureCategory.findUnique({ where: { key } });
  return found ? null : 'Choose a category from the list (Features > Categories)';
}
