/**
 * VERA — JWT Token Utilities
 * Sign and verify VERA tokens
 */

import { SignJWT, jwtVerify } from 'jose';

const secret = new TextEncoder().encode(process.env.VERA_JWT_SECRET);

/**
 * Create a VERA verification token
 * JWT format allows third-party validation without hitting our API
 *
 * @param {string} credentialId - WebAuthn credential ID
 * @param {string} userId - Supabase user ID (optional, for server-side tracking)
 * @returns {Promise<string>} Signed JWT token
 */
export async function createVeraToken(credentialId, userId = null) {
  const now = Math.floor(Date.now() / 1000);

  const token = await new SignJWT({
    sub: credentialId,                    // Subject: credential ID
    iss: 'vera-protocol',                 // Issuer
    type: 'human-origin',                 // Token type
    user_id: userId,                      // Optional: for server tracking
    aud: process.env.VERA_RP_ID          // Audience: your domain
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt(now)
    .setExpirationTime(now + 86400)       // 24 hours
    .sign(secret);

  return token;
}

/**
 * Verify a VERA token
 * Can be called by third parties without hitting our API
 *
 * @param {string} token - JWT token to verify
 * @returns {Promise<Object|null>} Decoded payload or null if invalid
 */
export async function verifyVeraToken(token) {
  try {
    const verified = await jwtVerify(token, secret, {
      audience: process.env.VERA_RP_ID
    });
    return verified.payload;
  } catch (err) {
    return null;
  }
}

/**
 * Extract credential ID from token without verification
 * (for debugging/logging only — don't trust this!)
 */
export function decodeVeraTokenUnsafe(token) {
  try {
    const parts = token.split('.');
    const payload = JSON.parse(
      Buffer.from(parts[1], 'base64url').toString()
    );
    return payload;
  } catch (err) {
    return null;
  }
}
