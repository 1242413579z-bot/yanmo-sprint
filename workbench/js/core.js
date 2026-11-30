/* 研墨 · 考研冲刺工作台 核心状态管理、路由与工具函数 */
(function () {
  const STORAGE_KEY = 'yanmo.sprint.desk.v1';

  const DEFAULT_STATE = {
    theme: 'light',
    sidebarCollapsed: true,
    examDate: '2026-12-19',
    route: 'desk',
    timer: { mode: 'pomodoro', totalSec: 25 * 60, remainSec: 25 * 60, running: false },
    dailyLog: {},
    desk: {
      activeTab: 'en-read',
      selectedEnYear: '2014'
    },
    politics: {
      answers: {},       // qid -> 'AB'
      wrongIds: [],
      favIds: [],
      radarOn: true,
      tfStats: {},       // tfid -> { ok: bool }
      meetingMastery: {} // idx -> 'ok' | 'fuzzy'
    },
    english: {
      passages: [],
      activePassageId: '2012-text3',
      readingMarks: {},
      vocabDeck: [],
      vocabMastery: {},
      vocabMode: 'cijian',
      vocabDeckId: 'fast',
      vocabCat: 'all',
      vocabGroupIdx: 0,
      vocabCursor: 0,
      vocabStatusFilter: 'all',
      vocabWordType: 'all',
      vocabScope: 'booklet',
      vocabZoom: 'normal',
      vocabAutoNext: true,
      vocabSvgMastery: {},
      cijianLastWord: '',
      cijianSyncSeq: 0,
      vocabSyncedSeq: -1,
      readYear: '2014',
      readText: 1,
      readMode: 'solve',
      essayTab: 'small',
      essayHtmlUrl: '',
      essaySmallUrl: '',
      essayPdfUrl: '',
      essayState: {
        tier: 'advanced',
        p1Type: 'cartoon-1',
        slots: {},
        p2Choice: [0, 0, 0, 0, 0],
        blindDraft: '',
        smallDraft: ''
      },
      paperChecklist: {} // '2014-T1' -> true
    },
    pro: {
      termMastery: {},   // termId -> 'ok' | 'fuzzy' | 'todo'
      termDrafts: {},    // termId -> last typed text
      secMastery: {},    // secId -> 'ok' | 'fuzzy'
      secDrafts: {},     // secId -> last typed text
      examDrafts: {},    // qId -> { text, savedAt, done }
      writingDrafts: {}, // topicId -> { text, updatedAt }
      opsProgress: {}    // opsQid -> { choice, correct, updatedAt }
    }
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      return deepMerge(structuredClone(DEFAULT_STATE), parsed);
    } catch (e) {
      return structuredClone(DEFAULT_STATE);
    }
  }

  function deepMerge(target, src) {
    if (!src || typeof src !== 'object') return target;
    for (const k of Object.keys(src)) {
      if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k]) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) {
        deepMerge(target[k], src[k]);
      } else {
        target[k] = src[k];
      }
    }
    return target;
  }

  let state = loadState();
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
    if (window.CloudSync && window.CloudSync.scheduleAutoSync) window.CloudSync.scheduleAutoSync();
  }

  function reloadFromStorage() {
    const next = loadState();
    Object.keys(state).forEach(k => delete state[k]);
    Object.assign(state, next);
    if (typeof reconcileVocabStores === 'function') reconcileVocabStores();
  }

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderMd(md) {
    if (!md) return '';
    const lines = String(md).split('\n');
    let html = '';
    let inList = false;
    let inTable = false;
    let tableHeadDone = false;

    const inlineFmt = (txt) => {
      let s = escHtml(txt);
      s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
      s = s.replace(/★/g, '<span class="pill pill-warn" style="padding:0 5px">★重点</span>');
      return s;
    };

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const s = raw.trim();

      if (s.startsWith('|') && s.endsWith('|')) {
        if (inList) { html += '</ul>'; inList = false; }
        const cells = s.slice(1, -1).split('|').map(c => c.trim());
        if (cells.every(c => /^[-:\s]+$/.test(c))) {
          tableHeadDone = true;
          continue;
        }
        if (!inTable) {
          html += '<table><thead><tr>' + cells.map(c => `<th>${inlineFmt(c)}</th>`).join('') + '</tr></thead><tbody>';
          inTable = true;
          tableHeadDone = false;
        } else {
          html += '<tr>' + cells.map(c => `<td>${inlineFmt(c)}</td>`).join('') + '</tr>';
        }
        continue;
      } else if (inTable) {
        html += '</tbody></table>';
        inTable = false;
      }

      if (!s) {
        if (inList) { html += '</ul>'; inList = false; }
        continue;
      }
      if (s.startsWith('#### ')) {
        if (inList) { html += '</ul>'; inList = false; }
        html += `<h4>${inlineFmt(s.slice(5))}</h4>`;
      } else if (s.startsWith('### ')) {
        if (inList) { html += '</ul>'; inList = false; }
        html += `<h3>${inlineFmt(s.slice(4))}</h3>`;
      } else if (s.startsWith('> ')) {
        if (inList) { html += '</ul>'; inList = false; }
        html += `<blockquote>${inlineFmt(s.slice(2))}</blockquote>`;
      } else if (/^[-•*]\s+/.test(s)) {
        if (!inList) { html += '<ul>'; inList = true; }
        html += `<li>${inlineFmt(s.replace(/^[-•*]\s+/, ''))}</li>`;
      } else {
        if (inList) { html += '</ul>'; inList = false; }
        html += `<p>${inlineFmt(s)}</p>`;
      }
    }
    if (inList) html += '</ul>';
    if (inTable) html += '</tbody></table>';
    return html;
  }

  function todayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function bumpDaily(field, delta = 1) {
    const k = todayStr();
    if (!state.dailyLog[k]) state.dailyLog[k] = { pol: 0, en: 0, pro: 0, minutes: 0 };
    state.dailyLog[k][field] = (state.dailyLog[k][field] || 0) + delta;
    saveState();
    if (window.App && window.App.refreshSidebarStats) window.App.refreshSidebarStats();
  }

  function countWordsEn(text) {
    const m = String(text || '').trim().match(/[A-Za-z0-9'-]+/g);
    return m ? m.length : 0;
  }

  function countCharsZh(text) {
    return String(text || '').replace(/\s+/g, '').length;
  }

  // Keyword evaluation for active recall writing
  function evaluateKeywords(userText, refText, keywords) {
    const u = String(userText || '').toLowerCase();
    const kws = (keywords && keywords.length) ? keywords : extractAutoKeywords(refText);
    const hits = [];
    const misses = [];
    kws.forEach(k => {
      if (!k || k.length < 2) return;
      if (u.includes(k.toLowerCase())) hits.push(k);
      else misses.push(k);
    });
    const ratio = kws.length ? Math.round((hits.length / kws.length) * 100) : 0;
    return { hits, misses, ratio, total: kws.length };
  }

  function extractAutoKeywords(text) {
    const clean = String(text || '').replace(/[，。；：、“”‘’（）()\[\]【】《》\n]/g, ' ');
    const tokens = clean.split(/\s+/).filter(w => w.length >= 2 && w.length <= 16);
    const stop = new Set(['是指', '一种', '主要', '包括', '例如', '可以', '进行', '以及', '或者', '具有', '表示', '称为', '叫做']);
    const uniq = [];
    for (const t of tokens) {
      if (!stop.has(t) && !uniq.includes(t)) uniq.push(t);
      if (uniq.length >= 8) break;
    }
    return uniq;
  }

  // Navigation history for "← 返回刚才题目" when jumping to KB
  let returnStack = null;
  function setReturnPoint(route, label, restoreFn) {
    returnStack = { route, label, restoreFn };
    const bar = document.getElementById('return-bar');
    if (bar) {
      bar.style.display = 'inline-flex';
      bar.textContent = '← 返回：' + label;
    }
  }
  function clearReturnPoint() {
    returnStack = null;
    const bar = document.getElementById('return-bar');
    if (bar) bar.style.display = 'none';
  }
  function goReturnPoint() {
    if (!returnStack) return;
    const r = returnStack;
    clearReturnPoint();
    window.App.navigate(r.route);
    if (typeof r.restoreFn === 'function') setTimeout(r.restoreFn, 20);
  }

  function showModal(title, bodyHtml) {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card">
          <div class="card-title">
            <span>${escHtml(title)}</span>
            <button class="btn btn-sm" id="modal-close">关闭</button>
          </div>
          <div>${bodyHtml}</div>
        </div>
      </div>`;
    document.getElementById('modal-close').onclick = () => { root.innerHTML = ''; };
    document.getElementById('modal-backdrop').onclick = (e) => { if (e.target.id === 'modal-backdrop') root.innerHTML = ''; };
  }

  // ==================== 统一词库与词间速刷状态联动 ====================
  const CIJIAN_STORAGE_KEY = 'cijian.singlefile.v1';

  function normVocabKey(word) {
    return String(word || '').trim().toLowerCase();
  }

  function getFastVocabLookup() {
    const imgByWord = new Map();
    const wordByImg = new Map();
    const rows = window.EN_VOCAB_CARDS?.fast?.rows || [];
    for (let i = 0; i < rows.length; i++) {
      const w = normVocabKey(rows[i][0]);
      const img = rows[i][3];
      if (w && img) {
        if (!imgByWord.has(w)) imgByWord.set(w, img);
        if (!wordByImg.has(img)) wordByImg.set(img, w);
      }
    }
    return { imgByWord, wordByImg };
  }

  function readCijianStore() {
    try {
      const raw = localStorage.getItem(CIJIAN_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function writeCijianStore(data) {
    try {
      localStorage.setItem(CIJIAN_STORAGE_KEY, JSON.stringify(data));
    } catch (e) {}
  }

  function deriveWordStatusFromCijian(k, cData) {
    if (cData.wordStatuses && ['unknown', 'fuzzy', 'known'].includes(cData.wordStatuses[k])) {
      return cData.wordStatuses[k];
    }
    if (cData.session && Array.isArray(cData.session.mastered) && cData.session.mastered.includes(k)) {
      return 'known';
    }
    const h = cData.history && cData.history[k];
    if (h && typeof h === 'object') {
      const again = Number(h.again) || 0;
      const hard = Number(h.hard) || 0;
      const known = Number(h.known) || 0;
      if (known > 0 && again === 0 && hard === 0) return 'known';
      if (again > 0 && again >= hard) return 'unknown';
      if (hard > 0) return 'fuzzy';
      if (known > 0) return 'known';
    }
    return '';
  }

  function reconcileVocabStores() {
    const { imgByWord, wordByImg } = getFastVocabLookup();
    if (!state.english.vocabSvgMastery) state.english.vocabSvgMastery = {};
    const svgMap = state.english.vocabSvgMastery;

    let cData = readCijianStore();
    let cChanged = false;
    let sChanged = false;

    if (!cData) {
      cData = {
        version: 1,
        deck: null,
        session: null,
        history: {},
        settings: { sound: true, batch: 'all', order: 'source', start: 1 },
        wordStatuses: {},
        currentWord: '',
        syncSeq: 0
      };
    } else {
      if (!cData.history || typeof cData.history !== 'object') { cData.history = {}; cChanged = true; }
      if (!cData.wordStatuses || typeof cData.wordStatuses !== 'object') { cData.wordStatuses = {}; cChanged = true; }
    }

    // Backfill wordStatuses from existing cijian session/history
    const allCKeys = new Set([
      ...Object.keys(cData.wordStatuses || {}),
      ...Object.keys(cData.history || {}),
      ...(cData.session?.mastered || [])
    ]);
    allCKeys.forEach(k => {
      if (!cData.wordStatuses[k]) {
        const derived = deriveWordStatusFromCijian(k, cData);
        if (derived) {
          cData.wordStatuses[k] = derived;
          cChanged = true;
        }
      }
    });

    // Migrate any pre-existing SVG gallery statuses into cijian store if not yet recorded
    Object.keys(svgMap).forEach(sk => {
      if (!sk.startsWith('fast:')) return;
      const img = sk.slice(5);
      const val = svgMap[sk];
      if (!['unknown', 'fuzzy', 'known'].includes(val)) return;
      const wKey = wordByImg.get(img);
      if (!wKey) return;
      if (!cData.wordStatuses[wKey]) {
        cData.wordStatuses[wKey] = val;
        const kind = val === 'unknown' ? 'again' : (val === 'fuzzy' ? 'hard' : 'known');
        if (!cData.history[wKey] || (Number(cData.history[wKey].again || 0) + Number(cData.history[wKey].hard || 0) + Number(cData.history[wKey].known || 0) === 0)) {
          cData.history[wKey] = { again: 0, hard: 0, known: 0 };
          cData.history[wKey][kind] = 1;
        }
        cChanged = true;
      }
    });

    // Mirror all unified wordStatuses back to state.english.vocabSvgMastery
    Object.keys(cData.wordStatuses).forEach(wKey => {
      const val = cData.wordStatuses[wKey];
      const img = imgByWord.get(wKey);
      if (img && ['unknown', 'fuzzy', 'known'].includes(val)) {
        const sKey = 'fast:' + img;
        if (svgMap[sKey] !== val) {
          svgMap[sKey] = val;
          sChanged = true;
        }
      }
    });

    const liveCurrent = (cData.session && Array.isArray(cData.session.queue) && cData.session.queue.length)
      ? cData.session.queue[0]
      : (cData.currentWord || '');
    if (liveCurrent && state.english.cijianLastWord !== liveCurrent) {
      state.english.cijianLastWord = liveCurrent;
      sChanged = true;
    }
    const seq = Number(cData.syncSeq) || 0;
    if (seq > (Number(state.english.cijianSyncSeq) || 0)) {
      state.english.cijianSyncSeq = seq;
      sChanged = true;
    }

    if (cChanged && Object.keys(cData.wordStatuses).length > 0) writeCijianStore(cData);
    if (sChanged) saveState();
    return cData;
  }

  function getUnifiedVocabMap() {
    const cData = reconcileVocabStores();
    const out = {};
    const { wordByImg } = getFastVocabLookup();
    const svgMap = state.english.vocabSvgMastery || {};
    Object.keys(svgMap).forEach(sk => {
      if (!sk.startsWith('fast:')) return;
      const wKey = wordByImg.get(sk.slice(5));
      if (wKey && ['unknown', 'fuzzy', 'known'].includes(svgMap[sk])) out[wKey] = svgMap[sk];
    });
    if (cData && cData.wordStatuses) {
      Object.entries(cData.wordStatuses).forEach(([k, v]) => {
        if (['unknown', 'fuzzy', 'known'].includes(v)) out[normVocabKey(k)] = v;
      });
    }
    return out;
  }

  function getUnifiedVocabSummary() {
    let map;
    if (window.EN_VOCAB_CARDS?.fast?.rows?.length) {
      map = getUnifiedVocabMap();
    } else {
      const cData = readCijianStore();
      if (cData && cData.wordStatuses && Object.keys(cData.wordStatuses).length) {
        map = cData.wordStatuses;
      } else {
        map = state.english.vocabSvgMastery || {};
      }
    }
    let known = 0, unknown = 0, fuzzy = 0;
    Object.values(map).forEach(v => {
      if (v === 'known') known++;
      else if (v === 'unknown') unknown++;
      else if (v === 'fuzzy') fuzzy++;
    });
    return { known, unknown, fuzzy };
  }

  function setUnifiedVocabStatus(word, statusVal, imgOpt) {
    if (!['unknown', 'fuzzy', 'known'].includes(statusVal)) return;
    const k = normVocabKey(word);
    if (!k) return;
    const { imgByWord } = getFastVocabLookup();
    const img = imgOpt || imgByWord.get(k);
    if (!state.english.vocabSvgMastery) state.english.vocabSvgMastery = {};
    if (img) state.english.vocabSvgMastery['fast:' + img] = statusVal;

    const cData = readCijianStore() || {
      version: 1,
      deck: null,
      session: null,
      history: {},
      settings: { sound: true, batch: 'all', order: 'source', start: 1 },
      wordStatuses: {},
      currentWord: '',
      syncSeq: 0
    };
    if (!cData.wordStatuses || typeof cData.wordStatuses !== 'object') cData.wordStatuses = {};
    if (!cData.history || typeof cData.history !== 'object') cData.history = {};

    cData.wordStatuses[k] = statusVal;
    const kind = statusVal === 'unknown' ? 'again' : (statusVal === 'fuzzy' ? 'hard' : 'known');
    if (!cData.history[k] || typeof cData.history[k] !== 'object') cData.history[k] = { again: 0, hard: 0, known: 0 };
    cData.history[k][kind] = (Number(cData.history[k][kind]) || 0) + 1;

    if (cData.session && Array.isArray(cData.session.scope) && cData.session.scope.includes(k)
      && Array.isArray(cData.session.queue) && Array.isArray(cData.session.mastered)) {
      cData.session.queue = cData.session.queue.filter(x => x !== k);
      cData.session.mastered = cData.session.mastered.filter(x => x !== k);
      if (statusVal === 'known') {
        cData.session.mastered.push(k);
      } else if (statusVal === 'fuzzy') {
        cData.session.queue.push(k);
      } else {
        cData.session.queue.splice(Math.min(cData.session.queue.length, 3), 0, k);
      }
      if (!cData.session.counts || typeof cData.session.counts !== 'object') cData.session.counts = {};
      if (!cData.session.counts[k] || typeof cData.session.counts[k] !== 'object') {
        cData.session.counts[k] = { again: 0, hard: 0, known: 0 };
      }
      cData.session.counts[k][kind] = (Number(cData.session.counts[k][kind]) || 0) + 1;
      cData.session.attempts = (Number(cData.session.attempts) || 0) + 1;
      cData.currentWord = cData.session.queue[0] || cData.currentWord || k;
      if (cData.session.queue[0]) state.english.cijianLastWord = cData.session.queue[0];
    }

    const nowSeq = Date.now();
    cData.syncSeq = nowSeq;
    // Update both cijianSyncSeq and vocabSyncedSeq so SVG gallery won't snap away mid-browsing
    state.english.cijianSyncSeq = nowSeq;
    state.english.vocabSyncedSeq = nowSeq;
    writeCijianStore(cData);
    saveState();
  }

  function getCijianCursorInfo() {
    const cData = reconcileVocabStores();
    const queue = Array.isArray(cData?.session?.queue) ? cData.session.queue : [];
    const currentWord = queue[0] || cData?.currentWord || state.english.cijianLastWord || '';
    const syncSeq = Math.max(Number(cData?.syncSeq) || 0, Number(state.english.cijianSyncSeq) || 0);
    return { currentWord, queue, syncSeq };
  }

  function ingestCijianSync(payload) {
    if (!payload || typeof payload !== 'object') return;
    const { imgByWord } = getFastVocabLookup();
    if (!state.english.vocabSvgMastery) state.english.vocabSvgMastery = {};
    if (payload.wordStatuses && typeof payload.wordStatuses === 'object') {
      Object.entries(payload.wordStatuses).forEach(([k, val]) => {
        const nk = normVocabKey(k);
        const img = imgByWord.get(nk);
        if (img && ['unknown', 'fuzzy', 'known'].includes(val)) {
          state.english.vocabSvgMastery['fast:' + img] = val;
        }
      });
    }
    if (payload.currentWord) {
      state.english.cijianLastWord = normVocabKey(payload.currentWord);
    }
    if (Number.isFinite(Number(payload.syncSeq))) {
      state.english.cijianSyncSeq = Number(payload.syncSeq);
    }
    saveState();
  }

  const DATA_PACKS = {
    en_vocab_cards: { src: 'workbench/js/data/en_vocab_cards.js', label: '英语词卡库 (170 KB)', ready: () => !!window.EN_VOCAB_CARDS },
    politics_data:  { src: 'workbench/js/data/politics_data.js',  label: '政治一页纸题库 (240 KB)', ready: () => !!window.POLITICS_DATA },
    pro_knowledge:  { src: 'workbench/js/data/pro_knowledge.js',  label: '笃学三科讲义 (1.1 MB)', ready: () => !!window.PRO_KB },
    pro_exams:      { src: 'workbench/js/data/pro_exams.js',      label: '南师历年真题库 (1.4 MB)', ready: () => !!window.PRO_EXAMS },
    pro_ops_data:   { src: 'workbench/js/data/pro_ops_data.js',   label: '802 操作与古汉专项题库 (164 KB)', ready: () => !!window.PRO_OPS_DATA }
  };
  const dataInFlight = new Map();

  function loadDataPack(key) {
    const pack = DATA_PACKS[key];
    if (!pack) return Promise.resolve();
    if (pack.ready()) return Promise.resolve();
    if (dataInFlight.has(key)) return dataInFlight.get(key);

    const p = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = pack.src;
      s.async = true;
      s.onload = () => {
        if (key === 'en_vocab_cards') reconcileVocabStores();
        resolve();
      };
      s.onerror = () => {
        dataInFlight.delete(key);
        if (s.parentNode) s.parentNode.removeChild(s);
        reject(new Error(`加载失败：${pack.label}`));
      };
      document.head.appendChild(s);
    });
    dataInFlight.set(key, p);
    return p;
  }

  function getMissingData(keys) {
    return (keys || []).filter(k => DATA_PACKS[k] && !DATA_PACKS[k].ready());
  }

  function hasAllDataLoaded() {
    return getMissingData(Object.keys(DATA_PACKS)).length === 0;
  }

  function ensureData(keys) {
    const missing = getMissingData(keys);
    if (!missing.length) return Promise.resolve();
    return Promise.all(missing.map(k => loadDataPack(k)));
  }

  reconcileVocabStores();

  window.Core = {
    state, saveState, reloadFromStorage, escHtml, renderMd, todayStr, bumpDaily,
    countWordsEn, countCharsZh, evaluateKeywords,
    setReturnPoint, clearReturnPoint, goReturnPoint, showModal,
    normVocabKey, getUnifiedVocabMap, getUnifiedVocabSummary,
    setUnifiedVocabStatus, getCijianCursorInfo, ingestCijianSync, reconcileVocabStores,
    DATA_PACKS, getMissingData, hasAllDataLoaded, ensureData
  };
})();
