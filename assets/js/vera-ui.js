/**
 * VERA UI STATE MACHINE
 * Handles DOM orchestration, state transitions, and user interactions.
 *
 * States: IDLE → PENDING → SUCCESS | ERROR
 */

(function(global) {
  'use strict';

  const STATES = {
    IDLE: 'IDLE',
    PENDING: 'PENDING',
    SUCCESS: 'SUCCESS',
    ERROR: 'ERROR'
  };

  let currentState = STATES.IDLE;
  let currentResult = null;

  /* ─────────────────────────────────────────────────────────────────────
     STATE MACHINE
     ───────────────────────────────────────────────────────────────────── */

  function setState(newState, data = null) {
    currentState = newState;
    if (data) currentResult = data;

    switch (newState) {
      case STATES.IDLE:
        renderIdle();
        break;
      case STATES.PENDING:
        renderPending();
        break;
      case STATES.SUCCESS:
        renderSuccess(data);
        break;
      case STATES.ERROR:
        renderError(data);
        break;
    }
  }

  /* ─────────────────────────────────────────────────────────────────────
     RENDER FUNCTIONS
     ───────────────────────────────────────────────────────────────────── */

  function renderIdle() {
    const container = document.getElementById('vera-container');
    if (!container) return;

    container.innerHTML = `
      <div class="vera-state-idle">
        <div class="vera-icon-large">👤</div>
        <h3>Prove Your Humanity</h3>
        <p class="secondary">Click below to initiate the VERA handshake. You'll be prompted to use your device's biometric authenticator.</p>
        <button id="vera-handshake-btn" class="btn btn-primary">Execute VERA Handshake</button>
        <p class="tertiary vera-footnote">Requires: Modern browser • WebAuthn support • Biometric sensor</p>
      </div>
    `;

    document.getElementById('vera-handshake-btn').addEventListener('click', handleExecuteHandshake);
  }

  function renderPending() {
    const container = document.getElementById('vera-container');
    if (!container) return;

    container.innerHTML = `
      <div class="vera-state-pending animate-fade">
        <div class="vera-spinner"></div>
        <p class="secondary">Waiting for biometric verification...</p>
        <p class="tertiary vera-footnote">Look for a prompt on your device</p>
      </div>
    `;
  }

  function renderSuccess(result) {
    const container = document.getElementById('vera-container');
    if (!container) return;

    const hashDisplay = result.attestationHash || result.challengeHash || 'N/A';

    container.innerHTML = `
      <div class="vera-state-success animate-in">
        <!-- Checkmark -->
        <div class="vera-checkmark-wrapper">
          <svg width="48" height="48" viewBox="0 0 48 48" fill="none" stroke="#10B981" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="24" cy="24" r="22"></circle>
            <polyline points="17 24 21 28 31 18" class="checkmark-animate"></polyline>
          </svg>
        </div>

        <h2 class="vera-success-title">Human Origin Confirmed</h2>
        <p class="secondary vera-success-subtitle">Your biometric attestation has been processed and verified locally.</p>

        <!-- Protocol Metadata -->
        <div class="vera-metadata">
          <div class="vera-metadata-header">PROTOCOL METADATA</div>
          <div class="vera-metadata-content mono">
            <div class="vera-metadata-row">
              <span class="vera-metadata-label">Session ID:</span>
              <span class="vera-metadata-value">${result.sessionId}</span>
            </div>
            <div class="vera-metadata-row">
              <span class="vera-metadata-label">Timestamp:</span>
              <span class="vera-metadata-value">${result.timestamp}</span>
            </div>
            <div class="vera-metadata-row">
              <span class="vera-metadata-label">Attestation Hash:</span>
              <span class="vera-metadata-value">${hashDisplay.substring(0, 32)}…</span>
            </div>
            <div class="vera-metadata-row">
              <span class="vera-metadata-label">Status:</span>
              <span class="vera-metadata-value vera-status-verified">VERIFIED ✓</span>
            </div>
            <div class="vera-metadata-row">
              <span class="vera-metadata-label">VERA Version:</span>
              <span class="vera-metadata-value">${result.version}</span>
            </div>
          </div>
        </div>

        <!-- Full Hash (expandable) -->
        <div class="vera-hash-block">
          <p class="tertiary text-xs mb-2">Full Attestation Hash (SHA-256)</p>
          <code class="vera-hash-code">${hashDisplay}</code>
          <button id="vera-copy-btn" class="btn btn-secondary btn-sm mt-3">Copy Hash</button>
        </div>

        <!-- Security Properties -->
        <div class="vera-security-properties">
          <p class="tertiary text-xs uppercase mb-3">Security Properties</p>
          <ul class="vera-properties-list">
            <li><span class="vera-checkmark">✓</span> Biometric data encrypted end-to-end</li>
            <li><span class="vera-checkmark">✓</span> No personal information transmitted</li>
            <li><span class="vera-checkmark">✓</span> Hardware-secured attestation</li>
            <li><span class="vera-checkmark">✓</span> Zero-knowledge proof generated</li>
          </ul>
        </div>

        <!-- Token Display (if available) -->
        ${result.token ? `
          <div class="vera-token-block">
            <p class="tertiary text-xs uppercase mb-2">VERA JWT Token</p>
            <code class="vera-token-code">${result.token.substring(0, 50)}…</code>
          </div>
        ` : ''}

        <!-- Actions -->
        <div class="vera-success-actions">
          <button id="vera-reset-btn" class="btn btn-secondary btn-wide">Verify Again</button>
          <button id="vera-share-btn" class="btn btn-text">Share this verification</button>
        </div>
      </div>
    `;

    // Attach event listeners
    document.getElementById('vera-reset-btn').addEventListener('click', handleReset);
    document.getElementById('vera-copy-btn').addEventListener('click', () => copyToClipboard(hashDisplay));
    document.getElementById('vera-share-btn').addEventListener('click', () => shareVerification(result));
  }

  function renderError(error) {
    const container = document.getElementById('vera-container');
    if (!container) return;

    const message = error instanceof Error ? error.message : String(error);

    container.innerHTML = `
      <div class="vera-state-error animate-in">
        <div class="vera-error-icon">⚠️</div>
        <h3 class="vera-error-title">Verification Failed</h3>
        <p class="vera-error-message secondary">${escapeHtml(message)}</p>
        <p class="tertiary vera-error-hint">Please check that your device supports biometric authentication and try again.</p>
        <button id="vera-retry-btn" class="btn btn-primary btn-wide">Try Again</button>
      </div>
    `;

    document.getElementById('vera-retry-btn').addEventListener('click', handleExecuteHandshake);
  }

  /* ─────────────────────────────────────────────────────────────────────
     EVENT HANDLERS
     ───────────────────────────────────────────────────────────────────── */

  async function handleExecuteHandshake() {
    setState(STATES.PENDING);

    try {
      const result = await window.VERA.verify({
        serverVerification: true
      });
      setState(STATES.SUCCESS, result);
    } catch (error) {
      setState(STATES.ERROR, error);
    }
  }

  function handleReset() {
    setState(STATES.IDLE);
  }

  /* ─────────────────────────────────────────────────────────────────────
     UTILITIES
     ───────────────────────────────────────────────────────────────────── */

  function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
      showNotification('Copied to clipboard', 'success');
    }).catch(() => {
      showNotification('Failed to copy', 'error');
    });
  }

  function shareVerification(result) {
    if (navigator.share) {
      navigator.share({
        title: 'VERA Verified Human',
        text: `I verified my humanity using VERA. Session: ${result.sessionId}`,
        url: window.location.href
      }).catch(err => console.log('Share failed:', err));
    } else {
      showNotification('Share not supported on this device', 'info');
    }
  }

  function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `vera-notification vera-notification-${type}`;
    notification.textContent = message;
    document.body.appendChild(notification);

    setTimeout(() => {
      notification.classList.add('visible');
    }, 10);

    setTimeout(() => {
      notification.classList.remove('visible');
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  }

  function escapeHtml(text) {
    const map = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, m => map[m]);
  }

  /* ─────────────────────────────────────────────────────────────────────
     PUBLIC API
     ───────────────────────────────────────────────────────────────────── */

  global.VERA_UI = {
    init: function() {
      setState(STATES.IDLE);
    },
    setState: setState,
    getState: () => currentState,
    getResult: () => currentResult
  };

})(window);

/* ─────────────────────────────────────────────────────────────────────────
   AUTO-INIT ON DOCUMENT READY
   ───────────────────────────────────────────────────────────────────────── */

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    if (window.VERA_UI) {
      window.VERA_UI.init();
    }
  });
} else {
  if (window.VERA_UI) {
    window.VERA_UI.init();
  }
}
