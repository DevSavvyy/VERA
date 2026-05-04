/**
 * POST /api/v1/keys/create
 * Create a new API key for the authenticated user
 * Returns the full key ONCE (never shown again)
 */

import { supabaseAdmin, getUserFromRequest, logUsageEvent } from '../../../lib/supabase.js';
import { generateApiKey, maskApiKey } from '../../../lib/apikey.js';

export default async function handler(req, res) {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Authenticate user
  const user = await getUserFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const { name } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Key name is required' });
    }

    // Check key limit (free tier: 5 keys max)
    const { count } = await supabaseAdmin
      .from('api_keys')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .is('revoked_at', null);

    if (count >= 5) {
      return res.status(429).json({
        error: 'Free tier limit: maximum 5 active API keys. Revoke an existing key to create a new one.'
      });
    }

    // Generate key
    const { full, prefix, hash } = generateApiKey('live');

    // Store in database (hash only, never full key)
    const { data, error } = await supabaseAdmin
      .from('api_keys')
      .insert({
        user_id: user.id,
        name: name.trim(),
        key_prefix: prefix,
        key_hash: hash
      })
      .select('id, name, key_prefix, created_at')
      .single();

    if (error) {
      console.error('Database insert error:', error);
      return res.status(500).json({ error: 'Failed to create API key' });
    }

    // Log usage event
    await logUsageEvent(user.id, data.id, 'key_created', { name: name.trim() });

    // Return key ONCE (full key shown only here)
    return res.status(201).json({
      id: data.id,
      name: data.name,
      key_prefix: data.key_prefix,
      key: full, // ← THE FULL KEY — shown only this time
      masked: maskApiKey(full),
      created_at: data.created_at,
      warning: 'IMPORTANT: Copy this key now. It will never be shown again. Store it securely.'
    });
  } catch (error) {
    console.error('Create key error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
