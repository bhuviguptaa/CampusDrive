import { Router } from 'express';
import { authenticate, requireOwner, requireTenant } from '../middleware/auth.js';
import {
  acceptInvitation,
  createInvitation,
  createTenant,
  getTenant,
  listInvitations,
  listMembers,
  listTenants,
} from '../controllers/tenant.controller.js';

const router = Router();

router.use(authenticate);
router.get('/', listTenants);
router.post('/', createTenant);
router.post('/accept-invitation', acceptInvitation);
router.get('/:tenantId', requireTenant, getTenant);
router.get('/:tenantId/members', requireTenant, listMembers);
router.get('/:tenantId/invitations', requireTenant, requireOwner, listInvitations);
router.post('/:tenantId/invitations', requireTenant, requireOwner, createInvitation);

export default router;
