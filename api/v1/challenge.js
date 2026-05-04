/**
 * GET /api/v1/challenge
 * Generate a fresh WebAuthn challenge for registration/authentication
 * Returns: { sessionId, challenge }
 */

import { nanoid } from 'nanoid';
import { redis, storeChallenge, checkRateLimit } from '../../lib/upstash.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Get client IP for rate limiting
    const clientIp = req.headers['x-forwarded-for']?.split(',')[0].trim() ||
                     req.socket?.remoteAddress ||
                     'unknown';

    // Check rate limit (10 challenges per hour per IP)
    const rateLimitOk = await checkRateLimit(clientIp);
    if (!rateLimitOk) {
      return res.status(429).json({ error: 'Rate limit exceeded. Max 10 challenges per hour.' });
    }

    // Generate unique session ID
    const sessionId = nanoid(32);

    // Generate random challenge (64 bytes, as per WebAuthn spec)
    const challengeBuffer = crypto.getRandomValues(new Uint8Array(64));
    const challenge = Buffer.from(challengeBuffer).toString('base64url');

    // Store challenge in Redis with 5-minute TTL
    await storeChallenge(sessionId, challenge);

    // Return challenge for navigator.credentials.create()
    return res.status(200).json({
      sessionId,
      challenge,
      timeout: 300000 // 5 minutes in milliseconds
    });
  } catch (error) {
    console.error('Challenge generation error:', error);
    return res.status(500).json({ error: 'Failed to generate challenge' });
  }
}
