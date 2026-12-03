import { Request, Response } from 'express';
import prisma from '../lib/prisma';
import { sendSuccess, sendError } from '../utils/apiResponse';
import {
  CATEGORY_COLORS,
  DESCRIPTION_MAX,
  KEY_PATTERN,
  NAME_MAX,
  SORT_ORDER_MAX,
  normalizeCategoryKey,
} from '../utils/featureCategories';
import { ensureFeatureCategories } from '../utils/ensureFeatureCategories';

const KEY_RULE = 'The key must start with a letter and use only lowercase letters, numbers, - and _ (at most 40 characters)';
const DUPLICATE_KEY = 'A category with this key already exists';

const isUniqueViolation = (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { code?: string }).code === 'P2002';

/** The editable fields of a request, checked; `problem` when one is wrong */
function readFields(body: Record<string, unknown>, creating: boolean) {
  const fields: { name?: string; description?: string | null; color?: string; sortOrder?: number } = {};
  if (body.name !== undefined || creating) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) return { problem: 'Name is required' };
    if (name.length > NAME_MAX) return { problem: `The name can have at most ${NAME_MAX} characters` };
    fields.name = name;
  }
  if (body.description !== undefined) {
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (description.length > DESCRIPTION_MAX) {
      return { problem: `The description can have at most ${DESCRIPTION_MAX} characters` };
    }
    fields.description = description || null;
  }
  if (body.color !== undefined) {
    if (!(CATEGORY_COLORS as readonly unknown[]).includes(body.color)) return { problem: 'Choose a colour from the list' };
    fields.color = body.color as string;
  }
  if (body.sortOrder !== undefined && body.sortOrder !== null && body.sortOrder !== '') {
    const sortOrder = Number(body.sortOrder);
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > SORT_ORDER_MAX) {
      return { problem: `The order must be a whole number from 0 to ${SORT_ORDER_MAX}` };
    }
    fields.sortOrder = sortOrder;
  }
  return { fields };
}

/**
 * The categories in display order, each with how many features use it
 * (archived ones included)
 */
export async function listFeatureCategories(_req: Request, res: Response): Promise<void> {
  try {
    await ensureFeatureCategories();
    const [categories, usage] = await Promise.all([
      prisma.featureCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
      prisma.feature.groupBy({ by: ['category'], _count: { _all: true } }),
    ]);
    const counts = new Map(usage.map((row) => [row.category, row._count._all]));
    sendSuccess(res, categories.map((category) => ({ ...category, featureCount: counts.get(category.key) ?? 0 })));
  } catch (error) {
    console.error('Get feature categories error:', error);
    sendError(res, 'Failed to fetch feature categories', 500);
  }
}

export async function createFeatureCategory(req: Request, res: Response): Promise<void> {
  try {
    const key = normalizeCategoryKey(req.body.key);
    if (!KEY_PATTERN.test(key)) {
      sendError(res, KEY_RULE, 400);
      return;
    }
    const { fields, problem } = readFields(req.body, true);
    if (problem || !fields) {
      sendError(res, problem || 'Name is required', 400);
      return;
    }

    await ensureFeatureCategories();
    if (await prisma.featureCategory.findUnique({ where: { key } })) {
      sendError(res, DUPLICATE_KEY, 400);
      return;
    }
    let { sortOrder } = fields;
    if (sortOrder === undefined) {
      const last = await prisma.featureCategory.findFirst({ orderBy: { sortOrder: 'desc' }, select: { sortOrder: true } });
      sortOrder = Math.min((last?.sortOrder ?? 0) + 1, SORT_ORDER_MAX);
    }

    const category = await prisma.featureCategory.create({
      data: { key, name: fields.name!, description: fields.description ?? null, color: fields.color ?? 'gray', sortOrder },
    });
    sendSuccess(res, { ...category, featureCount: 0 }, 'Category created successfully', 201);
  } catch (error) {
    if (isUniqueViolation(error)) {
      sendError(res, DUPLICATE_KEY, 400);
      return;
    }
    console.error('Create feature category error:', error);
    sendError(res, 'Failed to create the category', 500);
  }
}

export async function updateFeatureCategory(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const existing = await prisma.featureCategory.findUnique({ where: { id } });
    if (!existing) {
      sendError(res, 'Category not found', 404);
      return;
    }
    if (req.body.key !== undefined && normalizeCategoryKey(req.body.key) !== existing.key) {
      sendError(
        res,
        "A category's key can't be changed: features and installed apps use it. Add a new category and move the features to it instead.",
        400
      );
      return;
    }
    const { fields, problem } = readFields(req.body, false);
    if (problem || !fields) {
      sendError(res, problem || 'Nothing to change', 400);
      return;
    }

    const category = await prisma.featureCategory.update({ where: { id }, data: fields });
    const featureCount = await prisma.feature.count({ where: { category: category.key } });
    sendSuccess(res, { ...category, featureCount }, 'Category updated successfully');
  } catch (error) {
    console.error('Update feature category error:', error);
    sendError(res, 'Failed to update the category', 500);
  }
}

/** Only a category no feature uses (archived ones included) can be deleted */
export async function deleteFeatureCategory(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const existing = await prisma.featureCategory.findUnique({ where: { id } });
    if (!existing) {
      sendError(res, 'Category not found', 404);
      return;
    }
    const featureCount = await prisma.feature.count({ where: { category: existing.key } });
    if (featureCount > 0) {
      sendError(
        res,
        `${featureCount} ${featureCount === 1 ? 'feature uses' : 'features use'} this category (archived ones count too). Move ${featureCount === 1 ? 'it' : 'them'} to another category first.`,
        409
      );
      return;
    }

    await prisma.featureCategory.delete({ where: { id } });
    sendSuccess(res, null, 'Category deleted');
  } catch (error) {
    console.error('Delete feature category error:', error);
    sendError(res, 'Failed to delete the category', 500);
  }
}

export default {
  listFeatureCategories,
  createFeatureCategory,
  updateFeatureCategory,
  deleteFeatureCategory,
};
