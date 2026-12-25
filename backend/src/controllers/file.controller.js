import { env } from '../config/env.js';
import { supabase } from '../config/supabase.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sha256 } from '../utils/hash.js';
import { validateFile } from '../utils/validation.js';
import {
  buildStoragePath,
  downloadObject,
  removeObjects,
  uploadObject,
} from '../services/storage.service.js';
import { logActivity } from '../services/activity.service.js';

const listFilesQuery = (tenantId) => supabase
  .from('files')
  .select('id,name,mime_type,size_bytes,sha256,current_version,created_at,updated_at,owner_id')
  .eq('tenant_id', tenantId)
  .order('updated_at', { ascending: false });

const findTenantFile = async (tenantId, fileId) => {
  const { data, error } = await supabase
    .from('files')
    .select('*')
    .eq('id', fileId)
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw ApiError.notFound('File not found in this workspace');
  return data;
};

const mapRpcError = (error) => {
  const message = error?.message || '';
  if (message.includes('QUOTA_EXCEEDED')) return new ApiError(413, 'This upload would exceed the 15 MB workspace quota');
  if (message.includes('FILE_NOT_FOUND')) return ApiError.notFound('File not found');
  if (message.includes('VERSION_NOT_FOUND')) return ApiError.notFound('Version not found');
  if (message.includes('FORBIDDEN')) return ApiError.forbidden();
  if (message.includes('TENANT_NOT_FOUND')) return ApiError.notFound('Workspace not found');
  return error;
};

const uploadToStorageIfNeeded = async (tenantId, file, sha, existingObject) => {
  if (existingObject) {
    return { uploadedPath: null, storagePath: existingObject.storage_path, deduplicated: true };
  }
  const path = buildStoragePath(tenantId, file.originalname);
  await uploadObject(file.buffer, path, file.mimetype);
  return { uploadedPath: path, storagePath: path, deduplicated: false };
};

export const listFiles = asyncHandler(async (req, res) => {
  const { data, error } = await listFilesQuery(req.tenant.id);
  if (error) throw error;
  res.json({ files: data || [] });
});

export const uploadFile = asyncHandler(async (req, res) => {
  const check = validateFile(req.file);
  if (!check.ok) throw ApiError.badRequest(check.message);

  const file = req.file;
  const tenantId = req.tenant.id;
  const digest = sha256(file.buffer);

  const { data: existingObject, error: lookupError } = await supabase
    .from('storage_objects')
    .select('id,storage_path,size_bytes')
    .eq('tenant_id', tenantId)
    .eq('sha256', digest)
    .eq('size_bytes', file.size)
    .maybeSingle();
  if (lookupError) throw lookupError;

  const uploadInfo = await uploadToStorageIfNeeded(tenantId, file, digest, existingObject);

  const { data: result, error } = await supabase.rpc('register_file', {
    p_tenant_id: tenantId,
    p_user_id: req.user.id,
    p_name: file.originalname,
    p_mime: check.mime,
    p_size: file.size,
    p_sha256: digest,
    p_storage_path: uploadInfo.storagePath,
  });

  if (error) {
    if (uploadInfo.uploadedPath) await removeObjects([uploadInfo.uploadedPath]);
    throw mapRpcError(error);
  }

  if (uploadInfo.uploadedPath && result.storage_path !== uploadInfo.uploadedPath) {
    await removeObjects([uploadInfo.uploadedPath]);
  }

  await logActivity({
    tenantId,
    userId: req.user.id,
    fileId: result.file.id,
    action: 'upload',
    fileName: file.originalname,
    metadata: { size: file.size, deduplicated: result.deduplicated },
  });

  res.status(201).json({
    file: result.file,
    version: result.version,
    deduplicated: result.deduplicated,
  });
});

export const uploadVersion = asyncHandler(async (req, res) => {
  const check = validateFile(req.file);
  if (!check.ok) throw ApiError.badRequest(check.message);

  const tenantId = req.tenant.id;
  const fileId = req.params.fileId;
  const existingFile = await findTenantFile(tenantId, fileId);
  const file = req.file;
  const digest = sha256(file.buffer);

  const { data: existingObject, error: lookupError } = await supabase
    .from('storage_objects')
    .select('id,storage_path,size_bytes')
    .eq('tenant_id', tenantId)
    .eq('sha256', digest)
    .eq('size_bytes', file.size)
    .maybeSingle();
  if (lookupError) throw lookupError;

  const uploadInfo = await uploadToStorageIfNeeded(tenantId, file, digest, existingObject);

  const { data: result, error } = await supabase.rpc('register_version', {
    p_tenant_id: tenantId,
    p_user_id: req.user.id,
    p_file_id: fileId,
    p_mime: check.mime,
    p_size: file.size,
    p_sha256: digest,
    p_storage_path: uploadInfo.storagePath,
  });

  if (error) {
    if (uploadInfo.uploadedPath) await removeObjects([uploadInfo.uploadedPath]);
    throw mapRpcError(error);
  }

  if (uploadInfo.uploadedPath && result.storage_path !== uploadInfo.uploadedPath) {
    await removeObjects([uploadInfo.uploadedPath]);
  }
  await removeObjects(result.removed_paths || []);

  await logActivity({
    tenantId,
    userId: req.user.id,
    fileId,
    action: 'version_upload',
    fileName: existingFile.name,
    metadata: { size: file.size, version: result.version.version_number, deduplicated: result.deduplicated },
  });

  res.status(201).json({
    version: result.version,
    deduplicated: result.deduplicated,
  });
});

