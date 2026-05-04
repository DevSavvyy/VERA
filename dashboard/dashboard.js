/**
 * VERA Developer Console — Dashboard Logic
 * Handles authentication, API calls, and UI state management
 */

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';

// Get Supabase credentials from window (set in HTML meta tags or from config)
const SUPABASE_URL = window.location.hostname === 'localhost'
  ? 'http://localhost:3000' // Local dev
  : 'https://' + window.location.hostname;

// This will be overridden by actual environment variables at deploy time
const SUPABASE_ANON_KEY = 'SUPABASE_ANON_KEY_HERE'; // Placeholder

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null;
let currentSession = null;

/* ─────────────────────────────────────────────────────────────────────
   INITIALIZATION
   ───────────────────────────────────────────────────────────────────── */

async function init() {
  // Check existing session
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    console.error('Session check error:', error);
  }

  currentSession = data?.session;
  currentUser = data?.session?.user;

  if (currentUser) {
    showDashboard();
  } else {
    showAuthModal();
  }

  // Listen for auth changes
  supabase.auth.onAuthStateChange((event, session) => {
    currentSession = session;
    currentUser = session?.user;

    if (currentUser) {
      showDashboard();
      loadDashboardData();
    } else {
      showAuthModal();
    }
  });
}

/* ─────────────────────────────────────────────────────────────────────
   UI STATE
   ───────────────────────────────────────────────────────────────────── */

function showAuthModal() {
  document.getElementById('auth-modal').classList.remove('hidden');
  document.getElementById('dashboard').classList.add('hidden');
}

function showDashboard() {
  document.getElementById('auth-modal').classList.add('hidden');
  document.getElementById('dashboard').classList.remove('hidden');
  document.getElementById('user-email').textContent = currentUser?.email || '';
  document.getElementById('settings-email').textContent = currentUser?.email || '';
  if (currentUser?.created_at) {
    document.getElementById('settings-created').textContent = new Date(currentUser.created_at).toLocaleDateString();
  }
}

/* ─────────────────────────────────────────────────────────────────────
   AUTHENTICATION
   ───────────────────────────────────────────────────────────────────── */

// Magic Link Auth
document.getElementById('magic-link-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('magic-link-email').value;
  const messageEl = document.getElementById('magic-link-message');

  try {
    const { error } = await supabase.auth.signInWithOtp({ email });
    if (error) {
      messageEl.textContent = `Error: ${error.message}`;
      messageEl.className = 'auth-message error';
    } else {
      messageEl.textContent = '✓ Check your email for the sign-in link!';
      messageEl.className = 'auth-message success';
    }
  } catch (err) {
    messageEl.textContent = `Error: ${err.message}`;
    messageEl.className = 'auth-message error';
  }
});

// Password Auth
let isSigningUp = false;

document.getElementById('auth-mode-toggle')?.addEventListener('change', (e) => {
  isSigningUp = e.target.checked;
  const text = isSigningUp ? 'Already have an account? Sign in' : "Don't have an account? Create one";
  document.getElementById('auth-mode-text').textContent = text;
  document.getElementById('password-submit').textContent = isSigningUp ? 'Create Account' : 'Sign In';
});

document.getElementById('password-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('password-email').value;
  const password = document.getElementById('password-input').value;
  const messageEl = document.getElementById('password-message');

  try {
    let result;
    if (isSigningUp) {
      result = await supabase.auth.signUp({ email, password });
    } else {
      result = await supabase.auth.signInWithPassword({ email, password });
    }

    if (result.error) {
      messageEl.textContent = `Error: ${result.error.message}`;
      messageEl.className = 'auth-message error';
    } else {
      messageEl.textContent = isSigningUp ? '✓ Account created! Signing in...' : '✓ Signing in...';
      messageEl.className = 'auth-message success';
    }
  } catch (err) {
    messageEl.textContent = `Error: ${err.message}`;
    messageEl.className = 'auth-message error';
  }
});

// Tab Navigation
document.querySelectorAll('.tab-button').forEach(btn => {
  btn.addEventListener('click', (e) => {
    const tab = e.target.dataset.tab;
    document.querySelectorAll('.tab-button').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    e.target.classList.add('active');
    document.getElementById(`${tab}-tab`).classList.add('active');
  });
});

// Logout
document.getElementById('logout-btn')?.addEventListener('click', async () => {
  await supabase.auth.signOut();
});

/* ─────────────────────────────────────────────────────────────────────
   DASHBOARD DATA LOADING
   ───────────────────────────────────────────────────────────────────── */

