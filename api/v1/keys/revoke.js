/**
 * POST /api/v1/keys/revoke
 * Revoke an API key (soft delete — mark as revoked, don't physically delete)
 */

import { supabaseAdmin, getUserFromRequest, logUsageEvent } from '../../../lib/supabase.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await getUserFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const { keyId } = req.body || {};

    if (!keyId) {
      return res.status(400).json({ error: 'keyId is required' });
    }

    // Verify this key belongs to the user (security check)
    const { data: key, error: fetchError } = await supabaseAdmin
      .from('api_keys')
      .select('id, user_id, name')
      .eq('id', keyId)
      .single();

    if (fetchError || key.user_id !== user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Soft delete: set revoked_at timestamp
    const { error: updateError } = await supabaseAdmin
      .from('api_keys')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', keyId);

    if (updateError) {
      console.error('Database error:', updateError);
      return res.status(500).json({ error: 'Failed to revoke key' });
    }

    // Log usage event
    await logUsageEvent(user.id, keyId, 'key_revoked', { name: key.name });

    return res.status(200).json({
      revoked: true,
      keyId: keyId,
      message: 'API key has been revoked and can no longer be used.'
    });
  } catch (error) {
    console.error('Revoke key error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
