/**
 * VERA — API Key Utilities
 * Generate, hash, and validate API keys
 */

import { nanoid } from 'nanoid';
import { createHash } from 'crypto';

/**
 * Generate a new VERA API key
 * Format: pk_live_[48 random chars]
 *
 * @param {string} env - Environment: 'live' or 'test'
 * @returns {Object} { full, prefix, hash }
 *   full: The complete key (shown once to user, never stored)
 *   prefix: First part shown in UI for identification (e.g., pk_live_)
 *   hash: SHA-256 hash stored in DB for validation
 */
export function generateApiKey(env = 'live') {
  const prefix = `pk_${env}_`;
  const secret = nanoid(48);
  const fullKey = prefix + secret;

  return {
    full: fullKey,
    prefix: prefix,
    hash: hashApiKey(fullKey)
  };
}

/**
 * SHA-256 hash of an API key for database storage
 * Using SHA-256 (not bcrypt) because:
 *  - API keys are already long random strings
 *  - Brute force is infeasible
 *  - We need fast constant-time lookups
 *
 * @param {string} key - The full API key
 * @returns {string} SHA-256 hash in hex
 */
export function hashApiKey(key) {
  return createHash('sha256').update(key).digest('hex');
}

/**
 * Validate an incoming API key against a stored hash
 * Uses constant-time comparison to prevent timing attacks
 *
 * @param {string} incomingKey - Key provided by client
 * @param {string} storedHash - Hash stored in database
 * @returns {boolean} True if valid
 */
export function validateApiKey(incomingKey, storedHash) {
  const hash = hashApiKey(incomingKey);
  return timingSafeEqual(hash, storedHash);
}

/**
 * Constant-time string comparison (prevents timing attacks)
 */
function timingSafeEqual(a, b) {
  if (a.length !== b.length) {
    return false;
  }
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

/**
 * Extract key prefix for display (first 16 chars + dots)
 * Example: pk_live_abcd1234efgh5678 → pk_live_abcd1234••••••••
 */
export function maskApiKey(fullKey) {
  if (fullKey.length <= 16) {
    return fullKey;
  }
  return fullKey.substring(0, 16) + '•'.repeat(8);
}
