import { env } from '../config/env.js';
import { supabase } from '../config/supabase.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { randomToken } from '../utils/hash.js';
import { downloadObject } from '../services/storage.service.js';
import { logActivity } from '../services/activity.service.js';

export const createShare = asyncHandler(async (req, res) => {
  const { data: file, error: fileError } = await supabase
    .from('files')
    .select('id,name,mime_type,size_bytes')
    .eq('id', req.params.fileId)
    .eq('tenant_id', req.tenant.id)
    .maybeSingle();

  if (fileError) throw fileError;
  if (!file) throw ApiError.notFound('File not found in this workspace');

  const token = randomToken(24);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  const { data: share, error } = await supabase
    .from('share_links')
    .insert({
      tenant_id: req.tenant.id,
      file_id: file.id,
      token,
      created_by: req.user.id,
      expires_at: expiresAt,
    })
    .select('token,expires_at')
    .single();

  if (error) throw error;

  await logActivity({
    tenantId: req.tenant.id,
    userId: req.user.id,
    fileId: file.id,
    action: 'share',
    fileName: file.name,
    metadata: { expiresAt },
  });

  res.status(201).json({
    token: share.token,
    expiresAt: share.expires_at,
    shareUrl: `${env.frontendUrl}/share/${share.token}`,
  });
});

const getActiveShare = async (token) => {
  const { data, error } = await supabase
    .from('share_links')
    .select('id,tenant_id,file_id,expires_at,created_by,files(id,name,mime_type,size_bytes,current_version)')
    .eq('token', token)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw ApiError.notFound('This share link is invalid');
  if (new Date(data.expires_at).getTime() <= Date.now()) {
    throw new ApiError(410, 'This share link has expired');
  }
  return data;
};

export const getSharedFile = asyncHandler(async (req, res) => {
  const share = await getActiveShare(req.params.token);
  const file = share.files;
  if (!file) throw ApiError.notFound('The shared file no longer exists');

  res.json({
    file: {
      name: file.name,
      mimeType: file.mime_type,
      sizeBytes: file.size_bytes,
      version: file.current_version,
    },
    expiresAt: share.expires_at,
    downloadUrl: `/api/share/${req.params.token}/download`,
  });
});

export const downloadSharedFile = asyncHandler(async (req, res) => {
  const share = await getActiveShare(req.params.token);
  const file = share.files;
  if (!file) throw ApiError.notFound('The shared file no longer exists');

  const { data: row, error } = await supabase
    .from('files')
    .select('storage_path')
    .eq('id', share.file_id)
    .eq('tenant_id', share.tenant_id)
    .single();
  if (error || !row) throw ApiError.notFound('The shared file no longer exists');

  const buffer = await downloadObject(row.storage_path);

  await logActivity({
    tenantId: share.tenant_id,
    userId: null,
    fileId: share.file_id,
    action: 'share_download',
    fileName: file.name,
    metadata: { token: req.params.token.slice(0, 6) + '...' },
  });

  res.setHeader('Content-Type', file.mime_type);
  res.setHeader('Content-Length', buffer.length);
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`);
  res.send(buffer);
});
