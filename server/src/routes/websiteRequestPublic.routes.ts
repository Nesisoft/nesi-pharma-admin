import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import websiteRequestController from '../controllers/websiteRequest.controller';

const router = Router();

// Per address, beside the public limit in app.ts. A phone network puts many
// people behind one address, so it stops a program, not a town.
const formLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  message: {
    success: false,
    error: 'Too many forms were sent from your connection. Please try again in an hour.',
    code: 'RATE_LIMITED',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// The website's forms (client/src/landing)
router.post('/', formLimiter, websiteRequestController.createWebsiteRequest);

export default router;
