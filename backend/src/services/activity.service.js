import { supabase } from '../config/supabase.js';

export const logActivity = async ({ tenantId, userId, fileId = null, action, fileName = null, metadata = {} }) => {
  try {
    const { error } = await supabase.from('activity_logs').insert({
      tenant_id: tenantId,
      user_id: userId,
      file_id: fileId,
      action,
      file_name: fileName,
      metadata,
    });
    if (error) console.error('Activity log failed:', error.message);
  } catch (error) {
    console.error('Activity log failed:', error.message);
  }
};
