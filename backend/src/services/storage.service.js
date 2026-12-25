import crypto from 'crypto';
import { env } from '../config/env.js';
import { storageBucket } from '../config/supabase.js';
import { ApiError } from '../utils/ApiError.js';
import { safeFileName } from '../utils/validation.js';

export const buildStoragePath = (tenantId, originalName) => {
  const clean = safeFileName(originalName);
  return `${tenantId}/${Date.now()}-${crypto.randomUUID()}-${clean}`;
};

export const uploadObject = async (buffer, path, contentType) => {
  const { error } = await storageBucket.upload(path, buffer, {
    contentType,
    upsert: false,
    cacheControl: '3600',
  });
  if (error) throw new ApiError(502, `Storage upload failed: ${error.message}`);
};

export const downloadObject = async (path) => {
  const { data, error } = await storageBucket.download(path);
  if (error) throw new ApiError(404, 'The stored file could not be found');
  return Buffer.from(await data.arrayBuffer());
};

export const removeObjects = async (paths = []) => {
  const uniquePaths = [...new Set(paths.filter(Boolean))];
  if (!uniquePaths.length) return;
  const { error } = await storageBucket.remove(uniquePaths);
  if (error) console.error('Storage cleanup failed:', error.message);
};

export const publicStorageUrl = (path) =>
  `${env.supabaseUrl}/storage/v1/object/public/${env.bucket}/${path}`;
