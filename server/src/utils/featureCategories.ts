/**
 * Feature categories (Features > Categories): the rules, with no database
 * access, so prisma/seed.ts can use them too (ensureFeatureCategories.ts reads
 * and fills the list). A feature keeps its category's key; installed desktop
 * apps group the plan comparison by it (with their own names for the built-in
 * keys below) and the landing page lists `support` features apart, so a key
 * never changes once created.
 */

// Colours the admin pages can show (client/src/lib/featureCategories.ts has the classes)
export const CATEGORY_COLORS = [
  'gray', 'slate', 'blue', 'indigo', 'purple', 'pink', 'rose', 'red', 'orange', 'yellow', 'green', 'teal',
] as const;

export const KEY_PATTERN = /^[a-z][a-z0-9_-]{0,39}$/;
export const NAME_MAX = 60;
export const DESCRIPTION_MAX = 200;
export const SORT_ORDER_MAX = 9999;

export interface CategoryDefaults {
  key: string;
  name: string;
  color: string;
  sortOrder: number;
}

// The categories the features were seeded with, named as the desktop app names them
export const BUILT_IN_CATEGORIES: CategoryDefaults[] = [
  { key: 'pharmacy', name: 'Pharmacy', color: 'teal', sortOrder: 1 },
  { key: 'sales', name: 'Sales & POS', color: 'green', sortOrder: 2 },
  { key: 'inventory', name: 'Inventory & purchasing', color: 'yellow', sortOrder: 3 },
  { key: 'reporting', name: 'Reports & analytics', color: 'purple', sortOrder: 4 },
  { key: 'system', name: 'Security & system', color: 'slate', sortOrder: 5 },
  { key: 'enterprise', name: 'Multi-branch & integrations', color: 'indigo', sortOrder: 6 },
  { key: 'support', name: 'Support', color: 'rose', sortOrder: 7 },
  { key: 'general', name: 'General', color: 'gray', sortOrder: 8 },
];

/** Spaces become _, lowercased; KEY_PATTERN decides whether it is a key */
export const normalizeCategoryKey = (value: unknown) =>
  typeof value === 'string' ? value.trim().toLowerCase().replace(/\s+/g, '_') : '';

/** "point_of-sale" -> "Point Of Sale": the name of a category found only on features */
export const titleCaseKey = (key: string) =>
  key.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
