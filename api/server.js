/**
 * VERA PROTOCOL — WebAuthn Verification Server
 * Version: 1.0.0
 *
 * This server validates WebAuthn attestations and issues VERA JWT tokens.
 * CRITICAL: This server ONLY receives cryptographic proofs. Biometric data
 * NEVER reaches this server — it's only seen by the user's device.
 */

import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { SignJWT, jwtVerify } from 'jose';
import { verifyRegistrationResponse } from '@simplewebauthn/server';
import dotenv from 'dotenv';
import crypto from 'crypto';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = new TextEncoder().encode(
  process.env.VERA_JWT_SECRET || 'change_me_to_a_64_char_random_string_in_production'
);

const RP_ID = process.env.VERA_RP_ID || 'localhost';
const RP_NAME = process.env.VERA_RP_NAME || 'VERA Protocol';
const ORIGIN = process.env.VERA_ORIGIN || 'http://localhost:3000';

/* ─────────────────────────────────────────────────────────────────────
   MIDDLEWARE
   ───────────────────────────────────────────────────────────────────── */

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Rate limiting: 100 requests per 15 minutes per IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false
});

app.use('/v1/', limiter);

/* ─────────────────────────────────────────────────────────────────────
   IN-MEMORY CHALLENGE STORE
   Production: Replace with Redis or database
   ───────────────────────────────────────────────────────────────────── */

const challengeStore = new Map();
const CHALLENGE_TTL = 5 * 60 * 1000; // 5 minutes

function storeChallenge(challenge, sessionId) {
  const expiresAt = Date.now() + CHALLENGE_TTL;
  challengeStore.set(sessionId, { challenge, expiresAt });

  // Auto-cleanup expired challenges
  setTimeout(() => {
    challengeStore.delete(sessionId);
  }, CHALLENGE_TTL);
}

function getChallenge(sessionId) {
  const entry = challengeStore.get(sessionId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    challengeStore.delete(sessionId);
    return null;
  }
  return entry.challenge;
}

/* ─────────────────────────────────────────────────────────────────────
   UTILITIES
   ───────────────────────────────────────────────────────────────────── */

function bufferToBase64URL(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64URLToBuffer(str) {
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function createVERAJWT(credentialId) {
  const now = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({
    sub: credentialId,
    iss: 'vera-protocol',
    type: 'human-origin',
    aud: RP_ID
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt(now)
    .setExpirationTime(now + 86400) // 24 hours
    .sign(JWT_SECRET);

  return token;
}

/* ─────────────────────────────────────────────────────────────────────
   ROUTES
   ───────────────────────────────────────────────────────────────────── */

/**
 * GET /v1/challenge
 * Issue a fresh cryptographic challenge for WebAuthn.
 * The client uses this challenge in navigator.credentials.create().
 */
app.get('/v1/challenge', (req, res) => {
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const sessionId = `vera_${bufferToBase64URL(crypto.getRandomValues(new Uint8Array(6))).substring(0, 12)}`;

    storeChallenge(challenge, sessionId);

    res.json({
      challenge: bufferToBase64URL(challenge),
      sessionId: sessionId,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      rp: {
        id: RP_ID,
        name: RP_NAME
      }
    });
  } catch (error) {
    console.error('Challenge generation failed:', error);
    res.status(500).json({ error: 'Failed to generate challenge' });
  }
});

/**
 * POST /v1/verify
 * Verify a WebAuthn attestation and issue a VERA JWT.
 *
 * CRITICAL SECURITY NOTE:
 * The attestation object arrives as a cryptographic proof ONLY.
 * The biometric data has NEVER left the user's device.
 * We verify the signature but never extract or process biometric data.
 */
app.post('/v1/verify', async (req, res) => {
  try {
    const { sessionId, credential } = req.body;

    // Validate request structure
    if (!sessionId || !credential) {
      return res.status(400).json({
        error: 'Missing sessionId or credential'
      });
    }

    // Retrieve the challenge we issued
    const storedChallenge = getChallenge(sessionId);
    if (!storedChallenge) {
      return res.status(400).json({
        error: 'Invalid or expired sessionId. Challenge not found or expired.'
      });
    }

    // Verify the WebAuthn attestation using @simplewebauthn/server
    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response: {
          id: credential.id,
          rawId: credential.rawId,
          response: {
            clientDataJSON: credential.response.clientDataJSON,
            attestationObject: credential.response.attestationObject,
            transports: credential.response.transports
          },
          type: 'public-key'
        },
        expectedChallenge: bufferToBase64URL(storedChallenge),
        expectedOrigin: ORIGIN,
        expectedRPID: RP_ID
      });
    } catch (error) {
      console.error('WebAuthn verification failed:', error);
      return res.status(400).json({
        error: 'Attestation verification failed',
        details: error.message
      });
    }

    if (!verification.verified) {
      return res.status(400).json({
        error: 'Attestation could not be verified'
      });
    }

    // Extract credential ID
    const credentialId = bufferToBase64URL(credential.rawId);

    // Create VERA JWT token
    const token = await createVERAJWT(credentialId);

    // Return success
    res.json({
      verified: true,
      token: token,
      metadata: {
        credentialId: credentialId,
        attestationVerified: verification.verified,
        timestamp: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      }
    });
  } catch (error) {
    console.error('Verification endpoint error:', error);
    res.status(500).json({
      error: 'Server error during verification'
    });
  }
});

/**
 * POST /v1/token/validate
 * Validate a VERA JWT token (for third-party integrations).
 */
app.post('/v1/token/validate', async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        error: 'Missing token'
      });
    }

    const verified = await jwtVerify(token, JWT_SECRET);

    res.json({
      valid: true,
      payload: verified.payload,
      issuedAt: new Date(verified.payload.iat * 1000).toISOString(),
      expiresAt: new Date(verified.payload.exp * 1000).toISOString()
    });
  } catch (error) {
    res.status(401).json({
      valid: false,
      error: 'Token is invalid or expired'
    });
  }
});

/**
 * GET /health
 * Health check endpoint.
 */
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    version: '1.0.0',
    rp: {
      id: RP_ID,
      name: RP_NAME
    }
  });
});

/**
 * 404 Handler
 */
app.use((req, res) => {
  res.status(404).json({
    error: 'Not found',
    path: req.path
  });
});

/**
 * Error Handler
 */
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

/* ─────────────────────────────────────────────────────────────────────
   START SERVER
   ───────────────────────────────────────────────────────────────────── */

app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║         VERA PROTOCOL — Verification Server               ║
║                     Version 1.0.0                          ║
╚════════════════════════════════════════════════════════════╝

✓ Server running on http://localhost:${PORT}
✓ RP ID: ${RP_ID}
✓ Origin: ${ORIGIN}

Endpoints:
  GET  /v1/challenge     — Request a WebAuthn challenge
  POST /v1/verify        — Verify attestation & issue JWT
  POST /v1/token/validate — Validate a VERA token
  GET  /health           — Health check

Documentation: https://vera-protocol.io/docs
GitHub: https://github.com/vera-protocol/vera

Press Ctrl+C to stop.
  `);
});
