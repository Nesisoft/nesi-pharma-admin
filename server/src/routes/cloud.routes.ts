import { Router } from 'express';
import cloudController from '../controllers/cloud.controller';
import { authenticate, requireSupport, requireAdmin } from '../middleware/auth';

// The cloud's pharmacies (phase 5 steps 2 and 3): support staff look, admins act.
// A pharmacy's own Cloud section is under /pharmacies/:id/cloud.
const router = Router();

router.use(authenticate);

router.get('/status', requireSupport, cloudController.getCloudStatus);
router.get('/pharmacies', requireSupport, cloudController.getCloudPharmacies);
router.get('/pharmacies/:code', requireSupport, cloudController.getCloudPharmacy);
router.post('/pharmacies/:code/suspend', requireAdmin, cloudController.suspendCloudPharmacy);
router.post('/pharmacies/:code/activate', requireAdmin, cloudController.activateCloudPharmacy);
router.post('/pharmacies/:code/pcs/:id/free', requireAdmin, cloudController.freeCloudPc);

export default router;