export const downloadFile = asyncHandler(async (req, res) => {
  const file = await findTenantFile(req.tenant.id, req.params.fileId);
  const buffer = await downloadObject(file.storage_path);

  await logActivity({
    tenantId: req.tenant.id,
    userId: req.user.id,
    fileId: file.id,
    action: 'download',
    fileName: file.name,
    metadata: { version: file.current_version, size: file.size_bytes },
  });

  res.setHeader('Content-Type', file.mime_type);
  res.setHeader('Content-Length', buffer.length);
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`);
  res.send(buffer);
});

export const previewFile = asyncHandler(async (req, res) => {
  const file = await findTenantFile(req.tenant.id, req.params.fileId);
  const previewable = ['application/pdf', 'image/png', 'image/jpeg'];
  if (!previewable.includes(file.mime_type)) {
    throw ApiError.badRequest('Preview is only available for PDF, PNG and JPG files');
  }

  const buffer = await downloadObject(file.storage_path);
  res.setHeader('Content-Type', file.mime_type);
  res.setHeader('Content-Length', buffer.length);
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`);
  res.send(buffer);
});

export const listVersions = asyncHandler(async (req, res) => {
  const file = await findTenantFile(req.tenant.id, req.params.fileId);
  const { data, error } = await supabase
    .from('file_versions')
    .select('id,version_number,mime_type,size_bytes,sha256,created_by,created_at')
    .eq('file_id', file.id)
    .eq('tenant_id', req.tenant.id)
    .order('version_number', { ascending: false });

  if (error) throw error;

  res.json({
    file: { id: file.id, name: file.name, currentVersion: file.current_version },
    versions: (data || []).map((version) => ({
      ...version,
      isCurrent: version.version_number === file.current_version,
    })),
  });
});

export const restoreVersion = asyncHandler(async (req, res) => {
  const file = await findTenantFile(req.tenant.id, req.params.fileId);

  const { data: result, error } = await supabase.rpc('restore_version', {
    p_tenant_id: req.tenant.id,
    p_user_id: req.user.id,
    p_file_id: file.id,
    p_version_id: req.params.versionId,
  });

  if (error) throw mapRpcError(error);

  await removeObjects(result.removed_paths || []);
  await logActivity({
    tenantId: req.tenant.id,
    userId: req.user.id,
    fileId: file.id,
    action: 'restore',
    fileName: file.name,
    metadata: { restoredVersionId: req.params.versionId, newVersion: result.version.version_number },
  });

  res.json({ version: result.version });
});

export const deleteFile = asyncHandler(async (req, res) => {
  const file = await findTenantFile(req.tenant.id, req.params.fileId);

  const { data: result, error } = await supabase.rpc('delete_file', {
    p_tenant_id: req.tenant.id,
    p_file_id: file.id,
  });
  if (error) throw mapRpcError(error);

  await removeObjects(result.removed_paths || []);
  await logActivity({
    tenantId: req.tenant.id,
    userId: req.user.id,
    action: 'delete',
    fileName: file.name,
    metadata: { size: file.size_bytes, versions: file.current_version },
  });

  res.json({ message: 'File deleted' });
});

export const storageSummary = asyncHandler(async (req, res) => {
  const { data: tenant, error: tenantError } = await supabase
    .from('tenants')
    .select('storage_quota_bytes,storage_used_bytes')
    .eq('id', req.tenant.id)
    .single();
  if (tenantError) throw tenantError;

  const { data: files, error } = await supabase
    .from('files')
    .select('size_bytes,mime_type')
    .eq('tenant_id', req.tenant.id);
  if (error) throw error;

  const byType = { pdf: 0, image: 0, docx: 0 };
  for (const file of files || []) {
    if (file.mime_type === 'application/pdf') byType.pdf += file.size_bytes;
    else if (file.mime_type.startsWith('image/')) byType.image += file.size_bytes;
    else byType.docx += file.size_bytes;
  }

  const used = Number(tenant.storage_used_bytes);
  const quota = Number(tenant.storage_quota_bytes);

  res.json({
    usedBytes: used,
    quotaBytes: quota,
    remainingBytes: Math.max(0, quota - used),
    percentUsed: quota ? Math.min(100, Number(((used / quota) * 100).toFixed(1))) : 0,
    fileCount: files?.length || 0,
    byType,
    maxFileSizeBytes: env.maxFileSizeBytes,
  });
});
