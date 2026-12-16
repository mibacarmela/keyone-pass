const SETTINGS_KEY = 'keyone_bridge_settings';

async function getSettings() {
  const d = await chrome.storage.local.get(SETTINGS_KEY);
  return d[SETTINGS_KEY] || { bridgeUrl: '', token: '', connected: false };
}
async function setSettings(v) { await chrome.storage.local.set({ [SETTINGS_KEY]: v }); }

async function api(path) {
  const s = await getSettings();
  if (!s.bridgeUrl || !s.token) throw new Error('Missing bridge URL/token');
  const res = await fetch(`${s.bridgeUrl.replace(/\/$/, '')}${path}`, { headers: { 'X-KeyOne-Token': s.token } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

async function getActiveDomain() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url) return '';
  try { return new URL(tab.url).hostname.replace(/^www\./,''); } catch { return ''; }
}

function setStatus(msg, type='muted') {
  const el = document.getElementById('status');
  const icon = type === 'ok' ? '<span class="success-check">✓</span>' : type === 'bad' ? '<span class="error-x">!</span>' : type === 'loading' ? '<span class="spinner"></span>' : '';
  el.className = 'status ' + (type === 'ok' ? 'ok' : type === 'bad' ? 'bad' : 'muted') + ' fade-in';
  el.innerHTML = icon + `<span>${msg}</span>`;
}
function setTop(connected) {
  const pill = document.getElementById('topPill');
  const text = document.getElementById('topPillText');
  pill.className = 'pill ' + (connected ? 'ok' : 'bad');
  text.textContent = connected ? 'Connected' : 'Disconnected';
}
function showConnected(connected, meta='') {
  document.getElementById('setupCard').classList.toggle('hidden', connected);
  const card = document.getElementById('connectedCard');
  card.classList.toggle('hidden', !connected);
  if (connected) { card.classList.add('fade-in'); document.getElementById('connectedMeta').textContent = meta || 'Desktop bridge is paired.'; }
  setTop(connected);
}

async function testAndLoad(saveConnected=false) {
  setStatus('Connecting...', 'loading');
  try {
    const s = await api('/status');
    const ok = !!s.ok;
    const unlocked = !!s.unlocked;
    if (saveConnected && ok) {
      const cur = await getSettings();
      await setSettings({ ...cur, connected: true });
    }
    showConnected(true, unlocked ? 'Connected. Vault unlocked and ready.' : 'Connected. Unlock KeyOne Pass desktop to autofill.');
    setStatus(unlocked ? 'Connected successfully. Vault is unlocked.' : 'Connected, but desktop vault is locked.', unlocked ? 'ok' : 'bad');
    await loadMatches();
    return true;
  } catch (e) {
    const cur = await getSettings();
    await setSettings({ ...cur, connected: false });
    showConnected(false);
    setStatus('Connection failed. Check URL/token and make sure KeyOne Pass is running.', 'bad');
    document.getElementById('list').innerHTML = '<span class="muted">Connect to desktop app first.</span>';
    return false;
  }
}

async function loadMatches() {
  const list = document.getElementById('list');
  list.innerHTML = '<span class="muted">Loading...</span>';
  try {
    const domain = await getActiveDomain();
    if (!domain) { list.innerHTML = '<span class="muted">No active site.</span>'; return; }
    const data = await api(`/credentials?domain=${encodeURIComponent(domain)}`);
    const items = data.items || [];
    if (data.locked) { list.innerHTML = '<span class="muted">Vault is locked. Unlock KeyOne Pass desktop app.</span>'; return; }
    if (!items.length) { list.innerHTML = `<span class="muted">No credentials for ${domain}.</span>`; return; }
    list.innerHTML = '';
    items.forEach((item) => {
      const div = document.createElement('div');
      div.className = 'item fade-in';
      div.innerHTML = `<div><div class="item-title">${escapeHtml(item.title || item.domain || domain)}</div><div class="muted">${escapeHtml(item.username || '(no username)')}</div></div>`;
      const btn = document.createElement('button');
      btn.textContent = 'Fill';
      btn.style.marginTop = '0';
      btn.onclick = async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab?.id) return;
        await chrome.tabs.sendMessage(tab.id, { type: 'KEYONE_FILL', credential: item });
        btn.textContent = 'Filled ✓';
        btn.style.background = '#16865a';
        setTimeout(() => window.close(), 350);
      };
      div.appendChild(btn);
      list.appendChild(div);
    });
  } catch (e) {
    list.innerHTML = '<span class="muted">Cannot load credentials. Connect and unlock KeyOne Pass.</span>';
  }
}

function escapeHtml(s){ return String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }

document.getElementById('connect').addEventListener('click', async () => {
  const btn = document.getElementById('connect');
  btn.disabled = true; btn.textContent = 'Connecting...';
  await setSettings({
    bridgeUrl: document.getElementById('bridgeUrl').value.trim(),
    token: document.getElementById('token').value.trim(),
    connected: false,
  });
  await testAndLoad(true);
  btn.disabled = false; btn.textContent = 'Connect';
});

document.getElementById('changeConnection').addEventListener('click', async () => {
  const s = await getSettings();
  showConnected(false);
  document.getElementById('bridgeUrl').value = s.bridgeUrl || '';
  document.getElementById('token').value = s.token || '';
  setStatus('Edit connection details.', 'muted');
});

(async () => {
  const s = await getSettings();
  document.getElementById('bridgeUrl').value = s.bridgeUrl || '';
  document.getElementById('token').value = s.token || '';
  if (s.connected && s.bridgeUrl && s.token) {
    showConnected(true);
    await testAndLoad(false);
  } else {
    showConnected(false);
    setStatus('Enter bridge details from KeyOne Pass desktop settings.', 'muted');
  }
})();
