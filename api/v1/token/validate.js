/**
 * POST /api/v1/token/validate
 * Validate a VERA token (third-party integration endpoint)
 * Body: { token, apiKey? }
 * Returns: { valid, credentialId, userId, issuedAt, expiresAt } or { error }
 */

import { verifyVeraToken, decodeVeraTokenUnsafe } from '../../../lib/jwt.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { token } = req.body || {};

    if (!token) {
      return res.status(400).json({ error: 'Token is required' });
    }

    // Verify token signature
    const verified = await verifyVeraToken(token);

    if (!verified) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    // Decode token safely (already verified)
    const decoded = decodeVeraTokenUnsafe(token);

    return res.status(200).json({
      valid: true,
      credentialId: decoded.sub,
      userId: decoded.user_id,
      issuedAt: new Date(decoded.iat * 1000).toISOString(),
      expiresAt: new Date(decoded.exp * 1000).toISOString()
    });
  } catch (error) {
    console.error('Token validation error:', error);
    return res.status(401).json({
      valid: false,
      error: 'Token validation failed'
    });
  }
}
