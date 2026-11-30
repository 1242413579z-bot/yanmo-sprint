/* 研墨 · 英语一集成工作台（原版阅读内嵌 / 3474 SVG 词卡速刷 / 大作文+全年份小作文套写与PDF） */
(function () {
  let vocabKeyHandler = null;
  let autoAdvanceTimer = null;

  function clearAutoAdvance() {
    if (autoAdvanceTimer) {
      clearTimeout(autoAdvanceTimer);
      autoAdvanceTimer = null;
    }
  }

  function detachVocabKeys() {
    clearAutoAdvance();
    if (vocabKeyHandler) {
      document.removeEventListener('keydown', vocabKeyHandler);
      vocabKeyHandler = null;
    }
  }

  // ==================== 1. 阅读真题（内嵌原版做题 / 复盘 HTML） ====================
  function renderReading(root, opts = {}) {
    detachVocabKeys();
    const { state, saveState, escHtml, bumpDaily } = window.Core;
    const enIdx = window.EN_ARCHIVE_INDEX;
    const years = enIdx.readingYears || [];

    if (opts.year) state.english.readYear = String(opts.year);
    if (opts.text) state.english.readText = Number(opts.text);
    if (opts.mode) state.english.readMode = opts.mode;

    const activeYear = years.find(y => y.year === state.english.readYear)?.year || years[0]?.year || '2014';
    state.english.readYear = activeYear;
    const yrObj = years.find(y => y.year === activeYear) || years[0];
    const texts = yrObj?.texts || [];

    const activeText = texts.some(t => t.text === Number(state.english.readText))
      ? Number(state.english.readText)
      : (texts[0]?.text || 1);
    state.english.readText = activeText;

    const mode = state.english.readMode === 'review' ? 'review' : 'solve';
    state.english.readMode = mode;
    saveState();

    const item = texts.find(t => t.text === activeText) || texts[0];
    const targetUrl = item ? (mode === 'review' ? item.reviewUrl : item.solveUrl) : '';
    const chkKey = `${activeYear}-T${activeText}`;
    const isDone = !!state.english.paperChecklist[chkKey];

    root.innerHTML = `
      <div class="embed-stage">
        <div class="embed-bar">
          <div class="embed-bar-group">
            <select class="clean-select" id="er-year" aria-label="选择年份">
              ${years.map(y => `<option value="${y.year}" ${y.year === activeYear ? 'selected' : ''}>${y.year} 年真题</option>`).join('')}
            </select>

            <div class="seg-group">
              ${texts.map(t => {
                const done = !!state.english.paperChecklist[`${activeYear}-T${t.text}`];
                return `<button class="seg-btn ${t.text === activeText ? 'active' : ''}" data-er-text="${t.text}">${done ? '✓ ' : ''}Text ${t.text}</button>`;
              }).join('')}
            </div>

            <div class="seg-group">
              <button class="seg-btn ${mode === 'solve' ? 'active' : ''}" data-er-mode="solve">做题模式</button>
              <button class="seg-btn ${mode === 'review' ? 'active' : ''}" data-er-mode="review">复盘模式</button>
            </div>
          </div>

          <div class="embed-bar-group">
            <button class="btn btn-xs ${isDone ? 'btn-en' : ''}" id="er-done-toggle">${isDone ? '✓ 已完成复盘' : '标记完成'}</button>
            ${targetUrl ? `<a class="btn btn-xs embed-hint-hide-sm" href="${escHtml(targetUrl)}" target="_blank">新窗口打开原页</a>` : ''}
          </div>
        </div>

        <div class="embed-frame-wrap">
          ${targetUrl
            ? `<iframe class="embed-frame" id="er-iframe" src="${escHtml(targetUrl)}" title="${activeYear} Text ${activeText}"></iframe>`
            : `<div style="padding:40px;text-align:center;color:var(--muted)">未找到对应阅读原文件</div>`}
        </div>
      </div>
    `;

    root.querySelector('#er-year').onchange = (e) => {
      state.english.readYear = e.target.value;
      state.english.readText = 1;
      saveState();
      renderReading(root);
    };
    root.querySelectorAll('[data-er-text]').forEach(btn => {
      btn.onclick = () => {
        state.english.readText = Number(btn.dataset.erText);
        saveState();
        renderReading(root);
      };
    });
    root.querySelectorAll('[data-er-mode]').forEach(btn => {
      btn.onclick = () => {
        state.english.readMode = btn.dataset.erMode;
        saveState();
        renderReading(root);
      };
    });
    root.querySelector('#er-done-toggle').onclick = () => {
      const nextVal = !state.english.paperChecklist[chkKey];
      state.english.paperChecklist[chkKey] = nextVal;
      saveState();
      if (nextVal) bumpDaily('en', 1);
      renderReading(root);
    };
  }

  // ==================== 2. 词间速刷 & SVG 单词词卡联动工作台 ====================
  let searchFilterText = '';
  let drawerOpen = false;
  let lastFeedbackText = '';
  let lastFeedbackTone = '';
  let syncNoticeText = '';

  function renderVocab(root, opts = {}) {
    detachVocabKeys();
    const { state, saveState, escHtml, bumpDaily } = window.Core;
    const deck = window.EN_VOCAB_CARDS?.fast;
    const enIdx = window.EN_ARCHIVE_INDEX;
    if (!deck) {
      root.innerHTML = `<div class="container"><div class="card">词卡数据包未加载</div></div>`;
      return;
    }

    if (opts.mode && ['cijian', 'cards'].includes(opts.mode)) {
      state.english.vocabMode = opts.mode;
    } else if (opts.groupIdx != null || opts.img) {
      state.english.vocabMode = 'cards';
    } else if (!['cijian', 'cards'].includes(state.english.vocabMode)) {
      state.english.vocabMode = 'cijian';
    }

    const vocabMode = state.english.vocabMode;

    if (vocabMode === 'cijian') {
      saveState();
      const themeParam = encodeURIComponent(state.theme === 'dark' ? 'dark' : 'light');
      root.innerHTML = `
        <div class="embed-stage">
          <div class="embed-bar">
            <div class="embed-bar-group">
              <div class="seg-group">
                <button class="seg-btn active" data-vc-mode="cijian">词间 · 记忆速刷 (3,480)</button>
                <button class="seg-btn" data-vc-mode="cards">SVG 图库 (${deck.rowCount})</button>
              </div>
              <span class="embed-hint-hide-sm" style="font-size:12px;color:var(--muted)">已补全缺失短语 · 与 SVG 图库共享已斩 / 生词 / 模糊及当前位置</span>
            </div>
            <div class="embed-bar-group embed-hint-hide-sm">
              <a class="btn btn-xs" href="workbench/cijian.html" target="_blank">独立窗口打开</a>
              <a class="btn btn-xs" href="${escHtml(enIdx.vocabFastTableUrl)}" target="_blank">原版总表</a>
            </div>
          </div>
          <div class="embed-frame-wrap">
            <iframe class="embed-frame" id="cijian-iframe" src="workbench/cijian.html?theme=${themeParam}" title="词间 · 英语一单词速刷"></iframe>
          </div>
        </div>
      `;
      root.querySelectorAll('[data-vc-mode]').forEach(btn => {
        btn.onclick = () => {
          if (btn.dataset.vcMode === state.english.vocabMode) return;
          state.english.vocabMode = btn.dataset.vcMode;
          saveState();
          renderVocab(root, btn.dataset.vcMode === 'cards' ? { syncFromCijian: true } : {});
        };
      });
      return;
    }

    const unifiedMap = window.Core.getUnifiedVocabMap ? window.Core.getUnifiedVocabMap() : {};
    const getStatus = (word) => unifiedMap[window.Core.normVocabKey(word)] || 'unseen';

    let cntKnown = 0, cntUnknown = 0, cntFuzzy = 0;
    const rowByKey = new Map();
    const allRows = deck.rows.map(r => {
      const obj = {
        word: r[0],
        freq: r[1],
        gIdx: r[2],
        img: r[3],
        isPhrase: !!r[4],
        status: getStatus(r[0])
      };
      const k = window.Core.normVocabKey(obj.word);
      if (!rowByKey.has(k)) rowByKey.set(k, obj);
      if (obj.status === 'known') cntKnown++;
      else if (obj.status === 'unknown') cntUnknown++;
      else if (obj.status === 'fuzzy') cntFuzzy++;
      return obj;
    });

    if (opts.groupIdx != null) {
      state.english.vocabGroupIdx = Number(opts.groupIdx);
      state.english.vocabStatusFilter = 'all';
      state.english.vocabCursor = 0;
      searchFilterText = '';
      lastFeedbackText = '';
      syncNoticeText = '';
    } else if (!opts.img) {
      const cInfo = window.Core.getCijianCursorInfo ? window.Core.getCijianCursorInfo() : { currentWord: '', queue: [], syncSeq: 0 };
      const shouldSync = !!opts.syncFromCijian || (cInfo.currentWord && cInfo.syncSeq > (Number(state.english.vocabSyncedSeq) || 0));
      if (shouldSync) {
        let targetRow = cInfo.currentWord ? rowByKey.get(window.Core.normVocabKey(cInfo.currentWord)) : null;
        if (!targetRow && cInfo.queue && cInfo.queue.length > 1) {
          for (let qi = 1; qi < cInfo.queue.length; qi++) {
            const cand = rowByKey.get(window.Core.normVocabKey(cInfo.queue[qi]));
            if (cand) { targetRow = cand; break; }
          }
        }
        if (targetRow) {
          const bookletRowsForTarget = allRows.filter(c => c.gIdx === targetRow.gIdx);
          const idxInBooklet = bookletRowsForTarget.findIndex(c => c.img === targetRow.img);
          state.english.vocabGroupIdx = targetRow.gIdx;
          state.english.vocabCursor = Math.max(0, idxInBooklet);
          state.english.vocabStatusFilter = 'all';
          searchFilterText = '';
          lastFeedbackText = '';
          syncNoticeText = (cInfo.currentWord && window.Core.normVocabKey(targetRow.word) !== window.Core.normVocabKey(cInfo.currentWord))
            ? `词间当前词「${cInfo.currentWord}」属深埋扩展卡，已同步邻近速成词：${targetRow.word}`
            : `已同步词间速刷当前词：${targetRow.word}`;
        } else {
          syncNoticeText = '';
        }
        state.english.vocabSyncedSeq = Math.max(cInfo.syncSeq || 0, Number(state.english.vocabSyncedSeq) || 0, Date.now());
      }
    }

    let activeGroupIdx = Number(state.english.vocabGroupIdx);
    if (!deck.groups.some(g => g.id === activeGroupIdx)) {
      activeGroupIdx = deck.groups[0]?.id ?? 0;
    }
    state.english.vocabGroupIdx = activeGroupIdx;

    const validFilters = ['all', 'unseen', 'unknown', 'fuzzy', 'known', 'all-known', 'all-unknown', 'all-fuzzy'];
    const statusFilter = validFilters.includes(state.english.vocabStatusFilter) ? state.english.vocabStatusFilter : 'all';
    state.english.vocabStatusFilter = statusFilter;

    const zoom = state.english.vocabZoom || 'normal';
    const autoNext = state.english.vocabAutoNext !== false;

    const bookletAll = allRows.filter(c => c.gIdx === activeGroupIdx);
    const bookletKnown = bookletAll.filter(c => c.status === 'known').length;
    const bookletUnknown = bookletAll.filter(c => c.status === 'unknown').length;
    const bookletFuzzy = bookletAll.filter(c => c.status === 'fuzzy').length;

    const q = searchFilterText.trim().toLowerCase();
    const isGlobalStatusFilter = statusFilter.startsWith('all-');
    let pool = [];
    if (q) {
      pool = allRows.filter(c => c.word.toLowerCase().includes(q));
    } else if (statusFilter === 'all-known') {
      pool = allRows.filter(c => c.status === 'known');
    } else if (statusFilter === 'all-unknown') {
      pool = allRows.filter(c => c.status === 'unknown');
    } else if (statusFilter === 'all-fuzzy') {
      pool = allRows.filter(c => c.status === 'fuzzy');
    } else {
      pool = bookletAll.filter(c => {
        if (statusFilter === 'unseen') return c.status !== 'known';
        if (statusFilter === 'unknown') return c.status === 'unknown';
        if (statusFilter === 'fuzzy') return c.status === 'fuzzy';
        if (statusFilter === 'known') return c.status === 'known';
        return true;
      });
    }

    if (opts.img) {
      const idx = pool.findIndex(c => c.img === opts.img);
      if (idx >= 0) state.english.vocabCursor = idx;
    }

    let cursor = Math.max(0, Math.min(state.english.vocabCursor || 0, Math.max(0, pool.length - 1)));
    state.english.vocabCursor = cursor;
    saveState();

    const activeCard = pool[cursor];
    const activeStatus = activeCard ? activeCard.status : 'unseen';
    const statusLabelMap = { unseen: '未标记', unknown: '生词', fuzzy: '模糊', known: '已斩' };
    const statusPillMap = { unseen: '', unknown: 'pill-bad', fuzzy: 'pill-warn', known: 'pill-ok' };

    const zoomClass = zoom === 'compact' ? 'zoom-compact' : (zoom === 'wide' ? 'zoom-wide' : '');
    const drawerList = (isGlobalStatusFilter || q) ? pool : bookletAll;

    root.innerHTML = `
      <div class="vocab-stage">
        <div class="embed-bar">
          <div class="embed-bar-group">
            <div class="seg-group">
              <button class="seg-btn" data-vc-mode="cijian">词间速刷 (3,480)</button>
              <button class="seg-btn active" data-vc-mode="cards">SVG 图库 (${deck.rowCount})</button>
            </div>

            ${!q && !isGlobalStatusFilter ? `
              <select class="clean-select" id="vc-group" style="max-width:255px" aria-label="选择册次">
                ${deck.groups.map(g => `<option value="${g.id}" ${g.id === activeGroupIdx ? 'selected' : ''}>${escHtml(g.name)} [实有${g.count}]</option>`).join('')}
              </select>
            ` : ''}

            ${!q ? `
              <select class="clean-select" id="vc-filter" aria-label="状态筛选">
                <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>本册全部 (${bookletAll.length})</option>
                <option value="unseen" ${statusFilter === 'unseen' ? 'selected' : ''}>本册未斩</option>
                <option value="unknown" ${statusFilter === 'unknown' ? 'selected' : ''}>本册生词 (${bookletUnknown})</option>
                <option value="fuzzy" ${statusFilter === 'fuzzy' ? 'selected' : ''}>本册模糊 (${bookletFuzzy})</option>
                <option value="known" ${statusFilter === 'known' ? 'selected' : ''}>本册已斩 (${bookletKnown})</option>
                <option value="all-known" ${statusFilter === 'all-known' ? 'selected' : ''}>全库已斩 (${cntKnown})</option>
                <option value="all-unknown" ${statusFilter === 'all-unknown' ? 'selected' : ''}>全库生词 (${cntUnknown})</option>
                <option value="all-fuzzy" ${statusFilter === 'all-fuzzy' ? 'selected' : ''}>全库模糊 (${cntFuzzy})</option>
              </select>
            ` : ''}
          </div>

          <div class="embed-bar-group">
            <select class="clean-select" id="vc-zoom" title="调整 SVG 词卡大小">
              <option value="compact" ${zoom === 'compact' ? 'selected' : ''}>紧凑卡片</option>
              <option value="normal" ${zoom === 'normal' ? 'selected' : ''}>清晰标准</option>
              <option value="wide" ${zoom === 'wide' ? 'selected' : ''}>大字铺满</option>
            </select>
            <input type="text" class="search-input" id="vc-search" style="width:145px;padding-left:10px" value="${escHtml(searchFilterText)}" placeholder="全库找词...">
            <button class="btn btn-xs ${drawerOpen ? 'btn-primary' : ''}" id="vc-drawer-btn">${drawerOpen ? '收起词表' : (isGlobalStatusFilter || q ? '列表全览' : '本册词表')}</button>
            <a class="btn btn-xs" href="${escHtml(enIdx.vocabFastTableUrl)}" target="_blank">原版总表</a>
          </div>
        </div>

        <div class="vocab-canvas" id="vc-canvas">
          ${activeCard ? `
            <div class="vocab-meta-bar">
              <div class="vocab-word-head">
                <span class="vocab-word-title">${escHtml(activeCard.word)}</span>
                <span class="vocab-freq">词频 ${escHtml(activeCard.freq)}</span>
                <span class="pill ${statusPillMap[activeStatus]}" id="vc-status-pill">${statusLabelMap[activeStatus]}</span>
                ${syncNoticeText ? `<span class="pill pill-en" id="vc-sync-pill">${escHtml(syncNoticeText)}</span>` : ''}
              </div>
              <span>
                ${q ? `匹配“${escHtml(q)}” · ${cursor + 1} / ${pool.length}` : `${escHtml(deck.groups[activeCard.gIdx]?.name || '')} · 第 ${cursor + 1} / ${pool.length}`}
              </span>
            </div>

            ${drawerOpen ? `
              <div class="vocab-drawer">
                ${drawerList.map((c) => {
                  const isCurr = c.img === activeCard.img;
                  return `<button class="vocab-word-chip ${isCurr ? 'active' : ''}" data-vc-jump="${escHtml(c.img)}" data-vc-jump-g="${c.gIdx}"><span class="status-dot ${c.status}"></span>${escHtml(c.word)}</button>`;
                }).join('')}
              </div>
            ` : ''}

            <div class="vocab-actions">
              <button class="btn btn-sm" id="vc-prev" ${cursor <= 0 ? 'disabled' : ''}>← 上一词</button>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                <button class="rate-btn ${activeStatus === 'unknown' ? 'is-unknown' : ''}" data-vc-mark="unknown">生词 [1]</button>
                <button class="rate-btn ${activeStatus === 'fuzzy' ? 'is-fuzzy' : ''}" data-vc-mark="fuzzy">模糊 [2]</button>
                <button class="rate-btn ${activeStatus === 'known' ? 'is-known' : ''}" data-vc-mark="known">已斩 [3]</button>
                <label style="display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--muted);margin-left:4px;cursor:pointer">
                  <input type="checkbox" id="vc-autonext" ${autoNext ? 'checked' : ''}>自动下词
                </label>
              </div>
              <button class="btn btn-sm" id="vc-next">${cursor < pool.length - 1 ? '下一词 →' : (!isGlobalStatusFilter && !q ? '下一册 →' : '末尾')}</button>
            </div>

            <div class="vocab-feedback-bar" id="vc-feedback">
              ${lastFeedbackText ? `<span class="pill ${statusPillMap[lastFeedbackTone]}">${escHtml(lastFeedbackText)}</span>` : '<span style="color:var(--muted);font-size:12px">已与词间速刷同步 · 快捷键：1 生词 · 2 模糊 · 3 已斩 · ← / → 切换卡片</span>'}
            </div>

            <div class="vocab-card-holder">
              <img class="svg-card-img ${zoomClass}" id="vc-svg-img" src="${escHtml(deck.imgBase + '/' + activeCard.img)}" alt="${escHtml(activeCard.word)}">
            </div>
          ` : `
            <div class="card" style="max-width:460px;text-align:center;margin-top:40px">
              <div style="font-weight:600;margin-bottom:6px">${q ? '未找到匹配词条' : '当前筛选下暂无词卡'}</div>
              <div style="font-size:12.5px;color:var(--muted);margin-bottom:14px">${q ? '请尝试更换英文拼写关键词。' : '当前筛选条件下无词卡，点击下方恢复显示本册全部。'}</div>
              <button class="btn btn-sm btn-primary" id="vc-reset-filter">恢复本册全部词卡</button>
            </div>
          `}
        </div>
      </div>
    `;

    root.querySelectorAll('[data-vc-mode]').forEach(btn => {
      btn.onclick = () => {
        clearAutoAdvance();
        if (btn.dataset.vcMode === state.english.vocabMode) return;
        state.english.vocabMode = btn.dataset.vcMode;
        saveState();
        renderVocab(root, btn.dataset.vcMode === 'cards' ? { syncFromCijian: true } : {});
      };
    });

    const grpSel = root.querySelector('#vc-group');
    if (grpSel) grpSel.onchange = (e) => {
      clearAutoAdvance();
      lastFeedbackText = '';
      syncNoticeText = '';
      state.english.vocabGroupIdx = Number(e.target.value);
      state.english.vocabCursor = 0;
      searchFilterText = '';
      saveState();
      renderVocab(root);
    };

    const fltSel = root.querySelector('#vc-filter');
    if (fltSel) fltSel.onchange = (e) => {
      clearAutoAdvance();
      lastFeedbackText = '';
      syncNoticeText = '';
      state.english.vocabStatusFilter = e.target.value;
      state.english.vocabCursor = 0;
      saveState();
      renderVocab(root);
    };

    const zoomSel = root.querySelector('#vc-zoom');
    if (zoomSel) zoomSel.onchange = (e) => {
      state.english.vocabZoom = e.target.value;
      saveState();
      renderVocab(root);
    };

    const autoChk = root.querySelector('#vc-autonext');
    if (autoChk) autoChk.onchange = (e) => {
      state.english.vocabAutoNext = !!e.target.checked;
      saveState();
    };

    const searchInp = root.querySelector('#vc-search');
    if (searchInp) searchInp.oninput = (e) => {
      clearAutoAdvance();
      lastFeedbackText = '';
      syncNoticeText = '';
      searchFilterText = e.target.value;
      state.english.vocabCursor = 0;
      renderVocab(root);
      const refocused = root.querySelector('#vc-search');
      if (refocused) {
        refocused.focus();
        refocused.setSelectionRange(refocused.value.length, refocused.value.length);
      }
    };

    const drBtn = root.querySelector('#vc-drawer-btn');
    if (drBtn) drBtn.onclick = () => { drawerOpen = !drawerOpen; renderVocab(root); };

    const resetBtn = root.querySelector('#vc-reset-filter');
    if (resetBtn) resetBtn.onclick = () => {
      searchFilterText = '';
      lastFeedbackText = '';
      syncNoticeText = '';
      state.english.vocabStatusFilter = 'all';
      state.english.vocabCursor = 0;
      saveState();
      renderVocab(root);
    };

    root.querySelectorAll('[data-vc-jump]').forEach(btn => {
      btn.onclick = () => {
        clearAutoAdvance();
        lastFeedbackText = '';
        syncNoticeText = '';
        const img = btn.dataset.vcJump;
        let idx = pool.findIndex(c => c.img === img);
        if (idx < 0 && !isGlobalStatusFilter) {
          state.english.vocabStatusFilter = 'all';
          idx = bookletAll.findIndex(c => c.img === img);
        }
        state.english.vocabCursor = Math.max(0, idx);
        saveState();
        renderVocab(root);
      };
    });

    const stepCard = (delta) => {
      clearAutoAdvance();
      lastFeedbackText = '';
      syncNoticeText = '';
      if (delta > 0 && cursor >= pool.length - 1 && !isGlobalStatusFilter && !q) {
        const pos = deck.groups.findIndex(g => g.id === activeGroupIdx);
        if (pos >= 0 && pos + 1 < deck.groups.length) {
          state.english.vocabGroupIdx = deck.groups[pos + 1].id;
          state.english.vocabCursor = 0;
          saveState();
          renderVocab(root);
        }
        return;
      }
      state.english.vocabCursor = Math.max(0, Math.min(cursor + delta, Math.max(0, pool.length - 1)));
      saveState();
      renderVocab(root);
    };

    const markWithFeedback = (statusVal) => {
      if (!activeCard) return;
      clearAutoAdvance();
      syncNoticeText = '';
      if (window.Core.setUnifiedVocabStatus) {
        window.Core.setUnifiedVocabStatus(activeCard.word, statusVal, activeCard.img);
      } else {
        state.english.vocabSvgMastery[`fast:${activeCard.img}`] = statusVal;
        saveState();
      }
      if (statusVal === 'known') bumpDaily('en', 1);

      lastFeedbackTone = statusVal;
      const lbl = statusLabelMap[statusVal];
      lastFeedbackText = autoNext
        ? `已标记「${activeCard.word}」为 ${lbl}（已同步词间），即将切换下一词`
        : `已标记「${activeCard.word}」为 ${lbl}（已同步词间）`;
      renderVocab(root);

      if (autoNext) {
        autoAdvanceTimer = setTimeout(() => {
          autoAdvanceTimer = null;
          if (window.Core.state.route !== 'en-vocab' || window.Core.state.english.vocabMode !== 'cards') return;
          lastFeedbackText = '';
          const shrinksPool = (statusFilter === 'unseen' && statusVal === 'known')
            || (statusFilter === 'unknown' && statusVal !== 'unknown')
            || (statusFilter === 'fuzzy' && statusVal !== 'fuzzy')
            || (statusFilter === 'known' && statusVal !== 'known')
            || (statusFilter === 'all-unknown' && statusVal !== 'unknown')
            || (statusFilter === 'all-fuzzy' && statusVal !== 'fuzzy')
            || (statusFilter === 'all-known' && statusVal !== 'known');
          if (shrinksPool) {
            renderVocab(root);
          } else if (cursor < pool.length - 1) {
            state.english.vocabCursor = cursor + 1;
            saveState();
            renderVocab(root);
          } else {
            renderVocab(root);
          }
        }, 520);
      }
    };

    const prevBtn = root.querySelector('#vc-prev');
    const nextBtn = root.querySelector('#vc-next');
    if (prevBtn) prevBtn.onclick = () => stepCard(-1);
    if (nextBtn) nextBtn.onclick = () => stepCard(1);
    root.querySelectorAll('[data-vc-mark]').forEach(btn => {
      btn.onclick = () => markWithFeedback(btn.dataset.vcMark);
    });

    vocabKeyHandler = (e) => {
      if (window.Core.state.route !== 'en-vocab' || window.Core.state.english.vocabMode !== 'cards') return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); stepCard(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); stepCard(1); }
      else if (e.key === '1') { e.preventDefault(); markWithFeedback('unknown'); }
      else if (e.key === '2') { e.preventDefault(); markWithFeedback('fuzzy'); }
      else if (e.key === '3') { e.preventDefault(); markWithFeedback('known'); }
    };
    document.addEventListener('keydown', vocabKeyHandler);
  }

  // ==================== 3. 大小作文（小作文 2010-2026 + 大作文 2020-2026 + 打印版 PDF） ====================
  function renderEssay(root, opts = {}) {
    detachVocabKeys();
    const { state, saveState, escHtml } = window.Core;
    const enIdx = window.EN_ARCHIVE_INDEX;

    if (opts.tab && ['small', 'big', 'pdf'].includes(opts.tab)) {
      state.english.essayTab = opts.tab;
    } else if (!['small', 'big', 'pdf'].includes(state.english.essayTab)) {
      state.english.essayTab = 'small';
    }

    const tab = state.english.essayTab;
    const smallList = enIdx.smallEssayHtmls || [];
    const bigList = enIdx.bigEssayHtmls || [];
    const pdfs = enIdx.essayPdfs || [];

    if (opts.url) {
      if (opts.tab === 'big' || bigList.some(b => b.url === opts.url)) {
        state.english.essayHtmlUrl = opts.url;
        state.english.essayTab = 'big';
      } else {
        state.english.essaySmallUrl = opts.url;
        state.english.essayTab = 'small';
      }
    }

    const activeTab = state.english.essayTab;
    const activeBig = bigList.find(h => h.url === state.english.essayHtmlUrl) || bigList.find(h => h.year === '2026') || bigList[0];
    if (activeBig) state.english.essayHtmlUrl = activeBig.url;

    const activeSmall = smallList.find(h => h.url === state.english.essaySmallUrl) || smallList.find(h => h.year === '2026' && h.variant === '速通版') || smallList[0];
    if (activeSmall) state.english.essaySmallUrl = activeSmall.url;

    const activePdf = pdfs.find(p => p.url === state.english.essayPdfUrl) || pdfs[0];
    if (activePdf) state.english.essayPdfUrl = activePdf.url;

    saveState();

    const curList = activeTab === 'big' ? bigList : smallList;
    const curItem = activeTab === 'big' ? activeBig : activeSmall;
    const years = [...new Set(curList.map(h => h.year).filter(Boolean))].sort().reverse();
    const curYear = curItem?.year || years[0] || '';
    const yearVariants = curList.filter(h => h.year === curYear);

    const iframeUrl = activeTab === 'pdf' ? (activePdf?.url || '') : (curItem?.url || '');
    const iframeTitle = activeTab === 'pdf' ? (activePdf?.name || '') : (curItem?.name || '');

    root.innerHTML = `
      <div class="embed-stage">
        <div class="embed-bar">
          <div class="embed-bar-group">
            <div class="seg-group">
              <button class="seg-btn ${activeTab === 'small' ? 'active' : ''}" data-es-tab="small">小作文 2010–26 (${smallList.length})</button>
              <button class="seg-btn ${activeTab === 'big' ? 'active' : ''}" data-es-tab="big">大作文 2020–26 (${bigList.length})</button>
              <button class="seg-btn ${activeTab === 'pdf' ? 'active' : ''}" data-es-tab="pdf">打印版 PDF (${pdfs.length})</button>
            </div>

            ${activeTab !== 'pdf' ? `
              <select class="clean-select" id="es-year" aria-label="选择年份">
                ${years.map(y => `<option value="${y}" ${y === curYear ? 'selected' : ''}>${y} 年</option>`).join('')}
              </select>
              <div class="seg-group">
                ${yearVariants.map(v => `
                  <button class="seg-btn ${v.url === curItem?.url ? 'active' : ''}" data-es-var="${escHtml(v.url)}">${escHtml(v.variant)}</button>
                `).join('')}
              </div>
            ` : `
              <select class="clean-select" id="es-pdf-sel" style="max-width:380px">
                ${pdfs.map(p => `<option value="${escHtml(p.url)}" ${p.url === activePdf?.url ? 'selected' : ''}>${escHtml(p.name)} (${p.size})</option>`).join('')}
              </select>
            `}
          </div>

          <div class="embed-bar-group">
            ${iframeUrl ? `<a class="btn btn-xs ${activeTab === 'pdf' ? 'btn-primary' : ''}" href="${escHtml(iframeUrl)}" target="_blank" rel="noopener">${activeTab === 'pdf' ? '新窗口 / 手机系统阅读器打开 PDF ↗' : '新窗口打开'}</a>` : ''}
          </div>
        </div>

        <div class="embed-frame-wrap">
          ${iframeUrl
            ? `<iframe class="embed-frame" src="${escHtml(iframeUrl)}" title="${escHtml(iframeTitle)}"></iframe>`
            : `<div style="padding:40px;text-align:center;color:var(--muted)">暂无内容</div>`}
        </div>
      </div>
    `;

    root.querySelectorAll('[data-es-tab]').forEach(btn => {
      btn.onclick = () => {
        state.english.essayTab = btn.dataset.esTab;
        saveState();
        renderEssay(root);
      };
    });

    const yrSel = root.querySelector('#es-year');
    if (yrSel) yrSel.onchange = (e) => {
      const targetList = activeTab === 'big' ? bigList : smallList;
      // Preserve same variant when switching year if possible
      const prevVar = curItem?.variant || '';
      const next = targetList.find(h => h.year === e.target.value && h.variant === prevVar)
        || targetList.find(h => h.year === e.target.value);
      if (next) {
        if (activeTab === 'big') state.english.essayHtmlUrl = next.url;
        else state.english.essaySmallUrl = next.url;
      }
      saveState();
      renderEssay(root);
    };

    root.querySelectorAll('[data-es-var]').forEach(btn => {
      btn.onclick = () => {
        if (activeTab === 'big') state.english.essayHtmlUrl = btn.dataset.esVar;
        else state.english.essaySmallUrl = btn.dataset.esVar;
        saveState();
        renderEssay(root);
      };
    });

    const pdfSel = root.querySelector('#es-pdf-sel');
    if (pdfSel) pdfSel.onchange = (e) => {
      state.english.essayPdfUrl = e.target.value;
      saveState();
      renderEssay(root);
    };
  }

  window.ModEnglish = {
    renderReading,
    renderVocab,
    renderEssay
  };
})();
