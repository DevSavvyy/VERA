/**
 * VERA Human Lens — Content Script
 * Scans the page for VERA verification metadata and highlights verified human content.
 *
 * Detection methods:
 * 1. <meta name="vera-verified" content="TOKEN">
 * 2. data-vera-token="TOKEN" attributes
 * 3. X-VERA-Token HTTP headers (via background script)
 */

(function() {
  'use strict';

  const VERA_BADGE_COLOR = '#10B981';
  const VERA_BADGE_SIZE = '32px';

  /* ─────────────────────────────────────────────────────────────────────
     INJECT STYLES
     ───────────────────────────────────────────────────────────────────── */

  function injectStyles() {
    if (document.getElementById('vera-lens-styles')) return;

    const style = document.createElement('style');
    style.id = 'vera-lens-styles';
    style.textContent = `
      .vera-badge-wrapper {
        position: absolute;
        top: 8px;
        right: 8px;
        z-index: 10000;
      }

      .vera-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 10px;
        background: ${VERA_BADGE_COLOR};
        color: white;
        border-radius: 4px;
        font-family: 'IBM Plex Mono', monospace;
        font-size: 11px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
        user-select: none;
        cursor: pointer;
        transition: all 150ms ease;
      }

      .vera-badge:hover {
        box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
        transform: scale(1.05);
      }

      .vera-verified {
        border: 2px solid ${VERA_BADGE_COLOR} !important;
        box-shadow: 0 0 16px rgba(16, 185, 129, 0.2), inset 0 0 16px rgba(16, 185, 129, 0.05) !important;
        border-radius: 6px !important;
        position: relative;
      }

      .vera-toast {
        position: fixed;
        bottom: 20px;
        right: 20px;
        background: ${VERA_BADGE_COLOR};
        color: white;
        padding: 16px 20px;
        border-radius: 6px;
        font-family: system-ui, sans-serif;
        font-size: 14px;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
        z-index: 999999;
        animation: slideIn 300ms ease-out;
      }

      @keyframes slideIn {
        from {
          transform: translateY(100px);
          opacity: 0;
        }
        to {
          transform: translateY(0);
          opacity: 1;
        }
      }

      .vera-icon {
        display: inline-block;
        width: 14px;
        height: 14px;
        background: currentColor;
        clip-path: polygon(100% 0%, 0% 100%, 100% 100%);
      }
    `;
    document.head.appendChild(style);
  }

  /* ─────────────────────────────────────────────────────────────────────
     CREATE BADGE ELEMENT
     ───────────────────────────────────────────────────────────────────── */

  function createBadge(token) {
    const badge = document.createElement('div');
    badge.className = 'vera-badge';
    badge.innerHTML = '✓ VERA Verified';
    badge.title = `VERA Verified Human\nToken: ${token.substring(0, 20)}...`;
    badge.addEventListener('click', (e) => {
      e.stopPropagation();
      showTokenModal(token);
    });
    return badge;
  }

  /* ─────────────────────────────────────────────────────────────────────
     SCAN FOR METADATA
     ───────────────────────────────────────────────────────────────────── */

  function scanPageForVERA() {
    // Method 1: Check <meta> tag
    const metaTag = document.querySelector('meta[name="vera-verified"]');
    if (metaTag) {
      const token = metaTag.getAttribute('content');
      if (token) {
        markPageAsVerified(token);
      }
    }

    // Method 2: Scan for data-vera-token attributes
    const elementsWithToken = document.querySelectorAll('[data-vera-token]');
    elementsWithToken.forEach(element => {
      const token = element.getAttribute('data-vera-token');
      if (token && !element.classList.contains('vera-verified')) {
        element.classList.add('vera-verified');

        if (element.style.position !== 'absolute' && element.style.position !== 'fixed') {
          element.style.position = 'relative';
        }

        const badgeWrapper = document.createElement('div');
        badgeWrapper.className = 'vera-badge-wrapper';
        badgeWrapper.appendChild(createBadge(token));
        element.appendChild(badgeWrapper);
      }
    });
  }

  function markPageAsVerified(token) {
    document.documentElement.classList.add('vera-verified-page');
    showToast(`This page is VERA Verified Human Origin`, 3000);
  }

  /* ─────────────────────────────────────────────────────────────────────
     UI UTILITIES
     ───────────────────────────────────────────────────────────────────── */

  function showToast(message, duration = 2000) {
    const toast = document.createElement('div');
    toast.className = 'vera-toast';
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(100px)';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }

  function showTokenModal(token) {
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000000;
      font-family: system-ui, sans-serif;
    `;

    const box = document.createElement('div');
    box.style.cssText = `
      background: white;
      border-radius: 8px;
      padding: 24px;
      max-width: 500px;
      width: 90%;
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
    `;

    box.innerHTML = `
      <h2 style="margin: 0 0 16px 0; font-size: 18px; color: #0F172A;">VERA Token</h2>
      <p style="color: #64748B; margin: 0 0 16px 0;">This content has been verified as human-origin.</p>
      <textarea readonly style="
        width: 100%;
        padding: 12px;
        font-family: 'Monaco', monospace;
        font-size: 11px;
        border: 1px solid #E2E8F0;
        border-radius: 4px;
        background: #F8FAFC;
        color: #0F172A;
        resize: vertical;
        height: 80px;
      ">${token}</textarea>
      <div style="margin-top: 16px; display: flex; gap: 8px;">
        <button id="vera-copy-btn" style="
          flex: 1;
          padding: 10px 16px;
          background: #10B981;
          color: white;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          font-weight: 500;
        ">Copy Token</button>
        <button id="vera-close-btn" style="
          flex: 1;
          padding: 10px 16px;
          background: #F1F5F9;
          color: #0F172A;
          border: 1px solid #E2E8F0;
          border-radius: 4px;
          cursor: pointer;
          font-weight: 500;
        ">Close</button>
      </div>
    `;

    modal.appendChild(box);
    document.body.appendChild(modal);

    document.getElementById('vera-copy-btn').addEventListener('click', () => {
      navigator.clipboard.writeText(token);
      showToast('Token copied to clipboard');
      modal.remove();
    });

    document.getElementById('vera-close-btn').addEventListener('click', () => {
      modal.remove();
    });

    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });
  }

  /* ─────────────────────────────────────────────────────────────────────
     MUTATION OBSERVER — Watch for dynamic content
     ───────────────────────────────────────────────────────────────────── */

  function setupMutationObserver() {
    const observer = new MutationObserver((mutations) => {
      // Check if any added nodes might have VERA data
      let shouldScan = false;
      for (const mutation of mutations) {
        if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
          shouldScan = true;
          break;
        }
      }
      if (shouldScan) {
        scanPageForVERA();
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  /* ─────────────────────────────────────────────────────────────────────
     INITIALIZATION
     ───────────────────────────────────────────────────────────────────── */

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      injectStyles();
      scanPageForVERA();
      setupMutationObserver();
    });
  } else {
    injectStyles();
    scanPageForVERA();
    setupMutationObserver();
  }

  console.log('[VERA Lens] Human verification scanner active. Looking for VERA-verified content...');

})();
