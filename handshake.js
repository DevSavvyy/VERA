/**
 * VERA Handshake Protocol
 * WebAuthn-based Challenge-Response for Human Attestation
 * Zero-Knowledge Proof (no PII stored or transmitted)
 */

/**
 * Generate a cryptographically random challenge
 */
function generateChallenge(length = 32) {
    return crypto.getRandomValues(new Uint8Array(length));
}

/**
 * Convert ArrayBuffer to Base64URL
 */
function arrayBufferToBase64URL(buffer) {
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
 * Convert Base64URL back to ArrayBuffer
 */
function base64URLToArrayBuffer(str) {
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
 * Check WebAuthn support
 */
function isWebAuthnSupported() {
    return !!(
        window.PublicKeyCredential &&
        navigator.credentials &&
        navigator.credentials.create &&
        navigator.credentials.get
    );
}

/**
 * Check if platform authenticator is available
 */
async function isPlatformAuthenticatorAvailable() {
    if (!isWebAuthnSupported()) return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
}

/**
 * Generate RP ID (Relying Party ID)
 */
function getRPID() {
    const hostname = window.location.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
        return 'localhost';
    }
    // Return the effective domain
    const parts = hostname.split('.');
    if (parts.length > 2) {
        return parts.slice(-2).join('.');
    }
    return hostname;
}

/**
 * Main WebAuthn Handshake
 * Triggers the native biometric prompt (Face ID, Touch ID, Windows Hello)
 */
async function performWebAuthnHandshake() {
    // Validate browser support
    if (!isWebAuthnSupported()) {
        throw new Error(
            'WebAuthn is not supported in this browser. Please use a modern browser with biometric support.'
        );
    }

    // Check if platform authenticator is available
    const platformAvailable = await isPlatformAuthenticatorAvailable();
    if (!platformAvailable) {
        throw new Error(
            'No biometric authenticator detected. Please ensure your device has Touch ID, Face ID, or Windows Hello enabled.'
        );
    }

    // Generate challenge
    const challenge = generateChallenge();
    const rpID = getRPID();

    // Construct credential creation options
    const options = {
        challenge: challenge,
        rp: {
            name: 'VERA — Proof of Humanity',
            id: rpID
        },
        user: {
            // Ephemeral user ID — not tied to any identity
            id: generateChallenge(16),
            name: 'anonymous@vera.local',
            displayName: 'Anonymous User'
        },
        pubKeyCredParams: [
            { alg: -7, type: 'public-key' },   // ES256
            { alg: -257, type: 'public-key' }  // RS256
        ],
        timeout: 60000,
        attestation: 'direct',
        authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required'
        }
    };

    try {
        // Trigger the native biometric prompt
        const credential = await navigator.credentials.create({
            publicKey: options
        });

        if (!credential) {
            throw new Error('User cancelled the biometric verification.');
        }

        // Convert credential response to serializable format
        const attestation = {
            id: credential.id,
            rawId: arrayBufferToBase64URL(credential.rawId),
            response: {
                clientDataJSON: arrayBufferToBase64URL(
                    credential.response.clientDataJSON
                ),
                attestationObject: arrayBufferToBase64URL(
                    credential.response.attestationObject
                )
            },
            type: credential.type,
            timestamp: new Date().toISOString(),
            rpID: rpID
        };

        return attestation;
    } catch (error) {
        // Handle specific WebAuthn errors
        if (error.name === 'NotAllowedError') {
            throw new Error('Biometric verification cancelled or timed out.');
        } else if (error.name === 'InvalidStateError') {
            throw new Error('This authenticator is already registered.');
        } else if (error.name === 'NotSupportedError') {
            throw new Error('WebAuthn attestation not supported on this platform.');
        } else {
            throw new Error(`Verification failed: ${error.message}`);
        }
    }
}

/**
 * Generate a cryptographic hash of the attestation
 * This creates a "Human Proof" without exposing the full credential
 */
async function generateAttestationHash(attestation) {
    // Combine attestation components for hashing
    const data = JSON.stringify({
        rawId: attestation.rawId,
        clientDataJSON: attestation.response.clientDataJSON,
        timestamp: attestation.timestamp,
        rpID: attestation.rpID
    });

    // Use SHA-256 to hash the attestation
    const encoder = new TextEncoder();
    const hashBuffer = await crypto.subtle.digest(
        'SHA-256',
        encoder.encode(data)
    );

    // Convert to hex string
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

    return hashHex;
}

/**
 * Create a VERA Attestation JWT-like structure (without signing)
 * This is a reference implementation — production would require backend verification
 */
async function createVERAAttestation(attestation) {
    const header = {
        alg: 'none',
        typ: 'VERA'
    };

    const payload = {
        iss: 'vera:webauthn',
        aud: getRPID(),
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        attestation: {
            rawId: attestation.rawId,
            rpID: attestation.rpID,
            timestamp: attestation.timestamp
        }
    };

    const headerB64 = btoa(JSON.stringify(header))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

    const payloadB64 = btoa(JSON.stringify(payload))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

    // Signature is empty for reference implementation
    const signature = '';

    return `${headerB64}.${payloadB64}.${signature}`;
}

/**
 * Verify attestation on the client side (for demo purposes)
 * Production verification must happen on a secure backend
 */
async function verifyAttestation(attestation) {
    const errors = [];

    // Check required fields
    if (!attestation.rawId) errors.push('Missing rawId');
    if (!attestation.response?.clientDataJSON) errors.push('Missing clientDataJSON');
    if (!attestation.response?.attestationObject) errors.push('Missing attestationObject');

    if (errors.length > 0) {
        throw new Error(`Attestation validation failed: ${errors.join(', ')}`);
    }

    // Decode and validate clientDataJSON
    try {
        const clientDataJSON = JSON.parse(
            new TextDecoder().decode(
                base64URLToArrayBuffer(attestation.response.clientDataJSON)
            )
        );

        if (clientDataJSON.type !== 'webauthn.create') {
            throw new Error('Invalid clientDataJSON type');
        }

        if (!clientDataJSON.challenge) {
            throw new Error('Missing challenge in clientDataJSON');
        }
    } catch (error) {
        throw new Error(`clientDataJSON validation failed: ${error.message}`);
    }

    return true;
}

/**
 * Export functions for use in HTML
 */
window.performWebAuthnHandshake = performWebAuthnHandshake;
window.generateAttestationHash = generateAttestationHash;
window.createVERAAttestation = createVERAAttestation;
window.verifyAttestation = verifyAttestation;
window.isWebAuthnSupported = isWebAuthnSupported;
window.isPlatformAuthenticatorAvailable = isPlatformAuthenticatorAvailable;
