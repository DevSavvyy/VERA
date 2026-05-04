/**
 * VERA — Upstash Redis Client
 * Shared Redis client for challenge storage and caching
 */

import { Redis } from '@upstash/redis';

export const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN
});

/**
 * Store a WebAuthn challenge in Redis with 5-minute TTL
 * @param {string} sessionId - Unique session identifier
 * @param {Uint8Array} challenge - The challenge bytes
 * @returns {Promise<void>}
 */
export async function storeChallenge(sessionId, challenge) {
  const key = `vera:challenge:${sessionId}`;
  // Convert Uint8Array to Base64 for storage
  const challengeB64 = Buffer.from(challenge).toString('base64');
  // Store with 5-minute TTL (300 seconds)
  await redis.setex(key, 300, challengeB64);
}

/**
 * Retrieve a challenge from Redis
 * @param {string} sessionId
 * @returns {Promise<Uint8Array|null>} Challenge bytes or null if expired
 */
export async function getChallenge(sessionId) {
  const key = `vera:challenge:${sessionId}`;
  const challengeB64 = await redis.get(key);
  if (!challengeB64) {
    return null;
  }
  return new Uint8Array(Buffer.from(challengeB64, 'base64'));
}

/**
 * Delete a challenge (cleanup after verification)
 */
export async function deleteChallenge(sessionId) {
  const key = `vera:challenge:${sessionId}`;
  await redis.del(key);
}

/**
 * Rate limiting: check if user has exceeded request quota
 * Free tier: 10 challenges per hour per IP
 */
export async function checkRateLimit(ipAddress) {
  const key = `vera:ratelimit:${ipAddress}`;
  const current = await redis.incr(key);

  // Set TTL on first access
  if (current === 1) {
    await redis.expire(key, 3600); // 1 hour
  }

  return current <= 10; // Allow max 10 per hour
}
