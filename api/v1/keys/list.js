/**
 * GET /api/v1/keys/list
 * List all API keys for the authenticated user
 */

import { supabaseAdmin, getUserFromRequest } from '../../../lib/supabase.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await getUserFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('api_keys')
      .select('id, name, key_prefix, created_at, last_used_at, is_active')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({ error: 'Failed to fetch API keys' });
    }

    return res.status(200).json({
      keys: data || []
    });
  } catch (error) {
    console.error('List keys error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
