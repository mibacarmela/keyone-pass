(() => {
  const SETTINGS_KEY = 'keyone_bridge_settings';
  const BTN_ID = 'keyone-pass-inline-btn';
  const PROMPT_ID = 'keyone-pass-save-prompt';

  function getDomain() { return location.hostname.replace(/^www\./, ''); }
  function visible(el) { return !!(el && el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden'); }
  function findPasswordField() {
    const fields = Array.from(document.querySelectorAll('input[type="password"]')).filter(visible);
    // prefer one with a value or the first visible
    return fields.find(f => f.value) || fields[0] || null;
  }
  function findUsernameField(password) {
    const form = password?.form || document;
    const candidates = Array.from(form.querySelectorAll('input:not([type="password"]):not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]):not([type="file"])'))
      .filter((el) => el !== password && visible(el));
    const score = (el) => {
      const type = (el.getAttribute('type') || '').toLowerCase();
      const name = (el.getAttribute('name') || '').toLowerCase();
      const id = (el.getAttribute('id') || '').toLowerCase();
      const ac = (el.getAttribute('autocomplete') || '').toLowerCase();
      const ph = (el.getAttribute('placeholder') || '').toLowerCase();
      const hay = `${name} ${id} ${ac} ${ph}`;
      let s = 0;
      if (type === 'email') s += 100;
      if (ac.includes('username') || ac === 'email') s += 90;
      if (/(email|e-mail|mail)/.test(hay)) s += 80;
      if (/(user|login|identifier|account)/.test(hay)) s += 70;
      if (type === 'text' || type === '') s += 10;
      if (/(name|first|last|full)/.test(hay)) s -= 40;
      // prefer fields closer before password
      return s;
    };
    let best = null;
    let bestScore = -999;
    for (const el of candidates) {
      const sc = score(el);
      if (sc > bestScore) { best = el; bestScore = sc; }
    }
    // if best looks irrelevant (e.g. only name field), still return it only when score is decent; else null
    if (best && bestScore >= 10) return best;
    return candidates.find((el) => (el.getAttribute('type') || '').toLowerCase() === 'email') || null;
  }
  function extensionAlive() {
    try { return !!(chrome && chrome.runtime && chrome.runtime.id); } catch { return false; }
  }
  async function getSettings() {
    if (!extensionAlive()) return { bridgeUrl: '', token: '' };
    try {
      const d = await chrome.storage.local.get(SETTINGS_KEY);
      return d[SETTINGS_KEY] || { bridgeUrl: '', token: '' };
    } catch {
      return { bridgeUrl: '', token: '' };
    }
  }
  async function getMatches() {
    const s = await getSettings();
    if (!s.bridgeUrl || !s.token) return { ok:false, reason:'not_configured', items:[] };
    try {
      const res = await fetch(`${s.bridgeUrl.replace(/\/$/, '')}/credentials?domain=${encodeURIComponent(getDomain())}`, { headers: { 'X-KeyOne-Token': s.token } });
      if (res.status === 401) return { ok:false, reason:'unauthorized', items:[] };
      const data = await res.json();
      return { ok: !!data.ok, locked: !!data.locked, items: Array.isArray(data.items) ? data.items : [] };
    } catch { return { ok:false, reason:'offline', items:[] }; }
  }
  function fill(fields, cred) {
    if (fields.user && cred.username) {
      fields.user.focus(); fields.user.value = cred.username;
      fields.user.dispatchEvent(new Event('input', {bubbles:true})); fields.user.dispatchEvent(new Event('change', {bubbles:true}));
    }
    if (fields.pass && cred.password) {
      fields.pass.focus(); fields.pass.value = cred.password;
      fields.pass.dispatchEvent(new Event('input', {bubbles:true})); fields.pass.dispatchEvent(new Event('change', {bubbles:true}));
    }
  }

  let currentPass = null;
  let btn = null;
  let lastMatchesKey = '';

  function removeBtn() {
    if (btn) { btn.remove(); btn = null; }
    const old = document.getElementById(BTN_ID);
    if (old) old.remove();
    currentPass = null;
  }

  function placeBtn(pass) {
    if (!btn || !pass) return;
    const rect = pass.getBoundingClientRect();
    if (!rect.width && !rect.height) return;
    const top = window.scrollY + rect.top + Math.max(4, (rect.height - 30) / 2);
    const left = window.scrollX + rect.right - 92;
    const t = `${Math.round(top)}px`; const l = `${Math.round(left)}px`;
    if (btn.style.top !== t) btn.style.top = t;
    if (btn.style.left !== l) btn.style.left = l;
  }

  async function mount(force=false) {
    const pass = findPasswordField();
    if (!pass) { removeBtn(); return; }
    if (!force && btn && currentPass === pass && document.body.contains(btn)) {
      placeBtn(pass);
      return;
    }
    const result = await getMatches();
    if (!result.items || result.items.length === 0) { removeBtn(); return; }
    const key = getDomain() + '|' + result.items.map(i => i.id || i.username).join(',');
    if (!force && btn && currentPass === pass && lastMatchesKey === key && document.body.contains(btn)) {
      placeBtn(pass); return;
    }
    removeBtn();
    currentPass = pass;
    lastMatchesKey = key;
    btn = document.createElement('button');
    btn.id = BTN_ID;
    btn.type = 'button';
    btn.textContent = 'ðŸ” KeyOne';
    btn.title = 'Fill with KeyOne Pass';
    Object.assign(btn.style, {
      position:'absolute', zIndex:'2147483647', padding:'6px 10px', borderRadius:'8px', border:'1px solid #dbe3ee',
      background:'#14243A', color:'#fff', fontSize:'12px', fontWeight:'600', cursor:'pointer',
      boxShadow:'0 6px 16px rgba(20,36,58,.18)', transition:'background .18s ease, opacity .18s ease, transform .18s ease', willChange:'top,left'
    });
    placeBtn(pass);
    const closeChooser = () => { const m = document.getElementById('keyone-chooser'); if (m) m.remove(); };
    const openChooser = (items) => {
      closeChooser();
      const menu = document.createElement('div');
      menu.id = 'keyone-chooser';
      Object.assign(menu.style, { position:'absolute', zIndex:'2147483647', minWidth:'220px', maxWidth:'320px', background:'#fff', border:'1px solid #dbe3ee', borderRadius:'10px', boxShadow:'0 12px 28px rgba(20,36,58,.18)', padding:'6px', fontFamily:'Inter,Arial,sans-serif' });
      const rect = btn.getBoundingClientRect();
      menu.style.top = `${window.scrollY + rect.bottom + 6}px`;
      menu.style.left = `${window.scrollX + rect.left - 120}px`;
      const title = document.createElement('div');
      title.textContent = 'Choose account';
      Object.assign(title.style, { fontSize:'11px', color:'#6b7a8d', padding:'6px 8px', fontWeight:'600' });
      menu.appendChild(title);
      items.forEach((cred) => {
        const item = document.createElement('button');
        item.type = 'button';
        Object.assign(item.style, { display:'block', width:'100%', textAlign:'left', padding:'8px', border:'0', background:'transparent', borderRadius:'8px', cursor:'pointer' });
        item.onmouseenter = () => item.style.background = '#f5f8fc';
        item.onmouseleave = () => item.style.background = 'transparent';
        item.innerHTML = `<div style="font:600 12px Inter,Arial,sans-serif;color:#172536;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(cred.username || '(no username)')}</div><div style="font:11px Inter,Arial,sans-serif;color:#6b7a8d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(cred.title || cred.domain || '')}</div>`;
        item.onclick = (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          fill({ user: findUsernameField(pass), pass }, cred);
          closeChooser();
          btn.textContent = '✓ Filled';
          btn.style.background = '#16865a';
          setTimeout(() => { if(btn){ btn.textContent = '🔐 KeyOne'; btn.style.background = '#14243A'; } }, 1200);
        };
        menu.appendChild(item);
      });
      document.body.appendChild(menu);
      setTimeout(() => {
        const onDoc = (ev) => { if (!menu.contains(ev.target) && ev.target !== btn) { closeChooser(); document.removeEventListener('mousedown', onDoc, true); } };
        document.addEventListener('mousedown', onDoc, true);
      }, 0);
    };

    btn.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      const existing = document.getElementById('keyone-chooser');
      if (existing) { existing.remove(); return; }
      btn.textContent = '...';
      const r = await getMatches();
      if (!r.items || !r.items.length) {
        btn.textContent = r.locked ? 'Locked' : 'No match';
        btn.style.background = '#d64c4c';
        setTimeout(() => { if(btn){ btn.textContent = 'ðŸ” KeyOne'; btn.style.background = '#14243A'; } }, 1200);
        return;
      }
      btn.textContent = 'ðŸ” KeyOne'; btn.style.background = '#14243A';
      if (r.items.length === 1) {
        const cred = r.items[0];
        fill({ user: findUsernameField(pass), pass }, cred);
        btn.textContent = 'âœ“ Filled';
        btn.style.background = '#16865a';
        setTimeout(() => { if(btn){ btn.textContent = 'ðŸ” KeyOne'; btn.style.background = '#14243A'; } }, 1200);
        return;
      }
      openChooser(r.items);
    });
    document.body.appendChild(btn);
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'KEYONE_FILL' && msg.credential) {
      const pass = findPasswordField();
      fill({ user: findUsernameField(pass), pass }, msg.credential);
    }
  });

  // ---------- Save prompt ----------
  let lastPromptKey = '';
  function removePrompt() { const p = document.getElementById(PROMPT_ID); if (p) p.remove(); }

  function showPrompt({ title, url, username, password }) {
    const key = `${getDomain()}|${username}|${password}`;
    if (key === lastPromptKey) return;
    lastPromptKey = key;
    removePrompt();
    const wrap = document.createElement('div');
    wrap.id = PROMPT_ID;
    wrap.innerHTML = `
      <div style="display:flex;align-items:flex-start;gap:10px;">
        <div style="width:34px;height:34px;border-radius:10px;background:#14243A;color:#fff;display:flex;align-items:center;justify-content:center;font-size:16px;flex:0 0 auto;">ðŸ”</div>
        <div style="flex:1;min-width:0;">
          <div style="font:600 13px Inter,Arial,sans-serif;color:#172536;">Save password to KeyOne?</div>
          <div id="keyone-save-sub" style="margin-top:3px;font:12px Inter,Arial,sans-serif;color:#66758a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(username || getDomain())} Â· ${escapeHtml(getDomain())}</div>
        </div>
      </div>
      <div id="keyone-save-actions" style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
        <button id="keyone-save-no" style="padding:8px 10px;border-radius:8px;border:1px solid #e5eaf0;background:#fff;color:#172536;font:600 12px Inter,Arial,sans-serif;cursor:pointer;">Not now</button>
        <button id="keyone-save-yes" style="padding:8px 10px;border-radius:8px;border:0;background:#246bce;color:#fff;font:600 12px Inter,Arial,sans-serif;cursor:pointer;">Save securely</button>
      </div>
      <div id="keyone-save-status" style="display:none;margin-top:10px;font:12px Inter,Arial,sans-serif;"></div>
    `;
    Object.assign(wrap.style, {
      position:'fixed', right:'16px', top:'16px', width:'340px', zIndex:'2147483647', background:'#fff', color:'#172536',
      border:'1px solid #e5eaf0', borderRadius:'14px', padding:'14px', boxShadow:'0 16px 40px rgba(20,36,58,.16)',
      fontFamily:'Inter,Arial,sans-serif', opacity:'0', transform:'translateY(-8px) scale(.98)', transition:'opacity .2s ease, transform .2s ease'
    });
    document.body.appendChild(wrap);
    requestAnimationFrame(() => { wrap.style.opacity='1'; wrap.style.transform='translateY(0) scale(1)'; });

    const status = wrap.querySelector('#keyone-save-status');
    const actions = wrap.querySelector('#keyone-save-actions');
    const closeLater = (ms=1400) => setTimeout(() => { wrap.style.opacity='0'; wrap.style.transform='translateY(-8px) scale(.98)'; setTimeout(removePrompt, 200); }, ms);

    wrap.querySelector('#keyone-save-no').onclick = () => { removePrompt(); };
    wrap.querySelector('#keyone-save-yes').onclick = async () => {
      const yes = wrap.querySelector('#keyone-save-yes');
      yes.textContent = 'Saving...'; yes.disabled = true;
      try {
        const s = await getSettings();
        if (!s.bridgeUrl || !s.token) throw new Error('not_connected');
        const res = await fetch(`${s.bridgeUrl.replace(/\/$/, '')}/credentials/save`, {
          method:'POST',
          headers: { 'Content-Type':'application/json', 'X-KeyOne-Token': s.token },
          body: JSON.stringify({ title: title || getDomain(), url, username, password })
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 423 || data.locked) throw new Error('locked');
        if (!res.ok || data.ok === false) throw new Error(data.error || 'save_failed');
        actions.style.display = 'none';
        status.style.display = 'flex';
        status.style.alignItems = 'center';
        status.style.gap = '8px';
        status.style.color = '#16865a';
        status.innerHTML = '<span style="width:18px;height:18px;border-radius:50%;background:#16865a;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:11px;">âœ“</span><span>Saved securely to KeyOne Pass.</span>';
        closeLater(1300);
        setTimeout(() => { mount(true).catch(()=>{}); }, 300);
      } catch (e) {
        actions.style.display = 'none';
        status.style.display = 'flex';
        status.style.alignItems = 'center';
        status.style.gap = '8px';
        status.style.color = '#d64c4c';
        const raw = String(e && e.message || '');
        const msg = raw === 'locked' ? 'Vault is locked. Unlock KeyOne Pass desktop, then try again.'
          : raw === 'not_connected' ? 'Extension not connected. Open popup and connect.'
          : (raw && raw !== 'save_failed' ? raw : 'Could not save. Check desktop app connection.');
        status.innerHTML = '<span style="width:18px;height:18px;border-radius:50%;background:#d64c4c;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:11px;">!</span><span>'+escapeHtml(msg)+'</span>';
        setTimeout(() => { actions.style.display='flex'; status.style.display='none'; yes.textContent='Save securely'; yes.disabled=false; }, 1800);
      }
    };
  }

  function escapeHtml(s){ return String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }

  async function maybeOfferSave(passwordValue, usernameValue) {
    const password = (passwordValue || '').trim();
    if (!password || password.length < 1) return;
    const username = (usernameValue || '').trim();
    const s = await getSettings();
    if (!s.bridgeUrl || !s.token) return; // only when connected

    // avoid offering when it's already saved with same username+password
    const matches = await getMatches();
    if (matches && matches.items && matches.items.some(i => (i.username || '') === username && (i.password || '') === password)) {
      return;
    }
    showPrompt({ title: document.title || getDomain(), url: location.href, username, password });
  }

  function captureAndOffer() {
    const pass = findPasswordField();
    if (!pass || !pass.value) return;
    const user = findUsernameField(pass);
    maybeOfferSave(pass.value, user ? user.value : '').catch(()=>{});
  }

  // Detect form submits
  document.addEventListener('submit', (e) => {
    try {
      const form = e.target;
      if (!(form instanceof HTMLFormElement)) return;
      const pass = Array.from(form.querySelectorAll('input[type="password"]')).find(f => visible(f) && f.value) || form.querySelector('input[type="password"]');
      if (!pass || !pass.value) return;
      const user = findUsernameField(pass);
      // capture immediately (page may navigate)
      maybeOfferSave(pass.value, user ? user.value : '').catch(()=>{});
    } catch {}
  }, true);

  // Detect click on common login buttons
  document.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target.closest('button, input[type="submit"], input[type="button"], [role="button"]') : null;
    if (!el) return;
    const text = ((el.textContent || '') + ' ' + (el.getAttribute('value') || '') + ' ' + (el.getAttribute('aria-label') || '')).toLowerCase();
    const looksLikeLogin = /(log\s*in|sign\s*in|continue|next|submit|×”×ª×—×‘×¨|×›× ×™×¡×”)/i.test(text);
    if (!looksLikeLogin) return;
    setTimeout(captureAndOffer, 350);
  }, true);

  // Enter key in password field
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const t = e.target;
    if (!(t instanceof HTMLInputElement)) return;
    if (t.type !== 'password') return;
    setTimeout(captureAndOffer, 350);
  }, true);

  let t = null;
  const schedule = () => { if (!extensionAlive()) return; clearTimeout(t); t = setTimeout(() => { mount(false).catch(()=>{}); }, 350); };
  const obs = new MutationObserver((mutations) => {
    if (!extensionAlive()) { obs.disconnect(); return; }
    for (const m of mutations) {
      if (m.target === btn || (btn && btn.contains(m.target))) return;
      if ([...m.addedNodes].some(n => n === btn) || [...m.removedNodes].some(n => n === btn)) return;
    }
    schedule();
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('scroll', () => { if (btn && currentPass) placeBtn(currentPass); }, { passive:true });
  window.addEventListener('resize', () => { if (btn && currentPass) placeBtn(currentPass); }, { passive:true });

  setTimeout(() => { if (extensionAlive()) mount(true).catch(()=>{}); }, 400);
  setInterval(() => { if (!extensionAlive()) return; mount(false).catch(()=>{}); }, 4000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && extensionAlive()) mount(false).catch(()=>{}); });
})();
