import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { supabase } from '../config/supabase.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) throw ApiError.unauthorized();

  const token = header.slice(7);
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw ApiError.unauthorized('Your session has expired. Please log in again.');
  }

  const { data: user, error } = await supabase
    .from('users')
    .select('id,name,email,created_at')
    .eq('id', payload.sub)
    .maybeSingle();

  if (error) throw error;
  if (!user) throw ApiError.unauthorized('Account no longer exists');

  req.user = user;
  next();
});

export const requireTenant = asyncHandler(async (req, res, next) => {
  const tenantId = req.params.tenantId;
  if (!tenantId) throw ApiError.badRequest('Workspace ID is required');

  const { data: membership, error } = await supabase
    .from('tenant_members')
    .select('role, tenant_id, tenants(id,name,slug,storage_quota_bytes,storage_used_bytes)')
    .eq('tenant_id', tenantId)
    .eq('user_id', req.user.id)
    .maybeSingle();

  if (error) throw error;
  if (!membership) throw ApiError.forbidden();

  req.tenant = membership.tenants;
  req.membership = { role: membership.role, tenantId: membership.tenant_id };
  next();
});

export const requireOwner = (req, res, next) => {
  if (req.membership?.role !== 'owner') {
    return next(ApiError.forbidden('Only the workspace owner can do that'));
  }
  next();
};
