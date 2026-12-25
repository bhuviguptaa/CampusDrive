import { Router } from 'express';
import { authenticate, requireTenant } from '../middleware/auth.js';
import { listActivity } from '../controllers/activity.controller.js';

const router = Router();

router.get('/:tenantId/activity', authenticate, requireTenant, listActivity);

export default router;
