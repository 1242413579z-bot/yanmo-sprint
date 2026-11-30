/* 研墨 · GitHub 私密 Gist 跨端云同步 + 手机扫码一键配对 */
(function () {
  const SYNC_CFG_KEY = 'yanmo.cloud.sync.v1';
  const DESK_KEY = 'yanmo.sprint.desk.v1';
  const CIJIAN_KEY = 'cijian.singlefile.v1';
  const GIST_FILENAME = 'yanmo-sprint-sync.json';

  let cfg = loadCfg();
  let syncTimer = null;
  let syncing = false;
  let suppressAuto = false;

  function loadCfg() {
    const def = {
      token: '',
      gistId: '',
      deviceName: /Mobile|Android|iPhone|iPad/i.test(navigator.userAgent) ? '手机端' : '电脑端',
      autoSync: true,
      lastSyncAt: 0,
      lastStatus: 'idle',
      lastError: ''
    };
    try {
      const raw = localStorage.getItem(SYNC_CFG_KEY);
      if (!raw) return def;
      return { ...def, ...JSON.parse(raw) };
    } catch (e) {
      return def;
    }
  }

  function saveCfg() {
    try { localStorage.setItem(SYNC_CFG_KEY, JSON.stringify(cfg)); } catch (e) {}
    updateTopbarStatus();
  }

  function isConfigured() {
    return !!(cfg.token && cfg.token.trim() && cfg.gistId && cfg.gistId.trim());
  }

  function fmtTime(ts) {
    if (!ts) return '从未';
    const d = new Date(ts);
    const diff = Date.now() - ts;
    if (diff < 60000) return '刚刚';
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function updateTopbarStatus() {
    const dot = document.getElementById('sync-dot');
    const txt = document.getElementById('sync-text');
    const btn = document.getElementById('sync-btn');
    if (!dot || !txt || !btn) return;

    if (syncing) {
      dot.className = 'sync-dot busy';
      txt.textContent = '同步中';
      btn.title = '正在与 GitHub Gist 同步...';
    } else if (!isConfigured()) {
      dot.className = 'sync-dot';
      txt.textContent = '云同步';
      btn.title = '点击绑定 GitHub 私密 Gist，实现电脑与手机进度互通';
    } else if (cfg.lastStatus === 'err') {
      dot.className = 'sync-dot err';
      txt.textContent = '同步异常';
      btn.title = cfg.lastError || '同步失败，点击查看';
    } else {
      dot.className = 'sync-dot ok';
      txt.textContent = cfg.lastSyncAt ? `已同步 ${fmtTime(cfg.lastSyncAt)}` : '已连接';
      btn.title = `已连接 Secret Gist (${cfg.gistId.slice(0, 8)}...) · 点击管理或手机扫码配对`;
    }
  }

  function encodeB64Url(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function decodeB64Url(str) {
    let b64 = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function readLocalSnapshot() {
    if (window.Core?.reconcileVocabStores) window.Core.reconcileVocabStores();
    let deskState = {};
    let cijianState = null;
    try { deskState = JSON.parse(localStorage.getItem(DESK_KEY) || '{}'); } catch (e) {}
    try { cijianState = JSON.parse(localStorage.getItem(CIJIAN_KEY) || 'null'); } catch (e) {}
    return {
      schemaVersion: 1,
      updatedAt: Date.now(),
      updatedBy: cfg.deviceName || 'Web',
      deskState,
      cijianState
    };
  }

  function pickMastery(a, b) {
    const rank = { '': 0, todo: 1, fuzzy: 2, ok: 3 };
    return (rank[a] || 0) >= (rank[b] || 0) ? (a || b || '') : b;
  }

  function mergePayloads(local, remote) {
    if (!remote || typeof remote !== 'object') return local;
    const lDesk = local.deskState || {};
    const rDesk = remote.deskState || {};
    const remoteNewer = (Number(remote.updatedAt) || 0) > (Number(local.updatedAt) || 0);

    // Clone base from local desk so local UI layout (sidebarCollapsed, active route) stays calm
    const mergedDesk = JSON.parse(JSON.stringify(lDesk));
    mergedDesk.politics ||= { answers: {}, wrongIds: [], favIds: [], radarOn: true, tfStats: {}, meetingMastery: {} };
    mergedDesk.english ||= {};
    mergedDesk.pro ||= { termMastery: {}, termDrafts: {}, secMastery: {}, secDrafts: {}, examDrafts: {}, writingDrafts: {}, opsProgress: {} };
    mergedDesk.dailyLog ||= {};

    // DailyLog: max per metric
    for (const [day, rv] of Object.entries(rDesk.dailyLog || {})) {
      const lv = mergedDesk.dailyLog[day] || { pol: 0, en: 0, pro: 0, minutes: 0 };
      mergedDesk.dailyLog[day] = {
        pol: Math.max(Number(lv.pol) || 0, Number(rv?.pol) || 0),
        en: Math.max(Number(lv.en) || 0, Number(rv?.en) || 0),
        pro: Math.max(Number(lv.pro) || 0, Number(rv?.pro) || 0),
        minutes: Math.max(Number(lv.minutes) || 0, Number(rv?.minutes) || 0)
      };
    }

    // Politics
    const rPol = rDesk.politics || {};
    mergedDesk.politics.answers = remoteNewer
      ? { ...(mergedDesk.politics.answers || {}), ...(rPol.answers || {}) }
      : { ...(rPol.answers || {}), ...(mergedDesk.politics.answers || {}) };
    mergedDesk.politics.wrongIds = Array.from(new Set([...(mergedDesk.politics.wrongIds || []), ...(rPol.wrongIds || [])]));
    mergedDesk.politics.favIds = Array.from(new Set([...(mergedDesk.politics.favIds || []), ...(rPol.favIds || [])]));
    mergedDesk.politics.tfStats = remoteNewer
      ? { ...(mergedDesk.politics.tfStats || {}), ...(rPol.tfStats || {}) }
      : { ...(rPol.tfStats || {}), ...(mergedDesk.politics.tfStats || {}) };
    const mKeys = new Set([...Object.keys(mergedDesk.politics.meetingMastery || {}), ...Object.keys(rPol.meetingMastery || {})]);
    mKeys.forEach(k => {
      mergedDesk.politics.meetingMastery[k] = pickMastery(mergedDesk.politics.meetingMastery[k], rPol.meetingMastery?.[k]);
    });

    // English checklists & essay drafts
    const rEng = rDesk.english || {};
    mergedDesk.english.paperChecklist ||= {};
    for (const [k, v] of Object.entries(rEng.paperChecklist || {})) {
      if (v) mergedDesk.english.paperChecklist[k] = true;
    }
    const rSeq = Number(rEng.cijianSyncSeq) || 0;
    const lSeq = Number(mergedDesk.english.cijianSyncSeq) || 0;
    mergedDesk.english.vocabSvgMastery = (rSeq > lSeq)
      ? { ...(mergedDesk.english.vocabSvgMastery || {}), ...(rEng.vocabSvgMastery || {}) }
      : { ...(rEng.vocabSvgMastery || {}), ...(mergedDesk.english.vocabSvgMastery || {}) };
    if (rSeq > lSeq && rEng.cijianLastWord) {
      mergedDesk.english.cijianLastWord = rEng.cijianLastWord;
      mergedDesk.english.cijianSyncSeq = rSeq;
    }
    if (rEng.essayState && (!mergedDesk.english.essayState || remoteNewer)) {
      const lEss = mergedDesk.english.essayState || {};
      const rEss = rEng.essayState;
      mergedDesk.english.essayState = {
        ...lEss,
        ...rEss,
        blindDraft: (String(rEss.blindDraft || '').length >= String(lEss.blindDraft || '').length && remoteNewer) ? rEss.blindDraft : (lEss.blindDraft || rEss.blindDraft || ''),
        smallDraft: (String(rEss.smallDraft || '').length >= String(lEss.smallDraft || '').length && remoteNewer) ? rEss.smallDraft : (lEss.smallDraft || rEss.smallDraft || '')
      };
    }

    // Pro mastery & drafts
    const rPro = rDesk.pro || {};
    for (const k of new Set([...Object.keys(mergedDesk.pro.secMastery || {}), ...Object.keys(rPro.secMastery || {})])) {
      mergedDesk.pro.secMastery[k] = pickMastery(mergedDesk.pro.secMastery[k], rPro.secMastery?.[k]);
    }
    for (const [k, rv] of Object.entries(rPro.secDrafts || {})) {
      const lv = mergedDesk.pro.secDrafts[k] || '';
      if (!lv || (remoteNewer && rv)) mergedDesk.pro.secDrafts[k] = rv;
    }
    for (const [k, rv] of Object.entries(rPro.examDrafts || {})) {
      const lv = mergedDesk.pro.examDrafts[k] || {};
      mergedDesk.pro.examDrafts[k] = {
        ...lv,
        ...(remoteNewer ? rv : {}),
        done: !!(lv.done || rv?.done),
        text: (remoteNewer && rv?.text) ? rv.text : (lv.text || rv?.text || '')
      };
    }
    mergedDesk.pro.opsProgress ||= {};
    for (const [k, rv] of Object.entries(rPro.opsProgress || {})) {
      const lv = mergedDesk.pro.opsProgress[k];
      if (!lv || (Number(rv?.updatedAt) || 0) > (Number(lv?.updatedAt) || 0)) {
        mergedDesk.pro.opsProgress[k] = rv;
      }
    }

    // Cijian state merge
    const lCij = local.cijianState || { version: 1, deck: null, session: null, history: {}, settings: { sound: true, batch: 'all', order: 'source', start: 1 }, wordStatuses: {}, currentWord: '', syncSeq: 0 };
    const rCij = remote.cijianState || null;
    let mergedCij = lCij;
    if (rCij && typeof rCij === 'object') {
      const cijRemoteNewer = (Number(rCij.syncSeq) || 0) >= (Number(lCij.syncSeq) || 0);
      const history = { ...(lCij.history || {}) };
      for (const [k, rh] of Object.entries(rCij.history || {})) {
        const lh = history[k] || { again: 0, hard: 0, known: 0 };
        history[k] = {
          again: Math.max(Number(lh.again) || 0, Number(rh?.again) || 0),
          hard: Math.max(Number(lh.hard) || 0, Number(rh?.hard) || 0),
          known: Math.max(Number(lh.known) || 0, Number(rh?.known) || 0)
        };
      }
      const wordStatuses = cijRemoteNewer
        ? { ...(lCij.wordStatuses || {}), ...(rCij.wordStatuses || {}) }
        : { ...(rCij.wordStatuses || {}), ...(lCij.wordStatuses || {}) };

      // Keep active session cleanly with valid scope = queue + mastered
      let chosenSess = lCij.session;
      if (rCij.session && (!lCij.session || cijRemoteNewer || (rCij.session.attempts || 0) > (lCij.session.attempts || 0))) {
        chosenSess = JSON.parse(JSON.stringify(rCij.session));
      } else if (chosenSess) {
        chosenSess = JSON.parse(JSON.stringify(chosenSess));
      }
      if (chosenSess && Array.isArray(chosenSess.scope) && Array.isArray(chosenSess.queue) && Array.isArray(chosenSess.mastered)) {
        const qSet = new Set(chosenSess.queue);
        const mSet = new Set(chosenSess.mastered);
        for (const k of chosenSess.scope) {
          const st = wordStatuses[k];
          if (st === 'known' && qSet.has(k)) { qSet.delete(k); mSet.add(k); }
          else if ((st === 'unknown' || st === 'fuzzy') && mSet.has(k)) { mSet.delete(k); qSet.add(k); }
        }
        chosenSess.queue = chosenSess.queue.filter(k => qSet.has(k));
        for (const k of qSet) if (!chosenSess.queue.includes(k)) chosenSess.queue.push(k);
        chosenSess.mastered = Array.from(mSet);
      }

      mergedCij = {
        version: 1,
        deck: cijRemoteNewer ? (rCij.deck ?? lCij.deck ?? null) : (lCij.deck ?? rCij.deck ?? null),
        session: chosenSess || null,
        history,
        settings: cijRemoteNewer ? { ...(lCij.settings || {}), ...(rCij.settings || {}) } : { ...(rCij.settings || {}), ...(lCij.settings || {}) },
        wordStatuses,
        currentWord: cijRemoteNewer ? (chosenSess?.queue?.[0] || rCij.currentWord || lCij.currentWord || '') : (lCij.session?.queue?.[0] || lCij.currentWord || rCij.currentWord || ''),
        syncSeq: Math.max(Number(lCij.syncSeq) || 0, Number(rCij.syncSeq) || 0, Date.now())
      };
    }

    return {
      schemaVersion: 1,
      updatedAt: Date.now(),
      updatedBy: cfg.deviceName || 'Web',
      deskState: mergedDesk,
      cijianState: mergedCij
    };
  }

  function applyPayloadLocally(payload) {
    suppressAuto = true;
    try {
      if (payload.deskState && typeof payload.deskState === 'object') {
        localStorage.setItem(DESK_KEY, JSON.stringify(payload.deskState));
      }
      if (payload.cijianState && typeof payload.cijianState === 'object') {
        localStorage.setItem(CIJIAN_KEY, JSON.stringify(payload.cijianState));
      }
      if (window.Core?.reloadFromStorage) window.Core.reloadFromStorage();
      if (window.App?.refreshSidebarStats) window.App.refreshSidebarStats();
      // Refresh active viewport smoothly (including cijian iframe)
      const route = window.Core?.state?.route;
      if (route && window.App?.navigate) {
        window.App.navigate(route);
      }
    } finally {
      suppressAuto = false;
    }
  }

  async function ghFetch(url, options = {}) {
    const token = (options.tokenOverride || cfg.token || '').trim();
    if (!token) throw new Error('未填写 GitHub Token');
    const headers = {
      'Accept': 'application/vnd.github+json',
      'Authorization': `Bearer ${token}`,
      ...(options.headers || {})
    };
    const res = await fetch(url, { ...options, headers, cache: 'no-store' });
    if (!res.ok) {
      let msg = `GitHub API HTTP ${res.status}`;
      try {
        const j = await res.json();
        if (j?.message) msg += `: ${j.message}`;
      } catch (e) {}
      throw new Error(msg);
    }
    return res.json();
  }

  async function connectAndBind(tokenInput, optionalGistId) {
    const token = String(tokenInput || '').trim();
    if (!token) throw new Error('请先粘贴 GitHub Token（勾选 gist 权限）');
    syncing = true;
    updateTopbarStatus();
    try {
      let gistId = String(optionalGistId || '').trim();
      let foundExisting = false;
      if (!gistId) {
        const list = await ghFetch('https://api.github.com/gists?per_page=50', { tokenOverride: token });
        const hit = (list || []).find(g => g.files && g.files[GIST_FILENAME]);
        if (hit) {
          gistId = hit.id;
          foundExisting = true;
        }
      }

      if (gistId) {
        cfg.token = token;
        cfg.gistId = gistId;
        saveCfg();
        await syncNow('merge');
        return { gistId, created: false, autoDiscovered: foundExisting };
      }

      const initialPayload = readLocalSnapshot();
      const created = await ghFetch('https://api.github.com/gists', {
        method: 'POST',
        tokenOverride: token,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: '研墨 · 考研冲刺工作台跨端云同步数据（自动生成）',
          public: false,
          files: {
            [GIST_FILENAME]: { content: JSON.stringify(initialPayload) }
          }
        })
      });
      cfg.token = token;
      cfg.gistId = created.id;
      cfg.lastSyncAt = Date.now();
      cfg.lastStatus = 'ok';
      cfg.lastError = '';
      saveCfg();
      return { gistId: created.id, created: true };
    } catch (e) {
      cfg.lastStatus = 'err';
      cfg.lastError = e.message;
      saveCfg();
      throw e;
    } finally {
      syncing = false;
      updateTopbarStatus();
    }
  }

  async function syncNow(mode = 'merge', opts = {}) {
    if (!isConfigured()) {
      if (!opts.silent) openSyncModal();
      return null;
    }
    if (syncing) return null;
    syncing = true;
    updateTopbarStatus();
    try {
      const localSnap = readLocalSnapshot();
      if (mode === 'push') {
        await ghFetch(`https://api.github.com/gists/${encodeURIComponent(cfg.gistId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: { [GIST_FILENAME]: { content: JSON.stringify(localSnap) } }
          }),
          keepalive: !!opts.keepalive
        });
        cfg.lastSyncAt = Date.now();
        cfg.lastStatus = 'ok';
        cfg.lastError = '';
        saveCfg();
        return { mode, pushed: true };
      }

      const gist = await ghFetch(`https://api.github.com/gists/${encodeURIComponent(cfg.gistId)}`);
      const fileObj = gist?.files?.[GIST_FILENAME] || Object.values(gist?.files || {})[0];
      let remoteSnap = null;
      if (fileObj) {
        if (fileObj.truncated && fileObj.raw_url) {
          const r = await fetch(fileObj.raw_url, { cache: 'no-store' });
          remoteSnap = await r.json();
        } else if (fileObj.content) {
          remoteSnap = JSON.parse(fileObj.content);
        }
      }

      if (mode === 'pull') {
        if (!remoteSnap) throw new Error('云端 Gist 尚无有效备份内容');
        applyPayloadLocally(remoteSnap);
        cfg.lastSyncAt = Date.now();
        cfg.lastStatus = 'ok';
        cfg.lastError = '';
        saveCfg();
        return { mode, pulled: true };
      }

      // Default: 'merge'
      const merged = remoteSnap ? mergePayloads(localSnap, remoteSnap) : localSnap;
      applyPayloadLocally(merged);

      await ghFetch(`https://api.github.com/gists/${encodeURIComponent(cfg.gistId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          files: { [GIST_FILENAME]: { content: JSON.stringify(merged) } }
        }),
        keepalive: !!opts.keepalive
      });

      cfg.lastSyncAt = Date.now();
      cfg.lastStatus = 'ok';
      cfg.lastError = '';
      saveCfg();
      return { mode, merged: true };
    } catch (e) {
      cfg.lastStatus = 'err';
      cfg.lastError = e.message;
      saveCfg();
      if (!opts.silent) throw e;
      return null;
    } finally {
      syncing = false;
      updateTopbarStatus();
    }
  }

  function scheduleAutoSync() {
    if (suppressAuto || !isConfigured() || !cfg.autoSync) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncTimer = null;
      if (navigator.onLine) syncNow('merge', { silent: true });
    }, 3500);
  }

  function buildPairingUrl() {
    if (!isConfigured()) return '';
    const base = window.location.href.split('#')[0];
    const tokenPayload = encodeB64Url({ t: cfg.token.trim(), g: cfg.gistId.trim() });
    return `${base}#ysync=${tokenPayload}`;
  }

  function checkPairingHash() {
    const hash = window.location.hash || '';
    const m = hash.match(/[#&]?ysync=([A-Za-z0-9_-]+)/);
    if (!m) return false;
    try {
      const decoded = decodeB64Url(m[1]);
      if (decoded?.t && decoded?.g) {
        cfg.token = String(decoded.t).trim();
        cfg.gistId = String(decoded.g).trim();
        saveCfg();
        // Scrub secret pairing hash immediately from address bar & history
        try {
          history.replaceState(null, '', window.location.pathname + window.location.search);
        } catch (e) {
          window.location.hash = '';
        }
        return true;
      }
    } catch (e) {}
    return false;
  }

  function openSyncModal() {
    const { showModal, escHtml } = window.Core;
    const summary = window.Core.getUnifiedVocabSummary ? window.Core.getUnifiedVocabSummary() : { known: 0, unknown: 0, fuzzy: 0 };
    const bound = isConfigured();
    const pairUrl = bound ? buildPairingUrl() : '';
    let qrSvg = '';
    if (pairUrl && window.QR?.toSvg) {
      try { qrSvg = window.QR.toSvg(pairUrl, 176); } catch (e) {}
    }

    showModal('跨端云同步 · 电脑 ↔ 手机共享进度', `
      <div style="font-size:12.5px;color:var(--muted);margin-bottom:12px">
        使用你自己的 <b>GitHub 私密（Secret）Gist</b> 存储全部刷题、默写与词间速刷进度（工作台 + <code>cijian</code> 已斩 ${summary.known} / 生词 ${summary.unknown} / 模糊 ${summary.fuzzy} 合并同步）。密钥只保存在本机浏览器，不写入仓库。
      </div>

      ${!bound ? `
        <div style="padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);margin-bottom:12px">
          <div style="font-weight:600;font-size:13px;margin-bottom:8px">第 1 步 · 连接 GitHub 私密 Gist（只需一次）</div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:8px">
            <a class="btn btn-xs btn-primary" href="https://github.com/settings/tokens/new?scopes=gist&description=YanmoSprintSync" target="_blank" rel="noopener">一键打开 GitHub 创建 Token (仅勾选 gist) ↗</a>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            <input type="password" id="sync-token-inp" class="search-input" style="padding-left:10px;height:36px" placeholder="粘贴 GitHub Token（ghp_... / github_pat_...）">
            <input type="text" id="sync-gist-inp" class="search-input" style="padding-left:10px;height:36px" placeholder="可选：已有 Gist ID（留空则自动查找或新建私密 Gist）">
            <input type="text" id="sync-dev-inp" class="search-input" style="padding-left:10px;height:36px" value="${escHtml(cfg.deviceName)}" placeholder="当前设备名（例如：电脑端 / iPhone）">
            <button class="btn btn-sm btn-primary" id="sync-connect-btn">连接并自动绑定云端同步</button>
          </div>
        </div>

        <div style="padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--bg)">
          <div style="font-weight:600;font-size:13px;margin-bottom:6px">或 · 粘贴另一台设备生成的「手机配对链接」</div>
          <div style="display:flex;gap:6px">
            <input type="text" id="sync-pair-inp" class="search-input" style="flex:1;padding-left:10px;height:36px" placeholder="粘贴 #ysync=... 配对链接">
            <button class="btn btn-sm" id="sync-pair-btn">导入配对</button>
          </div>
        </div>
      ` : `
        <div style="padding:12px;border:1px solid var(--ok);background:var(--ok-soft);border-radius:10px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div style="font-size:12.5px">
            <b>已绑定私密 Gist</b> · <code>${escHtml(cfg.gistId.slice(0, 12))}...</code><br>
            <span style="color:var(--muted);font-size:11.5px">上次同步：${cfg.lastSyncAt ? new Date(cfg.lastSyncAt).toLocaleString() : '尚未同步'}</span>
          </div>
          <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;cursor:pointer">
            <input type="checkbox" id="sync-auto-chk" ${cfg.autoSync ? 'checked' : ''}>自动实时同步
          </label>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
          <button class="btn btn-sm btn-primary" id="sync-merge-btn">↻ 双向智能合并同步</button>
          <button class="btn btn-sm" id="sync-push-btn">↑ 本机覆盖云端</button>
          <button class="btn btn-sm" id="sync-pull-btn">↓ 云端覆盖本机</button>
        </div>

        <div style="padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);margin-bottom:12px">
          <div style="font-weight:600;font-size:13px;margin-bottom:8px">📱 手机端免填配对（扫码或复制链接打开即同步）</div>
          <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">
            ${qrSvg ? `<div style="background:#fff;padding:6px;border-radius:8px;border:1px solid var(--line);line-height:0">${qrSvg}</div>` : ''}
            <div style="flex:1;min-width:190px;display:flex;flex-direction:column;gap:8px">
              <div style="font-size:12px;color:var(--muted)">手机相机扫码（建议上传到 GitHub Pages 后扫码）或复制配对链接发到微信/浏览器打开，会自动保存绑定并拉取全部进度（配对链接含 Token，请勿公开分享）。</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button class="btn btn-xs btn-primary" id="sync-copy-pair">复制配对链接</button>
                <button class="btn btn-xs" id="sync-unbind-btn" style="color:var(--bad)">解除此设备绑定</button>
              </div>
            </div>
          </div>
        </div>
      `}

      <div id="sync-modal-msg" style="font-size:12px;color:var(--muted);min-height:18px;margin-top:6px">${escHtml(cfg.lastError ? '上次提示：' + cfg.lastError : '')}</div>
    `);

    const msgEl = document.getElementById('sync-modal-msg');
    const setMsg = (txt, isErr = false) => {
      if (!msgEl) return;
      msgEl.style.color = isErr ? 'var(--bad)' : 'var(--ok)';
      msgEl.textContent = txt;
    };

    const connBtn = document.getElementById('sync-connect-btn');
    if (connBtn) connBtn.onclick = async () => {
      cfg.deviceName = (document.getElementById('sync-dev-inp')?.value || '').trim() || cfg.deviceName;
      connBtn.disabled = true;
      setMsg('正在连接 GitHub Gist...');
      try {
        const res = await connectAndBind(
          document.getElementById('sync-token-inp').value,
          document.getElementById('sync-gist-inp').value
        );
        setMsg(res.created ? '已自动创建私密 Gist 并完成首次上传！' : '已找到并同步原有私密 Gist！');
        setTimeout(openSyncModal, 550);
      } catch (e) {
        connBtn.disabled = false;
        setMsg('绑定失败：' + e.message, true);
      }
    };

    const pairBtn = document.getElementById('sync-pair-btn');
    if (pairBtn) pairBtn.onclick = async () => {
      const raw = document.getElementById('sync-pair-inp')?.value?.trim() || '';
      const m = raw.match(/ysync=([A-Za-z0-9_-]+)/);
      if (!m) { setMsg('配对链接格式不正确，未找到 #ysync=... 参数', true); return; }
      try {
        const dec = decodeB64Url(m[1]);
        if (!dec?.t || !dec?.g) throw new Error('参数无效');
        cfg.token = dec.t;
        cfg.gistId = dec.g;
        saveCfg();
        setMsg('配对成功，正在拉取云端进度...');
        await syncNow('merge');
        openSyncModal();
      } catch (e) {
        setMsg('配对导入失败：' + e.message, true);
      }
    };

    const autoChk = document.getElementById('sync-auto-chk');
    if (autoChk) autoChk.onchange = (e) => { cfg.autoSync = !!e.target.checked; saveCfg(); };

    const bindRun = (btnId, mode, confirmMsg) => {
      const b = document.getElementById(btnId);
      if (!b) return;
      b.onclick = async () => {
        if (confirmMsg && !confirm(confirmMsg)) return;
        b.disabled = true;
        setMsg('同步中...');
        try {
          await syncNow(mode);
          setMsg('同步完成！');
          setTimeout(openSyncModal, 450);
        } catch (e) {
          b.disabled = false;
          setMsg('同步失败：' + e.message, true);
        }
      };
    };
    bindRun('sync-merge-btn', 'merge');
    bindRun('sync-push-btn', 'push', '确定要用当前设备的数据覆盖云端 Gist？');
    bindRun('sync-pull-btn', 'pull', '确定要用云端 Gist 数据完全覆盖本机当前记录？');

    const copyBtn = document.getElementById('sync-copy-pair');
    if (copyBtn) copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(pairUrl);
        setMsg('已复制配对链接！发送至手机浏览器打开即可免密绑定。');
      } catch (e) {
        setMsg('复制受限，请直接用手机扫描左侧二维码。');
      }
    };

    const unbindBtn = document.getElementById('sync-unbind-btn');
    if (unbindBtn) unbindBtn.onclick = () => {
      if (!confirm('解除本机与云端 Gist 的绑定？（不会删除本地数据或云端 Gist）')) return;
      cfg.token = ''; cfg.gistId = ''; cfg.lastStatus = 'idle'; cfg.lastError = '';
      saveCfg();
      openSyncModal();
    };
  }

  function init() {
    const pairedFromHash = checkPairingHash();
    updateTopbarStatus();
    if (pairedFromHash) {
      syncNow('merge', { silent: true }).then(() => {
        if (window.Core?.showModal) {
          window.Core.showModal('手机配对成功', '<div style="font-size:13.5px">已成功绑定你的 GitHub 私密 Gist 并同步最新学习进度！之后在电脑与手机端刷题/背词都会自动互通。</div>');
        }
      });
    } else if (isConfigured() && cfg.autoSync && navigator.onLine) {
      setTimeout(() => syncNow('merge', { silent: true }), 800);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && isConfigured() && cfg.autoSync && navigator.onLine) {
        syncNow('merge', { silent: true, keepalive: true });
      }
    });
  }

  window.CloudSync = {
    init,
    openSyncModal,
    syncNow,
    scheduleAutoSync,
    isConfigured
  };
})();
