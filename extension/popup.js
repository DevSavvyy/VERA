/**
 * VERA Popup Script
 * Handles popup UI interactions
 */

document.addEventListener('DOMContentLoaded', () => {
  const verifyBtn = document.getElementById('verify-btn');
  const lensToggle = document.getElementById('lens-toggle');
  const statusBlock = document.getElementById('status-block');

  // Load lens toggle state
  chrome.storage.sync.get('lensEnabled', (data) => {
    const isEnabled = data.lensEnabled !== false;
    updateToggleUI(isEnabled);
  });

  // Verify button click
  verifyBtn.addEventListener('click', () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0];
      // Open VERA verification page in new tab
      chrome.tabs.create({
        url: 'https://vera-protocol.io/verify',
        active: true
      });
    });
  });

  // Toggle lens on/off
  lensToggle.addEventListener('click', () => {
    chrome.storage.sync.get('lensEnabled', (data) => {
      const isEnabled = data.lensEnabled !== false;
      const newState = !isEnabled;
      chrome.storage.sync.set({ lensEnabled: newState });
      updateToggleUI(newState);
    });
  });

  // Check current page status
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    chrome.tabs.sendMessage(tab.id, { action: 'getVERAStatus' }, (response) => {
      if (response && response.verified) {
        statusBlock.classList.remove('status-unverified');
        statusBlock.classList.add('status-verified');
        statusBlock.innerHTML = `
          <div class="status-label">Page Status</div>
          <div class="status-value">Verified</div>
        `;
      }
    });
  });

  function updateToggleUI(isEnabled) {
    if (isEnabled) {
      lensToggle.classList.add('on');
    } else {
      lensToggle.classList.remove('on');
    }
  }
});
