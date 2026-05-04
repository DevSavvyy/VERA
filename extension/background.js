/**
 * VERA Human Lens — Service Worker
 * Handles background tasks and inter-script communication.
 */

// Listen for messages from content scripts or popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'checkVERAsStatus') {
    // Check if a page has VERA verification
    checkPageStatus(sender.tab.id, sendResponse);
  }
});

// Icon badge update when VERA-verified content is found
function updateIconForVerifiedContent(tabId) {
  chrome.action.setBadgeBackgroundColor({ color: '#10B981', tabId: tabId });
  chrome.action.setBadgeText({ text: '✓', tabId: tabId });
}

function clearIconBadge(tabId) {
  chrome.action.setBadgeText({ text: '', tabId: tabId });
}

// Check page status
function checkPageStatus(tabId, callback) {
  chrome.tabs.sendMessage(tabId, { action: 'getVERAStatus' }, (response) => {
    if (chrome.runtime.lastError) {
      callback({ status: 'no-content' });
    } else {
      callback(response || { status: 'no-content' });
    }
  });
}

// Log initialization
console.log('[VERA Service Worker] Initialized');
