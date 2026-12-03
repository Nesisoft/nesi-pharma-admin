import { Router } from 'express';
import featureCategoryController from '../controllers/featureCategory.controller';
import { authenticate, requireSuperAdmin } from '../middleware/auth';

const router = Router();

// All routes require authentication
router.use(authenticate);

// The categories, with how many features use each
router.get('/', featureCategoryController.listFeatureCategories);

// Add a category
router.post('/', requireSuperAdmin, featureCategoryController.createFeatureCategory);

// Change a category's name, description, colour or order (never its key)
router.put('/:id', requireSuperAdmin, featureCategoryController.updateFeatureCategory);

// Delete a category no feature uses
router.delete('/:id', requireSuperAdmin, featureCategoryController.deleteFeatureCategory);

export default router;
