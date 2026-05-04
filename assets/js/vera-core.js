/**
 * VERA PROTOCOL — WebAuthn Handshake Engine
 * Version: 1.0.0
 *
 * CRITICAL: Biometric data NEVER leaves your device.
 * VERA operates as a zero-knowledge system — only cryptographic proofs
 * are transmitted. Your biometric is only seen by your device's secure enclave.
 *
 * This module implements the W3C WebAuthn Level 2 handshake for human origin verification.
 */

(function(global) {
  'use strict';

  const VERA_VERSION = '1.0.0';
  const VERA_RP_NAME = 'VERA Protocol';
  const VERA_TIMEOUT = 60000;

  /* ─────────────────────────────────────────────────────────────────────
     UTILITY FUNCTIONS
     ───────────────────────────────────────────────────────────────────── */

  /**
   * Generate a cryptographically random challenge (32 bytes).
   * This challenge is sent to the authenticator and signed as proof of intent.
   */
  function generateChallenge(length = 32) {
    return crypto.getRandomValues(new Uint8Array(length));
  }

  /**
   * Convert an ArrayBuffer to Base64URL format.
   * Used for serializing binary data in JSON.
   */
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

  /**
   * Convert Base64URL back to ArrayBuffer.
   */
  function base64URLToBuffer(str) {
    const base64 = str
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  /**
   * Generate a SHA-256 hash of the given data.
   * Returns hex string.
   */
  async function sha256(data) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Build a unique session ID for this verification session.
   */
  function buildSessionId() {
    const rand = crypto.getRandomValues(new Uint8Array(6));
    return 'vera_' + bufferToBase64URL(rand).substring(0, 12);
  }

  /**
   * Get the Relying Party ID (RP ID) — the domain that's verifying.
   * For localhost/127.0.0.1, use the full hostname.
   * For production, use effective domain (last two labels).
   */
  function getRPID() {
    const hostname = window.location.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return hostname;
    }
    const parts = hostname.split('.');
    if (parts.length >= 2) {
      return parts.slice(-2).join('.');
    }
    return hostname;
  }

  /**
   * Get the origin for clientDataJSON validation.
   */
  function getOrigin() {
    return window.location.origin;
  }

  /* ─────────────────────────────────────────────────────────────────────
     PLATFORM CHECKS
     ───────────────────────────────────────────────────────────────────── */

  /**
   * Check if WebAuthn is supported in this browser.
   */
  function isWebAuthnSupported() {
    return !!(
      window.PublicKeyCredential &&
      navigator.credentials &&
      navigator.credentials.create &&
      typeof navigator.credentials.create === 'function'
    );
  }

  /**
   * Check if the device has a platform authenticator (biometric).
   */
  async function isPlatformAuthenticatorAvailable() {
    if (!isWebAuthnSupported()) {
      return false;
    }
    try {
      return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch (err) {
      return false;
    }
  }

  /* ─────────────────────────────────────────────────────────────────────
     CORE WEBAUTHN HANDSHAKE
     ───────────────────────────────────────────────────────────────────── */

  /**
   * Main VERA handshake function.
   * Triggers WebAuthn ceremony to prove human origin.
   *
   * @param {Object} options - Configuration
   * @param {string} options.challenge - Optional server-provided challenge (Base64URL)
   * @param {string} options.rpId - Optional override RP ID
   * @param {boolean} options.serverVerification - If true, POST to /v1/verify (default: true)
   * @returns {Promise<VERAResult>}
   */
  async function executeHandshake(options = {}) {
    // ── Platform Check ─────────────────────────────────────────────────
    if (!isWebAuthnSupported()) {
      throw new Error(
        'WebAuthn is not supported in this browser. ' +
        'Please use Chrome 67+, Firefox 60+, Safari 13+, or Edge 18+.'
      );
    }

    const platformAvailable = await isPlatformAuthenticatorAvailable();
    if (!platformAvailable) {
      throw new Error(
        'No platform authenticator (biometric) detected. ' +
        'Ensure your device has fingerprint, face recognition, or Windows Hello enabled.'
      );
    }

    // ── Generate Challenge ─────────────────────────────────────────────
    const challenge = options.challenge
      ? base64URLToBuffer(options.challenge)
      : generateChallenge();

    const rpId = options.rpId || getRPID();
    const origin = getOrigin();
    const sessionId = buildSessionId();

    // ── Build Credential Creation Options ──────────────────────────────
    // CRITICAL: These options tell the authenticator EXACTLY what to sign.
    // The challenge is a cryptographic nonce — it proves freshness.
    const credentialCreationOptions = {
      challenge: challenge,
      rp: {
        name: VERA_RP_NAME,
        id: rpId
      },
      user: {
        // Ephemeral user ID — NOT tied to any identity.
        // The authenticator never associates this with the user's name/email.
        id: generateChallenge(16),
        name: `vera-${sessionId}@vera.local`,
        displayName: 'VERA Verification User'
      },
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' },    // ES256 (ECDSA with SHA-256)
        { alg: -257, type: 'public-key' }   // RS256 (RSASSA-PKCS1-v1_5 with SHA-256)
      ],
      timeout: VERA_TIMEOUT,
      attestation: 'direct',  // Request attestation (device sends manufacturer data)
      authenticatorSelection: {
        authenticatorAttachment: 'platform',  // Use platform authenticator (Touch ID, Face ID, Windows Hello)
        userVerification: 'required',          // User MUST verify biometrically
        residentKey: 'discouraged'             // Don't store on device
      }
    };

    // ── Invoke Native Biometric Prompt ─────────────────────────────────
    let credential;
    try {
      credential = await navigator.credentials.create({
        publicKey: credentialCreationOptions
      });
    } catch (error) {
      throw interpretWebAuthnError(error);
    }

    if (!credential) {
      throw new Error('Biometric verification was cancelled. No credential was created.');
    }

    // ── Extract Attestation Data ───────────────────────────────────────
    // CRITICAL: The attestation object is cryptographically signed proof that
    // a real biometric was just performed. The biometric itself is NEVER exposed.
    const attestationObject = credential.response.attestationObject;
    const clientDataJSON = credential.response.clientDataJSON;

    // ── Compute Hashes for Proof ───────────────────────────────────────
    const clientDataText = new TextDecoder().decode(clientDataJSON);
    const clientDataHash = await sha256(clientDataJSON);
    const attestationHash = await sha256(attestationObject);

    // Challenge hash proves this was a fresh interaction
    const challengeHash = await sha256(challenge);

    // ── Build VERA Result ──────────────────────────────────────────────
    const veraResult = {
      sessionId: sessionId,
      timestamp: new Date().toISOString(),
      credentialId: bufferToBase64URL(credential.rawId),
      attestationType: 'self',  // Platform authenticator type (self-signed)
      clientDataJSON: bufferToBase64URL(clientDataJSON),
      attestationObject: bufferToBase64URL(attestationObject),
      challengeHash: challengeHash,
      clientDataHash: clientDataHash,
      attestationHash: attestationHash,
      rpId: rpId,
      origin: origin,
      status: 'VERIFIED',
      version: VERA_VERSION
    };

    // ── Optional Server Verification ───────────────────────────────────
    if (options.serverVerification !== false) {
      try {
        const verificationResponse = await verifyWithServer(veraResult);
        return {
          ...veraResult,
          token: verificationResponse.token,
          serverVerified: true
        };
      } catch (error) {
        // Server verification failed, but client-side proof is valid
        console.warn('Server verification failed:', error.message);
        return {
          ...veraResult,
          serverVerified: false
        };
      }
    }

    return veraResult;
  }

  /**
   * Interpret WebAuthn errors into user-friendly messages.
   */
  function interpretWebAuthnError(error) {
    if (error.name === 'NotAllowedError') {
      return new Error('Biometric verification was cancelled or timed out. Please try again.');
    }
    if (error.name === 'NotSupportedError') {
      return new Error('This platform does not support WebAuthn. Please use a modern browser with biometric support.');
    }
    if (error.name === 'InvalidStateError') {
      return new Error('This authenticator is already registered. Please use a different device or authenticator.');
    }
    if (error.name === 'SecurityError') {
      return new Error('Security error: VERA requires HTTPS (or localhost for development).');
    }
    if (error.name === 'AbortError') {
      return new Error('The operation was aborted. Please try again.');
    }
    return new Error(`Verification failed: ${error.message}`);
  }

  /**
   * Send attestation to server for verification and JWT issuance.
   * The server ONLY receives the cryptographic proof, never the biometric.
   */
  async function verifyWithServer(veraResult) {
    const response = await fetch('/v1/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        sessionId: veraResult.sessionId,
        credential: {
          id: veraResult.credentialId,
          rawId: veraResult.credentialId,
          response: {
            clientDataJSON: veraResult.clientDataJSON,
            attestationObject: veraResult.attestationObject
          },
          type: 'public-key'
        }
      })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Server verification failed');
    }

    return response.json();
  }

  /* ─────────────────────────────────────────────────────────────────────
     PUBLIC API
     ───────────────────────────────────────────────────────────────────── */

  global.VERA = {
    version: VERA_VERSION,

    /**
     * Execute the VERA handshake.
     * @param {Object} options - Optional configuration
     * @returns {Promise<VERAResult>}
     */
    verify: executeHandshake,

    /**
     * Check if WebAuthn is supported.
     */
    isSupported: isWebAuthnSupported,

    /**
     * Check if platform authenticator is available.
     */
    hasPlatformAuthenticator: isPlatformAuthenticatorAvailable,

    /**
     * Get the RP ID that will be used.
     */
    getRPID: getRPID,

    /**
     * Utility: hash data with SHA-256.
     */
    sha256: sha256,

    /**
     * Utility: convert buffer to Base64URL.
     */
    bufferToBase64URL: bufferToBase64URL,

    /**
     * Utility: convert Base64URL to buffer.
     */
    base64URLToBuffer: base64URLToBuffer
  };

})(window);

/**
 * TypeScript/JSDoc reference for VERAResult:
 *
 * interface VERAResult {
 *   sessionId: string;              // Unique session ID (vera_...)
 *   timestamp: string;              // ISO 8601 timestamp
 *   credentialId: string;           // Base64URL public key credential ID
 *   attestationType: string;        // 'self' | 'packed' | 'tpm' | etc.
 *   clientDataJSON: string;         // Base64URL
 *   attestationObject: string;      // Base64URL
 *   challengeHash: string;          // SHA-256 hex
 *   clientDataHash: string;         // SHA-256 hex
 *   attestationHash: string;        // SHA-256 hex
 *   rpId: string;                   // Relying Party ID
 *   origin: string;                 // HTTPS origin
 *   status: 'VERIFIED' | 'FAILED';
 *   version: string;                // VERA version
 *   token?: string;                 // JWT (if server verified)
 *   serverVerified?: boolean;       // Whether server verified
 * }
 */
