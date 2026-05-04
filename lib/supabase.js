/**
 * VERA — Supabase Client
 * Shared client for all serverless functions
 */

import { createClient } from '@supabase/supabase-js';

// Server-side admin client (service role — bypasses RLS)
// Used ONLY in serverless functions, NEVER exposed to frontend
export const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

/**
 * Extract authenticated user from request Authorization header
 * @param {Request} req - Vercel request object
 * @returns {Promise<Object|null>} User object or null
 */
export async function getUserFromRequest(req) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice(7);

  try {
    const {
      data: { user },
      error
    } = await supabaseAdmin.auth.getUser(token);

    if (error || !user) {
      return null;
    }

    return user;
  } catch (err) {
    return null;
  }
}

/**
 * Log a verification event to the database
 */
export async function logVerification(userId, apiKeyId, sessionId, status, attestationType, error) {
  return supabaseAdmin
    .from('verifications')
    .insert({
      user_id: userId,
      api_key_id: apiKeyId,
      session_id: sessionId,
      status: status,
      attestation: attestationType,
      error_code: error
    });
}

/**
 * Log a usage event
 */
export async function logUsageEvent(userId, apiKeyId, eventType, metadata) {
  return supabaseAdmin
    .from('usage_events')
    .insert({
      user_id: userId,
      api_key_id: apiKeyId,
      event_type: eventType,
      metadata: metadata
    });
}
