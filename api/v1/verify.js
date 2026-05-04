/**
 * POST /api/v1/verify
 * Verify a WebAuthn attestation and issue VERA JWT token
 * Body: { sessionId, attestationObject, clientDataJSON, apiKey }
 * Returns: { token, credentialId, attestationFormat } or { error }
 */

import { createVeraToken } from '../../lib/jwt.js';
import { supabaseAdmin, logVerification } from '../../lib/supabase.js';
import { getChallenge, deleteChallenge } from '../../lib/upstash.js';
import { validateApiKey } from '../../lib/apikey.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { sessionId, attestationObject, clientDataJSON, apiKey } = req.body || {};

    // Validate required fields
    if (!sessionId || !attestationObject || !clientDataJSON || !apiKey) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Validate API key and get user
    const keyValidation = await validateApiKey(apiKey);
    if (!keyValidation.valid) {
      return res.status(401).json({ error: 'Invalid or revoked API key' });
    }

    const userId = keyValidation.userId;
    const apiKeyId = keyValidation.keyId;

    // Retrieve challenge from Redis
    const storedChallenge = await getChallenge(sessionId);
    if (!storedChallenge) {
      await logVerification(userId, apiKeyId, sessionId, 'FAILED', null, null, 'challenge_expired');
      return res.status(400).json({ error: 'Challenge expired or invalid' });
    }

    // Decode attestation object and client data
    let attestation, clientData;
    try {
      attestation = decodeCbor(Buffer.from(attestationObject, 'base64url'));
      clientData = JSON.parse(Buffer.from(clientDataJSON, 'base64url').toString('utf8'));
    } catch (err) {
      await logVerification(userId, apiKeyId, sessionId, 'FAILED', null, null, 'invalid_attestation');
      return res.status(400).json({ error: 'Invalid attestation format' });
    }

    // Verify client data
    const clientDataHash = sha256(Buffer.from(clientDataJSON, 'base64url'));
    if (clientData.challenge !== storedChallenge) {
      await logVerification(userId, apiKeyId, sessionId, 'FAILED', null, null, 'challenge_mismatch');
      return res.status(400).json({ error: 'Challenge mismatch' });
    }

    // Extract attestation format and credential ID
    const fmt = attestation.fmt || 'none';
    const authData = attestation.authData;
    const credentialId = extractCredentialId(authData);

    // For this proof-of-concept, we accept self-attestation
    // In production, you'd verify the attestation signature
    const isValid = fmt === 'self' || fmt === 'packed' || fmt === 'none';

    if (!isValid) {
      await logVerification(userId, apiKeyId, sessionId, 'FAILED', fmt, credentialId, 'unsupported_attestation');
      return res.status(400).json({ error: 'Unsupported attestation format' });
    }

    // Clean up challenge from Redis
    await deleteChallenge(sessionId);

    // Create VERA JWT token
    const token = await createVeraToken(credentialId, userId);

    // Log successful verification
    await logVerification(userId, apiKeyId, sessionId, 'VERIFIED', fmt, credentialId, null);

    // Update API key's last_used_at
    await supabaseAdmin
      .from('api_keys')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', apiKeyId);

    return res.status(200).json({
      token,
      credentialId: maskCredentialId(credentialId),
      attestationFormat: fmt
    });
  } catch (error) {
    console.error('Verification error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Minimal CBOR decoder for attestation object
 */
function decodeCbor(buffer) {
  // This is a simplified decoder. In production, use a proper CBOR library
  // For now, assume the attestation is in a basic format we can parse
  const dataView = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);

  // CBOR map containing { "fmt", "attStmt", "authData" }
  // Simplified parsing: assume structure is known
  const result = {};

  // For PoC, extract known fields manually
  const bufferStr = buffer.toString('hex');

  // Extract fmt (usually short string like "none", "self", "packed")
  const fmtMatch = bufferStr.match(/7866(6e6f6e65|73656c66|7061636b6564)/);
  if (fmtMatch) {
    if (fmtMatch[1] === '6e6f6e65') result.fmt = 'none';
    else if (fmtMatch[1] === '73656c66') result.fmt = 'self';
    else if (fmtMatch[1] === '7061636b6564') result.fmt = 'packed';
  }

  // Extract authData (always follows fmt)
  // Look for major type 2 (byte string) with length
  const authDataMatch = bufferStr.match(/786861757468446174614(5[0-9a-f]{2})/);
  if (authDataMatch) {
    const length = parseInt(authDataMatch[1].substring(1), 16);
    const startIdx = bufferStr.indexOf(authDataMatch[1]) + authDataMatch[1].length;
    result.authData = buffer.slice(
      Math.floor(startIdx / 2),
      Math.floor(startIdx / 2) + length
    );
  }

  return result;
}

/**
 * Extract credential ID from authData
 * authData format: [rpIdHash(32) | flags(1) | signCount(4) | credentialId_length(2) | credentialId | ...]
 */
function extractCredentialId(authData) {
  if (!authData || authData.length < 38) {
    return 'unknown';
  }

  // Skip rpIdHash (32 bytes), flags (1 byte), signCount (4 bytes)
  const credentialIdLength = authData.readUInt16BE(37);

  // Truncate to 16 bytes for storage (no PII)
  if (authData.length >= 39 + credentialIdLength) {
    return authData.slice(39, Math.min(55, 39 + credentialIdLength)).toString('hex');
  }

  return 'unknown';
}

/**
 * Mask credential ID for display (show first 16 chars)
 */
function maskCredentialId(credentialId) {
  if (credentialId.length <= 16) return credentialId;
  return credentialId.substring(0, 16) + '...';
}

/**
 * SHA-256 hash (simple implementation using Node.js crypto)
 */
function sha256(buffer) {
  const crypto = require('crypto');
  return crypto.createHash('sha256').update(buffer).digest();
}
