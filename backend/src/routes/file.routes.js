import { Router } from 'express';
import { authenticate, requireTenant } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import {
  deleteFile,
  downloadFile,
  listFiles,
  listVersions,
  previewFile,
  restoreVersion,
  storageSummary,
  uploadFile,
  uploadVersion,
} from '../controllers/file.controller.js';
import { createShare } from '../controllers/share.controller.js';

const router = Router();

router.use(authenticate);

router.get('/:tenantId/storage', requireTenant, storageSummary);
router.get('/:tenantId/files', requireTenant, listFiles);
router.post('/:tenantId/files', requireTenant, upload.single('file'), uploadFile);
router.get('/:tenantId/files/:fileId/download', requireTenant, downloadFile);
router.get('/:tenantId/files/:fileId/preview', requireTenant, previewFile);
router.delete('/:tenantId/files/:fileId', requireTenant, deleteFile);
router.get('/:tenantId/files/:fileId/versions', requireTenant, listVersions);
router.post('/:tenantId/files/:fileId/versions', requireTenant, upload.single('file'), uploadVersion);
router.post('/:tenantId/files/:fileId/versions/:versionId/restore', requireTenant, restoreVersion);
router.post('/:tenantId/files/:fileId/share', requireTenant, createShare);

export default router;