async function loadDashboardData() {
  if (!currentSession) return;

  // Load stats
  try {
    const response = await fetch('/api/v1/usage/stats', {
      headers: {
        'Authorization': `Bearer ${currentSession.access_token}`
      }
    });
    const stats = await response.json();
    document.getElementById('stat-total').textContent = stats.total?.toLocaleString() || '0';
    document.getElementById('stat-last30').textContent = stats.last30days?.toLocaleString() || '0';
    document.getElementById('stat-success').textContent = stats.successRate + '%';
  } catch (err) {
    console.error('Failed to load stats:', err);
  }

  // Load keys
  try {
    const response = await fetch('/api/v1/keys/list', {
      headers: {
        'Authorization': `Bearer ${currentSession.access_token}`
      }
    });
    const data = await response.json();
    renderKeysList(data.keys || []);
  } catch (err) {
    console.error('Failed to load keys:', err);
  }
}

function renderKeysList(keys) {
  const listEl = document.getElementById('keys-list');
  if (!keys.length) {
    listEl.innerHTML = '<p class="placeholder-text">No API keys created yet. Create one to get started.</p>';
    return;
  }

  listEl.innerHTML = keys.map(key => `
    <div class="key-item">
      <div class="key-info">
        <div class="key-name">${key.name}</div>
        <div class="key-prefix mono">${key.key_prefix}••••••••</div>
        <div class="key-meta">
          Created: ${new Date(key.created_at).toLocaleDateString()}
          ${key.last_used_at ? ' • Last used: ' + new Date(key.last_used_at).toLocaleDateString() : ' • Never used'}
        </div>
      </div>
      <div class="key-status">
        <span class="badge ${key.is_active ? 'active' : 'revoked'}">
          ${key.is_active ? '✓ Active' : '✗ Revoked'}
        </span>
      </div>
      ${key.is_active ? `
        <button class="btn btn-secondary btn-sm" onclick="revokeKey('${key.id}')">Revoke</button>
      ` : ''}
    </div>
  `).join('');
}

/* ─────────────────────────────────────────────────────────────────────
   API KEY MANAGEMENT
   ───────────────────────────────────────────────────────────────────── */

document.getElementById('create-key-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('key-name').value;

  if (!currentSession) {
    alert('Not authenticated');
    return;
  }

  try {
    const response = await fetch('/api/v1/keys/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${currentSession.access_token}`
      },
      body: JSON.stringify({ name })
    });

    const result = await response.json();

    if (!response.ok) {
      alert(`Error: ${result.error}`);
      return;
    }

    // Show key once
    alert(`Your new API key:\n\n${result.key}\n\n⚠️ Copy this now — it won't be shown again!`);
    document.getElementById('key-name').value = '';
    document.getElementById('integration-key').textContent = result.key;
    loadDashboardData();
  } catch (err) {
    alert(`Error: ${err.message}`);
  }
});

window.revokeKey = async function(keyId) {
  if (!confirm('Are you sure? This key will immediately stop working.')) {
    return;
  }

  if (!currentSession) {
    alert('Not authenticated');
    return;
  }

  try {
    const response = await fetch('/api/v1/keys/revoke', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${currentSession.access_token}`
      },
      body: JSON.stringify({ keyId })
    });

    if (!response.ok) {
      const err = await response.json();
      alert(`Error: ${err.error}`);
      return;
    }

    alert('Key revoked successfully');
    loadDashboardData();
  } catch (err) {
    alert(`Error: ${err.message}`);
  }
};

/* ─────────────────────────────────────────────────────────────────────
   SECTION NAVIGATION
   ───────────────────────────────────────────────────────────────────── */

document.querySelectorAll('.nav-link').forEach(link => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    const section = e.currentTarget.dataset.section;

    document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
    document.querySelectorAll('.content-section').forEach(s => s.classList.remove('active'));

    e.currentTarget.classList.add('active');
    document.getElementById(section).classList.add('active');
  });
});

/* ─────────────────────────────────────────────────────────────────────
   UTILITIES
   ───────────────────────────────────────────────────────────────────── */

window.copyIntegrationSnippet = function() {
  const key = document.getElementById('integration-key').textContent;
  const snippet = `<script
  src="https://cdn.vera-protocol.io/sdk/vera.min.js"
  data-vera-key="${key}"
  async>
</script>`;

  navigator.clipboard.writeText(snippet).then(() => {
    alert('✓ Snippet copied to clipboard!');
  }).catch(() => {
    alert('Failed to copy. Please copy manually.');
  });
};

/* ─────────────────────────────────────────────────────────────────────
   START
   ───────────────────────────────────────────────────────────────────── */

init();
