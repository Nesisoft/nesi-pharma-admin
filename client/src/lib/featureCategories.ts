import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';

/**
 * Feature categories (Features > Categories, GET /api/feature-categories): the
 * one list the Features page's filter, its form and Tier Configs use. A
 * feature keeps the category's key.
 */
export interface FeatureCategory {
  id: string;
  key: string;
  name: string;
  description: string | null;
  color: string;
  sortOrder: number;
  // Features in it, archived ones included
  featureCount: number;
}

interface CategoryColor {
  value: string;
  label: string;
  badge: string;
  panel: string;
  swatch: string;
}

// The same values as CATEGORY_COLORS in server/src/utils/featureCategories.ts.
// Whole class names, so Tailwind keeps them.
export const CATEGORY_COLORS: CategoryColor[] = [
  { value: 'gray', label: 'Gray', badge: 'bg-gray-100 text-gray-800', panel: 'bg-gray-50 border-gray-200', swatch: 'bg-gray-400' },
  { value: 'slate', label: 'Slate', badge: 'bg-slate-100 text-slate-800', panel: 'bg-slate-50 border-slate-200', swatch: 'bg-slate-500' },
  { value: 'blue', label: 'Blue', badge: 'bg-blue-100 text-blue-800', panel: 'bg-blue-50 border-blue-200', swatch: 'bg-blue-500' },
  { value: 'indigo', label: 'Indigo', badge: 'bg-indigo-100 text-indigo-800', panel: 'bg-indigo-50 border-indigo-200', swatch: 'bg-indigo-500' },
  { value: 'purple', label: 'Purple', badge: 'bg-purple-100 text-purple-800', panel: 'bg-purple-50 border-purple-200', swatch: 'bg-purple-500' },
  { value: 'pink', label: 'Pink', badge: 'bg-pink-100 text-pink-800', panel: 'bg-pink-50 border-pink-200', swatch: 'bg-pink-500' },
  { value: 'rose', label: 'Rose', badge: 'bg-rose-100 text-rose-800', panel: 'bg-rose-50 border-rose-200', swatch: 'bg-rose-500' },
  { value: 'red', label: 'Red', badge: 'bg-red-100 text-red-800', panel: 'bg-red-50 border-red-200', swatch: 'bg-red-500' },
  { value: 'orange', label: 'Orange', badge: 'bg-orange-100 text-orange-800', panel: 'bg-orange-50 border-orange-200', swatch: 'bg-orange-500' },
  { value: 'yellow', label: 'Yellow', badge: 'bg-yellow-100 text-yellow-800', panel: 'bg-yellow-50 border-yellow-200', swatch: 'bg-yellow-400' },
  { value: 'green', label: 'Green', badge: 'bg-green-100 text-green-800', panel: 'bg-green-50 border-green-200', swatch: 'bg-green-500' },
  { value: 'teal', label: 'Teal', badge: 'bg-teal-100 text-teal-800', panel: 'bg-teal-50 border-teal-200', swatch: 'bg-teal-500' },
];

export const colorOf = (color: string | undefined): CategoryColor =>
  CATEGORY_COLORS.find((c) => c.value === color) ?? CATEGORY_COLORS[0];

export const FEATURE_CATEGORIES_KEY = ['feature-categories'];

/** The categories in display order (empty while loading or if the server can't answer) */
export function useFeatureCategories() {
  return useQuery<FeatureCategory[]>({
    queryKey: FEATURE_CATEGORIES_KEY,
    queryFn: async () => {
      const response = await api.get('/feature-categories');
      return response.data.data;
    },
  });
}

/** key -> category, for showing a feature's category by name */
export const categoriesByKey = (categories: FeatureCategory[] | undefined) =>
  new Map((categories || []).map((category) => [category.key, category]));
