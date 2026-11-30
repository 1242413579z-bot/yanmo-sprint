/* 研墨 · 主控路由、全局检索、侧栏折叠与专注计时 */
(function () {
  const ROUTES = {
    'desk': { title: '', top: 'desk', render: (r) => window.ModDesk.render(r) },
    'en-reading': { title: '阅读真题', top: 'en-reading', render: (r, o) => window.ModEnglish.renderReading(r, o) },
    'en-vocab': { title: '词间速刷与词卡', top: 'en-vocab', render: (r, o) => window.ModEnglish.renderVocab(r, o) },
    'en-essay': { title: '大小作文', top: 'en-essay', render: (r, o) => window.ModEnglish.renderEssay(r, o) },
    'pol-practice': { title: '政治 · 133遴选题', top: 'pol-practice', render: (r, o) => window.ModPolitics.renderPractice(r, o) },
    'pol-tf': { title: '政治 · 90墓碑词', top: 'pol-practice', render: (r) => window.ModPolitics.renderTF(r) },
    'pol-meetings': { title: '政治 · 史纲28会议', top: 'pol-practice', render: (r) => window.ModPolitics.renderMeetings(r) },
    'pol-kb': { title: '政治 · 一页纸手册', top: 'pol-practice', render: (r) => window.ModPolitics.renderKB(r) },
    'pro-recite': { title: '专业课 · 笃学默写', top: 'pro-recite', render: (r, o) => window.ModPro.renderRecite(r, o) },
    'pro-exams': { title: '专业课 · 南师真题', top: 'pro-recite', render: (r, o) => window.ModPro.renderExams(r, o) },
    'pro-ops': { title: '专业课 · 802操作专项', top: 'pro-recite', render: (r, o) => window.ModOps.render(r, o) }
  };

  const ROUTE_DATA = {
    'en-vocab': ['en_vocab_cards'],
    'pol-practice': ['politics_data'],
    'pol-tf': ['politics_data'],
    'pol-meetings': ['politics_data'],
    'pol-kb': ['politics_data'],
    'pro-recite': ['pro_knowledge', 'pro_exams'],
    'pro-exams': ['pro_knowledge', 'pro_exams'],
    'pro-ops': ['pro_ops_data', 'pro_knowledge']
  };

  let navSeq = 0;
  let timerInterval = null;
  let elapsedSecAccum = 0;

  function applyTheme() {
    const t = window.Core.state.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
    const btn = document.getElementById('theme-toggle');
    if (btn) btn.textContent = t === 'dark' ? '亮色' : '暗色';
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
      m.content = t === 'dark' ? '#09090B' : '#FAFAFA';
    });
    const cijianFrame = document.getElementById('cijian-iframe');
    if (cijianFrame && cijianFrame.contentWindow) {
      try { cijianFrame.contentWindow.postMessage({ type: 'yanmo-theme', theme: t }, '*'); } catch (e) {}
    }
  }

  function applySidebarState() {
    const shell = document.querySelector('.app-shell');
    if (!shell) return;
    const collapsed = !!window.Core.state.sidebarCollapsed;
    shell.classList.toggle('rail-collapsed', collapsed);
    const btn = document.getElementById('menu-toggle');
    if (btn) btn.setAttribute('aria-expanded', String(!collapsed));
  }

  function toggleSidebar() {
    if (window.innerWidth <= 820) {
      document.getElementById('rail').classList.toggle('open');
      return;
    }
    window.Core.state.sidebarCollapsed = !window.Core.state.sidebarCollapsed;
    window.Core.saveState();
    applySidebarState();
  }

  function refreshSidebarStats() {
    const { state, todayStr } = window.Core;
    const target = new Date((state.examDate || '2026-12-19') + 'T08:30:00');
    const diffDays = Math.max(0, Math.ceil((target - new Date()) / (1000 * 60 * 60 * 24)));

    const pill = document.getElementById('countdown-pill');
    if (pill) pill.textContent = `${diffDays}天`;

    const t = state.dailyLog[todayStr()] || { pol: 0, en: 0, pro: 0, minutes: 0 };
    const stBox = document.getElementById('sidebar-stats');
    if (stBox) {
      stBox.innerHTML = `今日 政<b>${t.pol || 0}</b> / 英<b>${t.en || 0}</b> / 专<b>${t.pro || 0}</b> / <b>${t.minutes || 0}m</b>`;
    }
  }

  function navigate(route, opts = {}) {
    const rKey = ROUTES[route] ? route : 'desk';
    const rDef = ROUTES[rKey];
    const { state, saveState } = window.Core;
    if (opts.clearReturn) window.Core.clearReturnPoint();
    state.route = rKey;
    saveState();

    document.querySelectorAll('.nav-btn[data-route]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.route === rKey);
    });
    document.querySelectorAll('.top-nav-btn[data-route], .mobile-nav-btn[data-route]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.route === rDef.top);
    });

    const crumb = document.getElementById('crumb');
    const sep = document.getElementById('crumb-sep');
    const showSubCrumb = rDef.top !== rKey && rDef.title;
    if (sep) sep.textContent = showSubCrumb ? '/' : '';
    if (crumb) crumb.textContent = showSubCrumb ? rDef.title : '';

    const rail = document.getElementById('rail');
    if (rail) rail.classList.remove('open');

    const vp = document.getElementById('viewport');
    const isStage = (rKey === 'en-reading' || rKey === 'en-vocab' || rKey === 'en-essay');
    vp.classList.toggle('stage-mode', isStage);
    vp.scrollTop = 0;

    const mySeq = ++navSeq;
    const need = ROUTE_DATA[rKey] || [];
    const missing = window.Core.getMissingData ? window.Core.getMissingData(need) : [];

    if (!missing.length) {
      rDef.render(vp, opts);
      refreshSidebarStats();
      return;
    }

    const { escHtml, DATA_PACKS, ensureData } = window.Core;
    const labels = missing.map(k => DATA_PACKS?.[k]?.label || k).join(' + ');
    vp.innerHTML = `
      <div class="container">
        <div class="card" style="max-width:520px;margin:32px auto;text-align:center;padding:28px 20px">
          <div class="loading-spinner" style="margin:0 auto 12px"></div>
          <div style="font-weight:600;margin-bottom:6px">正在按需加载模块数据…</div>
          <div style="font-size:12.5px;color:var(--muted)">${escHtml(labels)}</div>
          <div id="load-slow-tip" style="display:none;margin-top:12px;font-size:12px;color:var(--warn)">
            当前网络加载较慢（GitHub Pages 节点偶尔拥堵），可耐心等待或点击
            <button class="btn btn-xs" id="retry-nav-btn">重新加载</button>
          </div>
        </div>
      </div>`;

    const slowTimer = setTimeout(() => {
      const tip = document.getElementById('load-slow-tip');
      const retry = document.getElementById('retry-nav-btn');
      if (tip) tip.style.display = 'block';
      if (retry) retry.onclick = () => navigate(rKey, opts);
    }, 6000);

    ensureData(need).then(() => {
      clearTimeout(slowTimer);
      if (mySeq !== navSeq) return;
      rDef.render(vp, opts);
      refreshSidebarStats();
    }).catch((err) => {
      clearTimeout(slowTimer);
      if (mySeq !== navSeq) return;
      vp.innerHTML = `
        <div class="container">
          <div class="card" style="max-width:520px;margin:32px auto;text-align:center;padding:28px 20px;border-color:var(--bad)">
            <div style="font-weight:600;color:var(--bad);margin-bottom:6px">数据包加载失败</div>
            <div style="font-size:12.5px;color:var(--muted);margin-bottom:14px">${escHtml(err?.message || '网络连接中断')}</div>
            <button class="btn btn-sm btn-primary" id="retry-err-btn">点击重试</button>
          </div>
        </div>`;
      const rb = document.getElementById('retry-err-btn');
      if (rb) rb.onclick = () => navigate(rKey, opts);
    });
  }

  function formatClock(sec) {
    const s = Math.max(0, sec | 0);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function syncTimerUI() {
    const tm = window.Core.state.timer;
    const formatted = formatClock(tm.remainSec);
    const clock = document.getElementById('timer-clock');
    const miniClock = document.getElementById('mini-timer-clock');
    const miniBtn = document.getElementById('mini-timer-btn');
    const toggle = document.getElementById('timer-toggle');
    const modeBtn = document.getElementById('timer-mode');
    const lbl = document.getElementById('timer-label');
    if (clock) clock.textContent = formatted;
    if (miniClock) miniClock.textContent = formatted;
    if (miniBtn) miniBtn.classList.toggle('running', !!tm.running);
    if (toggle) toggle.textContent = tm.running ? '暂停' : '开始';
    const modeNames = { pomodoro: '25m 番茄钟', deep: '45m 沉浸', stopwatch: '正计时' };
    if (modeBtn) modeBtn.textContent = modeNames[tm.mode] || '25m 番茄钟';
    if (lbl) lbl.textContent = tm.running ? '专注中' : '专注计时';
  }

  function stopTimer() {
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
    window.Core.state.timer.running = false;
    window.Core.saveState();
    syncTimerUI();
  }

  function toggleTimer() {
    const { state, saveState, bumpDaily, showModal } = window.Core;
    const tm = state.timer;
    if (tm.running) { stopTimer(); return; }
    tm.running = true;
    saveState();
    syncTimerUI();
    timerInterval = setInterval(() => {
      if (tm.mode === 'stopwatch') tm.remainSec++;
      else if (tm.remainSec > 0) tm.remainSec--;
      elapsedSecAccum++;
      if (elapsedSecAccum >= 60) { elapsedSecAccum -= 60; bumpDaily('minutes', 1); }
      saveState();
      syncTimerUI();
      if (tm.mode !== 'stopwatch' && tm.remainSec <= 0) {
        stopTimer();
        showModal('专注完成', `<div style="font-size:14px">本轮 <b>${Math.round(tm.totalSec / 60)} 分钟</b>专注结束，休息 3 分钟。</div>`);
      }
    }, 1000);
  }

  function resetTimer() {
    stopTimer();
    const tm = window.Core.state.timer;
    tm.remainSec = tm.mode === 'stopwatch' ? 0 : tm.totalSec;
    elapsedSecAccum = 0;
    window.Core.saveState();
    syncTimerUI();
  }

  function cycleTimerMode() {
    stopTimer();
    const tm = window.Core.state.timer;
    if (tm.mode === 'pomodoro') { tm.mode = 'deep'; tm.totalSec = 45 * 60; tm.remainSec = 45 * 60; }
    else if (tm.mode === 'deep') { tm.mode = 'stopwatch'; tm.totalSec = 0; tm.remainSec = 0; }
    else { tm.mode = 'pomodoro'; tm.totalSec = 25 * 60; tm.remainSec = 25 * 60; }
    elapsedSecAccum = 0;
    window.Core.saveState();
    syncTimerUI();
  }

  function renderSearchHitsInto(rawQuery, resBox, onChosen) {
    const q = rawQuery.trim().toLowerCase();
    if (!q) {
      resBox.classList.remove('open');
      resBox.innerHTML = '';
      return;
    }

    const hits = [];
    const enIdx = window.EN_ARCHIVE_INDEX;
    const fastDeck = window.EN_VOCAB_CARDS?.fast;
    const pol = window.POLITICS_DATA || {};
    const kb = window.PRO_KB || {};
    const exams = window.PRO_EXAMS || [];

    // 1. English Reading & Essay Archive
    if (enIdx) {
      (enIdx.readingYears || []).forEach(y => {
        (y.texts || []).forEach(t => {
          if (hits.length >= 22) return;
          const label = `${y.year} t${t.text} text${t.text}`;
          if (label.includes(q)) {
            hits.push({
              subj: '英语阅读', pill: 'pill-en',
              title: `${y.year} Text ${t.text}（工作台内嵌打开）`,
              sub: `做题 (${t.solveSize}) / 复盘 (${t.reviewSize})`,
              go: () => navigate('en-reading', { year: y.year, text: t.text, mode: 'solve', clearReturn: true })
            });
          }
        });
      });
      (enIdx.essayHtmls || []).forEach(e => {
        if (hits.length >= 22) return;
        if (e.name.toLowerCase().includes(q) || '作文套写'.includes(q) || '小作文'.includes(q)) {
          hits.push({
            subj: e.category === 'small' ? '小作文套写' : '大作文套写', pill: 'pill-en',
            title: e.name,
            sub: `${e.year || ''} ${e.variant || ''} 内嵌模板`,
            go: () => navigate('en-essay', { tab: e.category || 'small', url: e.url, clearReturn: true })
          });
        }
      });
    }

    // 2. English Vocab SVG Cards (速成版纯单词)
    if (fastDeck) {
      for (let i = 0; i < fastDeck.rows.length; i++) {
        if (hits.length >= 22) break;
        const [word, freq, gIdx, img] = fastDeck.rows[i];
        if (word.toLowerCase().includes(q)) {
          hits.push({
            subj: '速成词卡', pill: 'pill-en',
            title: `${word} (词频 ${freq})`,
            sub: fastDeck.groups[gIdx]?.name || '',
            go: () => navigate('en-vocab', { groupIdx: gIdx, img, clearReturn: true })
          });
        }
      }
    }

    // 3. Politics
    (pol.tombstoneIndex || []).forEach(t => {
      if (hits.length >= 22) return;
      if (t.word.toLowerCase().includes(q)) {
        hits.push({
          subj: '墓碑词', pill: 'pill-pol',
          title: `${t.word} -> 方法 ${t.methodId}`,
          sub: '跳转解题方法手册高亮',
          go: () => window.ModPolitics.jumpToKB(t.methodId, true)
        });
      }
    });
    (pol.kbCards || []).forEach(c => {
      if (hits.length >= 22) return;
      if ((c.id + c.title + c.body).toLowerCase().includes(q)) {
        hits.push({
          subj: '政治知识点', pill: 'pill-pol',
          title: `${c.id} ${c.title}`,
          sub: c.body.slice(0, 66).replace(/\n/g, ' '),
          go: () => window.ModPolitics.jumpToKB(c.id, false)
        });
      }
    });

    // 4. Pro Knowledge Chapters & Exams
    (kb.chapters || []).forEach(ch => {
      (ch.sections || []).forEach(s => {
        if (hits.length >= 22) return;
        if ((s.title + s.body).toLowerCase().includes(q)) {
          hits.push({
            subj: '笃学三科', pill: 'pill-pro',
            title: `${s.part} · ${s.title}`,
            sub: s.body.replace(/[#*|>`]/g, '').slice(0, 66).replace(/\n/g, ' '),
            go: () => navigate('pro-recite', { secId: s.id, clearReturn: true })
          });
        }
      });
    });
    (exams || []).forEach(p => {
      (p.questions || []).forEach(eq => {
        if (hits.length >= 22) return;
        if ((eq.prompt + eq.sectionTitle + p.id).toLowerCase().includes(q)) {
          hits.push({
            subj: `真题 ${p.year}`, pill: 'pill-pro',
            title: eq.sectionTitle,
            sub: eq.prompt.slice(0, 66).replace(/\n/g, ' '),
            go: () => navigate('pro-exams', { paperId: p.id, qId: eq.id, clearReturn: true })
          });
        }
      });
    });

    const opsData = window.PRO_OPS_DATA;
    if (opsData) {
      const opsGroups = [
        ['trad', '繁简转换'], ['words', '文选字词/常识'], ['grammar', '文言语法句式'], ['liushu', '六书造字判断']
      ];
      opsGroups.forEach(([mk, mLabel]) => {
        (opsData[mk] || []).forEach(oq => {
          if (hits.length >= 22) return;
          const hay = ((oq.target || '') + ' ' + (oq.passage || '') + ' ' + oq.prompt + ' ' + (oq.source || '')).toLowerCase();
          if (hay.includes(q)) {
            hits.push({
              subj: `802专项·${mLabel}`, pill: 'pill-pro',
              title: oq.target || oq.subTopic || mLabel,
              sub: oq.prompt.slice(0, 66).replace(/\n/g, ' '),
              go: () => navigate('pro-ops', { mod: mk, qid: oq.id, clearReturn: true })
            });
          }
        });
      });
    }

    const { escHtml, hasAllDataLoaded, ensureData } = window.Core;
    const missingNote = (!hasAllDataLoaded || hasAllDataLoaded()) ? '' : `
      <div style="padding:8px 10px;border-top:1px solid var(--line);font-size:11.5px;color:var(--muted);display:flex;justify-content:space-between;align-items:center;gap:8px">
        <span>部分重型词库/专业课题库按需加载中…</span>
      </div>`;
    if (!hits.length) {
      resBox.innerHTML = `<div style="padding:14px;text-align:center;color:var(--muted);font-size:12.5px">未找到“${escHtml(rawQuery)}”</div>${missingNote}`;
    } else {
      resBox.innerHTML = hits.slice(0, 18).map((h, i) => `
        <div class="search-item" data-sidx="${i}">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:2px">
            <span class="pill ${h.pill}" style="font-size:11px">${escHtml(h.subj)}</span>
            <b style="font-size:13px">${escHtml(h.title)}</b>
          </div>
          <div style="font-size:12px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(h.sub)}</div>
        </div>
      `).join('') + missingNote;
      resBox.querySelectorAll('[data-sidx]').forEach(el => {
        el.onclick = () => {
          const item = hits[Number(el.dataset.sidx)];
          resBox.classList.remove('open');
          if (onChosen) onChosen();
          if (item.go) item.go();
        };
      });
    }
    if (hasAllDataLoaded && !hasAllDataLoaded()) {
      ensureData(['en_vocab_cards', 'politics_data', 'pro_knowledge', 'pro_exams', 'pro_ops_data']).then(() => {
        if (resBox.classList.contains('open') && rawQuery) {
          const curDesktop = document.getElementById('global-search')?.value;
          const curMobile = document.getElementById('mobile-search-input')?.value;
          if (curDesktop === rawQuery || curMobile === rawQuery) {
            renderSearchHitsInto(rawQuery, resBox, onChosen);
          }
        }
      }).catch(() => {});
    }
    resBox.classList.add('open');
  }

  function runGlobalSearch(rawQuery) {
    renderSearchHitsInto(rawQuery, document.getElementById('search-results'), () => {
      document.getElementById('global-search').value = '';
    });
  }

  function openBackupModal() {
    const { state, showModal, todayStr, escHtml } = window.Core;
    showModal('本地进度备份与恢复', `
      <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">做题进度、词卡掌握与默写草稿均离线保存在当前浏览器，可导出 JSON 备份。</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <button class="btn btn-sm btn-primary" id="bk-download">下载 JSON 备份</button>
        <label class="btn btn-sm" style="cursor:pointer">从文件导入<input type="file" id="bk-file" accept=".json,application/json" style="display:none"></label>
      </div>
      <textarea id="bk-area" class="desk-pad" style="min-height:140px;font-family:var(--font-mono);font-size:11.5px">${escHtml(JSON.stringify(state, null, 2))}</textarea>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px">
        <span id="bk-msg" style="font-size:12px;color:var(--muted)"></span>
        <button class="btn btn-sm btn-primary" id="bk-apply">恢复上方 JSON</button>
      </div>
    `);
    const msg = document.getElementById('bk-msg');
    document.getElementById('bk-download').onclick = () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `yanmo-sprint-backup-${todayStr()}.json`; a.click();
      URL.revokeObjectURL(url); msg.textContent = '已触发下载。';
    };
    const applyJson = (txt) => {
      try {
        const parsed = JSON.parse(txt);
        if (!parsed || typeof parsed !== 'object') return;
        localStorage.setItem('yanmo.sprint.desk.v1', JSON.stringify(parsed));
        location.reload();
      } catch (e) { msg.textContent = 'JSON 错误：' + e.message; }
    };
    document.getElementById('bk-apply').onclick = () => applyJson(document.getElementById('bk-area').value);
    document.getElementById('bk-file').onchange = (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const r = new FileReader(); r.onload = () => applyJson(r.result); r.readAsText(f, 'utf-8');
    };
  }

  function init() {
    window.Core.state.timer.running = false;
    applyTheme();
    applySidebarState();
    syncTimerUI();

    document.querySelectorAll('.nav-btn[data-route], .top-nav-btn[data-route], .mobile-nav-btn[data-route]').forEach(btn => {
      btn.onclick = () => navigate(btn.dataset.route, { clearReturn: true });
    });
    const ch = document.getElementById('crumb-home');
    if (ch) ch.onclick = (e) => { e.preventDefault(); navigate('desk', { clearReturn: true }); };

    document.getElementById('theme-toggle').onclick = () => {
      window.Core.state.theme = window.Core.state.theme === 'dark' ? 'light' : 'dark';
      window.Core.saveState();
      applyTheme();
    };
    window.addEventListener('message', (ev) => {
      if (ev.data && ev.data.type === 'cijian-sync' && ev.data.payload) {
        window.Core.ingestCijianSync(ev.data.payload);
        if (window.Core.state.route === 'desk' && window.ModDesk) {
          window.ModDesk.render(document.getElementById('viewport'));
        }
      }
    });
    document.getElementById('menu-toggle').onclick = toggleSidebar;
    const miniTimerBtn = document.getElementById('mini-timer-btn');
    if (miniTimerBtn) {
      miniTimerBtn.onclick = toggleTimer;
      miniTimerBtn.ondblclick = toggleSidebar;
    }

    document.getElementById('return-bar').onclick = () => window.Core.goReturnPoint();
    document.getElementById('timer-toggle').onclick = toggleTimer;
    document.getElementById('timer-reset').onclick = resetTimer;
    document.getElementById('timer-mode').onclick = cycleTimerMode;
    document.getElementById('backup-btn').onclick = openBackupModal;
    const syncBtn = document.getElementById('sync-btn');
    if (syncBtn && window.CloudSync) syncBtn.onclick = () => window.CloudSync.openSyncModal();

    const searchInp = document.getElementById('global-search');
    const searchRes = document.getElementById('search-results');
    searchInp.oninput = (e) => runGlobalSearch(e.target.value);
    searchInp.onfocus = () => { if (searchInp.value.trim()) runGlobalSearch(searchInp.value); };
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-wrap')) searchRes.classList.remove('open');
    });

    // Mobile search sheet
    const mSearchBtn = document.getElementById('mobile-search-btn');
    const mSearchSheet = document.getElementById('mobile-search-sheet');
    const mSearchInp = document.getElementById('mobile-search-input');
    const mSearchRes = document.getElementById('mobile-search-results');
    const mSearchClose = document.getElementById('mobile-search-close');
    const closeMobileSearch = () => {
      if (mSearchSheet) mSearchSheet.hidden = true;
      if (mSearchInp) mSearchInp.value = '';
      if (mSearchRes) mSearchRes.innerHTML = '';
    };
    if (mSearchBtn && mSearchSheet) {
      mSearchBtn.onclick = () => {
        mSearchSheet.hidden = false;
        setTimeout(() => mSearchInp && mSearchInp.focus(), 40);
      };
      mSearchClose.onclick = closeMobileSearch;
      mSearchSheet.onclick = (e) => { if (e.target === mSearchSheet) closeMobileSearch(); };
      mSearchInp.oninput = (e) => renderSearchHitsInto(e.target.value, mSearchRes, closeMobileSearch);
    }

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault(); searchInp.focus(); searchInp.select();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault(); toggleSidebar();
      }
      if (e.key === 'Escape') {
        searchRes.classList.remove('open');
        closeMobileSearch();
        const mr = document.getElementById('modal-root'); if (mr && mr.innerHTML) mr.innerHTML = '';
      }
    });

    navigate(window.Core.state.route || 'desk');
    if (window.CloudSync) window.CloudSync.init();

    // Preload small vocab index (169 KB) silently after desk paint so card counts & cijian sync stay exact
    setTimeout(() => {
      if (window.Core.ensureData) {
        window.Core.ensureData(['en_vocab_cards']).then(() => {
          if (window.Core.state.route === 'desk' && window.ModDesk) {
            window.ModDesk.render(document.getElementById('viewport'));
          }
        }).catch(() => {});
      }
    }, 900);

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  window.App = { navigate, refreshSidebarStats };
  document.addEventListener('DOMContentLoaded', init);
})();
