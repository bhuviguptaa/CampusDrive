import { Router } from 'express';
import { downloadSharedFile, getSharedFile } from '../controllers/share.controller.js';

const router = Router();

router.get('/:token', getSharedFile);
router.get('/:token/download', downloadSharedFile);

export default router;
