/**
 * GET /api/v1/usage/stats
 * Get usage statistics for the authenticated user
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
    // Total verifications all time
    const { count: total } = await supabaseAdmin
      .from('verifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id);

    // Verifications last 30 days
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { count: last30days } = await supabaseAdmin
      .from('verifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', thirtyDaysAgo);

    // Success rate (last 30 days)
    const { count: succeeded } = await supabaseAdmin
      .from('verifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('status', 'VERIFIED')
      .gte('created_at', thirtyDaysAgo);

    // Daily breakdown (last 7 days for sparkline)
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: daily } = await supabaseAdmin
      .from('verifications')
      .select('created_at, status')
      .eq('user_id', user.id)
      .gte('created_at', sevenDaysAgo)
      .order('created_at', { ascending: true });

    return res.status(200).json({
      total: total ?? 0,
      last30days: last30days ?? 0,
      successRate: last30days > 0 ? Math.round((succeeded / last30days) * 100) : 0,
      daily: daily ?? [],
      period: 'last_30_days'
    });
  } catch (error) {
    console.error('Stats error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
