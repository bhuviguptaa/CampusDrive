import { supabase } from '../config/supabase.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listActivity = asyncHandler(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));

  const { data: logs, error } = await supabase
    .from('activity_logs')
    .select('id,user_id,file_id,action,file_name,metadata,created_at')
    .eq('tenant_id', req.tenant.id)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;

  const userIds = [...new Set((logs || []).map((log) => log.user_id).filter(Boolean))];
  let usersById = {};
  if (userIds.length) {
    const { data: users } = await supabase
      .from('users')
      .select('id,name,email')
      .in('id', userIds);
    usersById = Object.fromEntries((users || []).map((user) => [user.id, user]));
  }

  res.json({
    activity: (logs || []).map((log) => ({
      ...log,
      user: log.user_id ? usersById[log.user_id] || null : null,
    })),
  });
});
