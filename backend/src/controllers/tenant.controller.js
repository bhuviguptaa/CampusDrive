import { supabase } from '../config/supabase.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { randomToken } from '../utils/hash.js';
import { logActivity } from '../services/activity.service.js';
import {
  acceptInvitationSchema,
  invitationSchema,
  slugify,
  tenantSchema,
  validate,
} from '../utils/validation.js';

export const createTenant = asyncHandler(async (req, res) => {
  const check = validate(tenantSchema, req.body);
  if (!check.ok) throw ApiError.badRequest('Please check the form', check.details);

  const slug = `${slugify(check.data.name)}-${randomToken(3)}`;
  const { data, error } = await supabase.rpc('create_tenant_with_owner', {
    p_user_id: req.user.id,
    p_name: check.data.name,
    p_slug: slug,
  });

  if (error) throw error;

  res.status(201).json({
    tenant: { ...data, role: 'owner' },
  });
});

export const listTenants = asyncHandler(async (req, res) => {
  const { data, error } = await supabase
    .from('tenant_members')
    .select('role, tenants(id,name,slug,storage_quota_bytes,storage_used_bytes,created_at)')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: true });

  if (error) throw error;

  const tenants = (data || [])
    .filter((row) => row.tenants)
    .map((row) => ({ ...row.tenants, role: row.role }));

  res.json({ tenants });
});

export const getTenant = asyncHandler(async (req, res) => {
  res.json({ tenant: { ...req.tenant, role: req.membership.role } });
});

export const createInvitation = asyncHandler(async (req, res) => {
  const check = validate(invitationSchema, req.body || {});
  if (!check.ok) throw ApiError.badRequest('Please check the invitation settings', check.details);

  const code = `CD-${randomToken(4).toUpperCase()}`;
  const expiresAt = new Date(Date.now() + check.data.expiresInHours * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from('invitations')
    .insert({
      tenant_id: req.tenant.id,
      code,
      created_by: req.user.id,
      expires_at: expiresAt,
      max_uses: check.data.maxUses,
    })
    .select('id,code,expires_at,max_uses,uses,created_at')
    .single();

  if (error) throw error;

  await logActivity({
    tenantId: req.tenant.id,
    userId: req.user.id,
    action: 'invite',
    metadata: { maxUses: check.data.maxUses },
  });

  res.status(201).json({ invitation: data });
});

export const acceptInvitation = asyncHandler(async (req, res) => {
  const check = validate(acceptInvitationSchema, req.body);
  if (!check.ok) throw ApiError.badRequest('Enter a valid invitation code', check.details);

  const { data, error } = await supabase.rpc('accept_invitation', {
    p_code: check.data.code.trim().toUpperCase(),
    p_user_id: req.user.id,
  });

  if (error) {
    const message = error.message || '';
    if (message.includes('INVITATION_NOT_FOUND')) throw ApiError.notFound('Invitation code not found');
    if (message.includes('INVITATION_EXPIRED')) throw new ApiError(410, 'This invitation has expired');
    if (message.includes('INVITATION_USED_UP')) throw new ApiError(410, 'This invitation has reached its usage limit');
    throw error;
  }

  const { data: tenant, error: tenantError } = await supabase
    .from('tenants')
    .select('id,name,slug,storage_quota_bytes,storage_used_bytes')
    .eq('id', data.tenant_id)
    .single();

  if (tenantError) throw tenantError;

  await logActivity({
    tenantId: tenant.id,
    userId: req.user.id,
    action: 'join',
    metadata: { alreadyMember: data.already_member },
  });

  res.json({ tenant: { ...tenant, role: data.role }, alreadyMember: data.already_member });
});

export const listMembers = asyncHandler(async (req, res) => {
  const { data, error } = await supabase
    .from('tenant_members')
    .select('role, created_at, user_id, users(name,email)')
    .eq('tenant_id', req.tenant.id)
    .order('created_at', { ascending: true });

  if (error) throw error;

  res.json({
    members: (data || []).map((row) => ({
      id: row.user_id,
      name: row.users?.name,
      email: row.users?.email,
      role: row.role,
      joinedAt: row.created_at,
    })),
  });
});

export const listInvitations = asyncHandler(async (req, res) => {
  const { data, error } = await supabase
    .from('invitations')
    .select('id,code,expires_at,max_uses,uses,created_at')
    .eq('tenant_id', req.tenant.id)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });

  if (error) throw error;
  res.json({ invitations: data || [] });
});
