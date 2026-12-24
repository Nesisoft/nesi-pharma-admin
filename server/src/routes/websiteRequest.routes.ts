import { Router } from 'express';
import websiteRequestController from '../controllers/websiteRequest.controller';
import { authenticate, requireAdmin, requireSupport } from '../middleware/auth';

const router = Router();

// All routes require authentication. Support answers requests too, so it can
// change their status and notes; only admins delete one.
router.use(authenticate);

router.get('/', requireSupport, websiteRequestController.getWebsiteRequests);
router.get('/new-count', requireSupport, websiteRequestController.countNewWebsiteRequests);
router.get('/:id', requireSupport, websiteRequestController.getWebsiteRequest);
router.put('/:id', requireSupport, websiteRequestController.updateWebsiteRequest);
router.delete('/:id', requireAdmin, websiteRequestController.deleteWebsiteRequest);

export default router;
