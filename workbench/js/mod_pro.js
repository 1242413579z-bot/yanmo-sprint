/* 专业课 · 笃学三科默写背诵 <-> 南师2009-2026真题精准双向串联 */
(function () {
  let recPart = 'all';
  let recStarOnly = false;
  let recExamOnly = false;
  let recSecId = 'ch01-1.3';
  let recMaskOn = true;
  let recFocus = 'split'; // 'split' | 'read' | 'write'

  let examPaperId = '2026-610';
  let examQType = 'all';
  let examYearFilter = 'all';
  let examActiveQId = null;

  function renderRecite(root, opts = {}) {
    const { state, saveState, escHtml, renderMd, evaluateKeywords, bumpDaily } = window.Core;
    const kb = window.PRO_KB;
    if (opts.secId) {
      recPart = 'all'; recStarOnly = false; recExamOnly = false;
      recSecId = opts.secId;
    }

    if (recPart === 'appendixA') {
      root.innerHTML = `
        <div class="container">
          <div class="filter-bar">
            ${['all', '古代汉语', '现代汉语', '语言学纲要', 'appendixA'].map(pt => `
              <button class="tab-chip ${recPart === pt ? 'active' : ''}" data-rpart="${pt}">${pt === 'all' ? '全部23章' : (pt === 'appendixA' ? '附录A 三科对照' : pt)}</button>
            `).join('')}
          </div>
          <div class="card">
            <div class="card-title">附录 A · 古代汉语 / 现代汉语 / 语言学纲要 知识对照表</div>
            <div class="md-body">
              <table>
                <thead><tr><th>知识板块</th><th>古代汉语</th><th>现代汉语</th><th>语言学纲要</th></tr></thead>
                <tbody>
                  ${kb.appendixA.map(r => `<tr><td><b>${escHtml(r.topic)}</b></td><td>${escHtml(r.guhan)}</td><td>${escHtml(r.xianhan)}</td><td>${escHtml(r.yugang)}</td></tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>`;
      root.querySelectorAll('[data-rpart]').forEach(b => {
        b.onclick = () => { recPart = b.dataset.rpart; renderRecite(root); };
      });
      return;
    }

    const filteredChs = kb.chapters.map(ch => {
      if (recPart !== 'all' && ch.part !== recPart) return null;
      const secs = ch.sections.filter(s => {
        if (recStarOnly && !s.hasStar) return false;
        if (recExamOnly && !(s.linkedExams && s.linkedExams.length) && !s.hasPastExam) return false;
        return true;
      });
      if (!secs.length) return null;
      return { ...ch, sections: secs };
    }).filter(Boolean);

    const flat = filteredChs.flatMap(c => c.sections);
    let curSec = flat.find(s => s.id === recSecId) || flat[0];
    if (curSec) recSecId = curSec.id;

    const draft = curSec ? (state.pro.secDrafts[curSec.id] || '') : '';
    const mastery = curSec ? (state.pro.secMastery[curSec.id] || '') : '';

    const gridCols = recFocus === 'split'
      ? '230px minmax(0,1.15fr) minmax(300px,0.85fr)'
      : '230px minmax(0,1fr)';

    root.innerHTML = `
      <div class="container">
        <div class="filter-bar">
          <select id="rec-part-sel" class="clean-select">
            ${['all', '古代汉语', '现代汉语', '语言学纲要', 'appendixA'].map(pt => `<option value="${pt}" ${recPart === pt ? 'selected' : ''}>${pt === 'all' ? '全书 23 章' : (pt === 'appendixA' ? '附录A 三科对照' : pt)}</option>`).join('')}
          </select>
          <button class="btn btn-xs ${recStarOnly ? 'btn-primary' : ''}" id="rec-star-btn">★ 只看重点</button>
          <button class="btn btn-xs ${recExamOnly ? 'btn-pro' : ''}" id="rec-exam-btn">含真题考点</button>
          <button class="btn btn-xs ${recMaskOn ? 'btn-pro' : ''}" id="rec-mask-btn">${recMaskOn ? '✓ 遮罩词' : '显示词'}</button>
          <button class="btn btn-xs" id="rec-go-exams">切换真题串联 →</button>
          <button class="btn btn-xs btn-pro" id="rec-go-ops">802 操作练习 →</button>
          <div style="margin-left:auto;display:flex;gap:4px">
            <button class="btn btn-xs ${recFocus === 'split' ? 'btn-pro' : ''}" data-rfocus="split">并排</button>
            <button class="btn btn-xs ${recFocus === 'read' ? 'btn-pro' : ''}" data-rfocus="read">仅看讲义</button>
            <button class="btn btn-xs ${recFocus === 'write' ? 'btn-pro' : ''}" data-rfocus="write">静心默写</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:${gridCols};gap:14px;align-items:start" id="rec-3col">
          <div class="card split-sticky" style="padding:10px">
            <details class="pro-nav-drawer" id="pro-nav-drawer" ${window.innerWidth > 1080 ? 'open' : ''}>
              <summary class="pro-nav-summary">
                <span>章节导航 (${flat.length}节)${curSec ? ' · 当前：' + escHtml(curSec.title) : ''}</span>
                <span style="font-size:11.5px;color:var(--muted)">展开 / 收起 ▾</span>
              </summary>
              <div style="font-size:12px;font-weight:700;color:var(--muted);margin-bottom:6px;margin-top:4px">全部章节 (${flat.length}节)</div>
              ${filteredChs.map(ch => `
                <details ${ch.sections.some(s => s.id === recSecId) ? 'open' : ''} style="margin-bottom:4px">
                  <summary style="cursor:pointer;font-size:12.5px;font-weight:700;padding:4px 6px;border-radius:5px;background:var(--surface-2)">${escHtml(ch.title)}</summary>
                  <div style="padding-left:6px;margin-top:3px">
                    ${ch.sections.map(s => {
                      const m = state.pro.secMastery[s.id];
                      return `
                        <button class="nav-btn ${s.id === recSecId ? 'active' : ''}" data-rsec="${s.id}" style="padding:4px 6px;font-size:12px">
                          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${s.hasStar ? '★ ' : ''}${escHtml(s.title)}</span>
                          ${m === 'ok' ? '<span style="color:var(--ok)">✓</span>' : (m === 'fuzzy' ? '<span style="color:var(--warn)">?</span>' : '')}
                        </button>`;
                    }).join('')}
                  </div>
                </details>
              `).join('')}
            </details>
          </div>

          ${recFocus !== 'write' ? `
            <div class="card">
              ${curSec ? `
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:10px;border-bottom:1px solid var(--line);padding-bottom:8px">
                  <div>
                    <span class="pill pill-pro">${escHtml(curSec.part)} · ${escHtml(curSec.chapterTitle)}</span>
                    <h3 style="margin:6px 0 0;font-size:16.5px">${escHtml(curSec.title)}</h3>
                  </div>
                  <div style="display:flex;gap:4px;flex-shrink:0">
                    <button class="btn btn-xs ${mastery === 'fuzzy' ? 'btn-primary' : ''}" data-smast="fuzzy">模糊</button>
                    <button class="btn btn-xs ${mastery === 'ok' ? 'btn-en' : ''}" data-smast="ok">✓ 已背稳</button>
                  </div>
                </div>
                <div class="md-body ${recMaskOn ? 'md-mask' : ''}" id="rec-md-view">
                  ${renderMd(curSec.body)}
                </div>
                ${(curSec.linkedExams && curSec.linkedExams.length) ? `
                  <div style="margin-top:16px;padding-top:10px;border-top:1px solid var(--line)">
                    <div style="font-size:12px;font-weight:700;color:var(--pro);margin-bottom:6px">考过本节的南师大真题（${curSec.linkedExams.length} 题 · 点击直达）</div>
                    <div style="display:flex;flex-wrap:wrap;gap:6px">
                      ${curSec.linkedExams.map(le => `<button class="btn btn-xs" data-jump-exam="${le.paperId}" data-jump-qid="${le.qId}">${escHtml(le.label)}</button>`).join('')}
                    </div>
                  </div>` : ''}
              ` : '当前筛选无内容。'}
            </div>
          ` : ''}

          ${recFocus !== 'read' ? `
            <div class="card split-sticky">
              <div class="card-title">
                <span>${curSec ? escHtml(curSec.title) : '以写代背 · 默写台'}</span>
                <span style="font-size:11.5px;color:var(--muted)">Ctrl+Enter 核验</span>
              </div>
              ${curSec ? `
                <div style="font-size:12px;color:var(--muted);margin-bottom:8px">
                  写下本节核心定义、分类框架或关键条文，对照本节 <b>${curSec.keywords.length}</b> 个核心得分词。
                </div>
                <textarea id="rec-draft" class="desk-pad tall" placeholder="在此边背边写下来：定义、分条要点、例字/例句...">${escHtml(draft)}</textarea>
                <div style="display:flex;gap:8px;margin-top:10px;justify-content:space-between;flex-wrap:wrap">
                  <button class="btn btn-sm" id="rec-clear">清空</button>
                  <div style="display:flex;gap:6px">
                    <button class="btn btn-sm" id="rec-master-next">✓ 标稳并下一节 →</button>
                    <button class="btn btn-sm btn-pro" id="rec-check">核验得分点</button>
                  </div>
                </div>
                <div id="rec-eval-box" style="margin-top:10px"></div>
              ` : ''}
            </div>
          ` : ''}
        </div>
      </div>
    `;

    root.querySelector('#rec-part-sel').onchange = (e) => { recPart = e.target.value; renderRecite(root); };
    root.querySelectorAll('[data-rfocus]').forEach(b => {
      b.onclick = () => { recFocus = b.dataset.rfocus; renderRecite(root); };
    });
    root.querySelector('#rec-star-btn').onclick = () => { recStarOnly = !recStarOnly; renderRecite(root); };
    root.querySelector('#rec-exam-btn').onclick = () => { recExamOnly = !recExamOnly; renderRecite(root); };
    root.querySelector('#rec-mask-btn').onclick = () => { recMaskOn = !recMaskOn; renderRecite(root); };
    root.querySelector('#rec-go-exams').onclick = () => window.App.navigate('pro-exams', { clearReturn: true });
    root.querySelector('#rec-go-ops').onclick = () => window.App.navigate('pro-ops', { clearReturn: true });
    root.querySelectorAll('[data-rsec]').forEach(b => {
      b.onclick = () => { recSecId = b.dataset.rsec; renderRecite(root); };
    });
    root.querySelectorAll('.md-mask strong').forEach(el => {
      el.onclick = () => el.classList.toggle('revealed');
    });

    if (!curSec) return;

    root.querySelectorAll('[data-smast]').forEach(b => {
      b.onclick = () => {
        const val = b.dataset.smast;
        state.pro.secMastery[curSec.id] = mastery === val ? '' : val;
        if (state.pro.secMastery[curSec.id] === 'ok') bumpDaily('pro', 1);
        saveState();
        renderRecite(root);
      };
    });

    const ta = root.querySelector('#rec-draft');
    if (ta) {
      ta.oninput = (e) => { state.pro.secDrafts[curSec.id] = e.target.value; saveState(); };
      const runCheck = () => {
        const res = evaluateKeywords(ta.value, curSec.body, curSec.keywords);
        const box = root.querySelector('#rec-eval-box');
        box.innerHTML = `
          <div style="padding:10px;border-radius:6px;background:var(--surface-2);border:1px solid var(--line);font-size:12.5px">
            <div style="margin-bottom:6px">关键词命中率：<b style="font-size:15px;color:${res.ratio >= 60 ? 'var(--ok)' : 'var(--warn)'}">${res.ratio}%</b> (${res.hits.length}/${res.total})</div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px">${res.hits.map(h => `<span class="kw-hit">✓ ${escHtml(h)}</span>`).join('')}</div>
            <div style="display:flex;flex-wrap:wrap;gap:4px">${res.misses.map(m => `<span class="kw-miss">漏: ${escHtml(m)}</span>`).join('')}</div>
          </div>`;
        bumpDaily('pro', 1);
      };
      root.querySelector('#rec-check').onclick = runCheck;
      ta.onkeydown = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runCheck(); } };
      root.querySelector('#rec-clear').onclick = () => { ta.value = ''; state.pro.secDrafts[curSec.id] = ''; saveState(); root.querySelector('#rec-eval-box').innerHTML = ''; };
      root.querySelector('#rec-master-next').onclick = () => {
        state.pro.secMastery[curSec.id] = 'ok';
        bumpDaily('pro', 1);
        saveState();
        const idx = flat.findIndex(s => s.id === curSec.id);
        if (idx >= 0 && idx < flat.length - 1) recSecId = flat[idx + 1].id;
        renderRecite(root);
      };
    }

    root.querySelectorAll('[data-jump-exam]').forEach(b => {
      b.onclick = () => {
        window.Core.setReturnPoint('pro-recite', curSec.title, () => renderRecite(document.getElementById('viewport'), { secId: curSec.id }));
        window.App.navigate('pro-exams', { paperId: b.dataset.jumpExam, qId: b.dataset.jumpQid });
      };
    });
  }

  function renderExams(root, opts = {}) {
    const { state, saveState, escHtml, renderMd, bumpDaily } = window.Core;
    const exams = window.PRO_EXAMS;
    const kb = window.PRO_KB;

    if (opts.paperId) {
      examPaperId = opts.paperId;
      examQType = 'all';
      examActiveQId = opts.qId || null;
    }

    const years = ['all', ...new Set(exams.map(p => p.year))];
    const availPapers = exams.filter(p => examYearFilter === 'all' || p.year === examYearFilter);
    let curPaper = availPapers.find(p => p.id === examPaperId) || availPapers[0];
    if (curPaper) examPaperId = curPaper.id;

    const qList = curPaper ? curPaper.questions.filter(q => examQType === 'all' || q.qType === examQType) : [];
    let curQ = qList.find(q => q.id === examActiveQId) || qList[0];
    if (curQ) examActiveQId = curQ.id;

    const secMap = {};
    kb.chapters.forEach(c => c.sections.forEach(s => { secMap[s.id] = s; }));

    const draftObj = curQ ? (state.pro.examDrafts[curQ.id] || {}) : {};
    const qIdx = curQ ? qList.findIndex(x => x.id === curQ.id) : 0;

    root.innerHTML = `
      <div class="container">
        <div class="filter-bar">
          <select id="ex-year" class="clean-select">
            ${years.map(y => `<option value="${y}" ${examYearFilter === y ? 'selected' : ''}>${y === 'all' ? '全部年份(2009–2026)' : y + '年'}</option>`).join('')}
          </select>
          <select id="ex-paper" class="clean-select" style="font-weight:600">
            ${availPapers.map(p => `<option value="${p.id}" ${p.id === examPaperId ? 'selected' : ''}>${p.year}-${p.code} ${escHtml(p.subject)} (${p.questionCount}题)</option>`).join('')}
          </select>
          <select id="ex-qtype" class="clean-select">
            <option value="all" ${examQType === 'all' ? 'selected' : ''}>全卷题型</option>
            ${['名词解释', '简答论述', '分析操作', '标点翻译', '字词解释', '选择填空', '专业写作'].map(qt => `<option value="${qt}" ${examQType === qt ? 'selected' : ''}>${qt}</option>`).join('')}
          </select>
          <button class="btn btn-xs btn-pro" style="margin-left:auto" id="ex-go-ops">802 操作练习 →</button>
          <button class="btn btn-xs" id="ex-go-recite">进入笃学三科默写 →</button>
        </div>

        ${curQ ? `
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
            ${qList.map((qx, idx) => {
              const done = state.pro.examDrafts[qx.id]?.done;
              return `<button class="btn btn-xs ${qx.id === curQ.id ? 'btn-pro' : (done ? 'btn-en' : '')}" data-pick-exq="${qx.id}">${idx + 1}. ${escHtml(qx.qType)}</button>`;
            }).join('')}
          </div>

          <div class="split-desk">
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap">
                <div>
                  <span class="pill pill-pro">${curQ.year}-${curQ.code} · ${escHtml(curQ.part)}</span>
                  <span class="pill">${escHtml(curQ.qType)}</span>
                </div>
                <span style="font-family:var(--font-mono);font-size:12px;color:var(--muted)">第 ${qIdx + 1} / ${qList.length} 题</span>
              </div>

              <div style="font-weight:700;font-size:15px;margin-bottom:8px">${escHtml(curQ.sectionTitle)}</div>
              <div class="md-body" style="padding:12px;background:var(--bg);border:1px solid var(--line);border-radius:8px;margin-bottom:12px">
                ${renderMd(curQ.prompt)}
              </div>

              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                <b style="font-size:13px">你的作答写字台</b>
                <span style="font-family:var(--font-mono);font-size:12px;color:var(--muted)" id="ex-wc">${(draftObj.text || '').replace(/\s+/g, '').length} 字</span>
              </div>
              <textarea id="ex-draft" class="desk-pad" placeholder="在此写下作答要点与推导过程...">${escHtml(draftObj.text || '')}</textarea>

              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;flex-wrap:wrap;gap:8px">
                <div style="display:flex;gap:6px">
                  <button class="btn btn-sm" id="ex-prev" ${qIdx === 0 ? 'disabled' : ''}>← 上一题</button>
                  <button class="btn btn-sm" id="ex-next" ${qIdx >= qList.length - 1 ? 'disabled' : ''}>下一题 →</button>
                </div>
                <div style="display:flex;gap:8px">
                  <button class="btn btn-sm ${draftObj.done ? 'btn-en' : ''}" id="ex-mark-done">${draftObj.done ? '✓ 已完成本题' : '标记为已刷'}</button>
                  <button class="btn btn-sm btn-pro" id="ex-toggle-ans">${draftObj.showAns ? '收起解析' : '查看解析'}</button>
                </div>
              </div>

              ${draftObj.showAns ? `
                <div style="margin-top:14px;padding:14px;border-radius:8px;border:1px solid var(--pro);background:var(--pro-soft)">
                  <div style="font-weight:700;margin-bottom:6px;color:var(--pro)">参考解析与思路</div>
                  <div class="md-body">${curQ.answer ? renderMd(curQ.answer) : '<span style="color:var(--muted)">2025年真题暂无合并官方解析，请直接查看右侧串联的《笃学三科知识全集》章节。</span>'}</div>
                </div>
              ` : ''}
            </div>

            <div class="card split-sticky">
              <div class="card-title">
                <span>精准关联知识点（《笃学》三科）</span>
                <span style="font-size:11.5px;color:var(--muted)">${(curQ.secLinks || []).length} 节</span>
              </div>

              ${(curQ.secLinks && curQ.secLinks.length) ? curQ.secLinks.map((sl, sidx) => {
                const secObj = secMap[sl.id];
                const mast = state.pro.secMastery[sl.id];
                return `
                  <div style="padding:10px 12px;margin-bottom:8px;border-radius:8px;border:1px solid var(--line);background:var(--bg)">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px">
                      <span style="font-weight:600;font-size:13px">${mast === 'ok' ? '✓ ' : ''}${escHtml(sl.title)}</span>
                      <button class="btn btn-xs btn-pro" data-jump-duxue="${sl.id}">跳三科默写 →</button>
                    </div>
                    ${secObj ? `<details ${sidx === 0 ? 'open' : ''}><summary style="cursor:pointer;font-size:12px;color:var(--focus)">展开讲义原文</summary><div class="md-body" style="margin-top:6px;max-height:280px;overflow-y:auto">${renderMd(secObj.body)}</div></details>` : ''}
                  </div>`;
              }).join('') : '<div style="font-size:12.5px;color:var(--muted)">本题暂无高匹配度对应章节，可点击右上角进入《笃学三科默写》按章节查找。</div>'}
            </div>
          </div>
        ` : '<div class="card">当前筛选下暂无试题。</div>'}
      </div>
    `;

    root.querySelector('#ex-year').onchange = (e) => { examYearFilter = e.target.value; examActiveQId = null; renderExams(root); };
    root.querySelector('#ex-paper').onchange = (e) => { examPaperId = e.target.value; examActiveQId = null; renderExams(root); };
    root.querySelector('#ex-qtype').onchange = (e) => { examQType = e.target.value; examActiveQId = null; renderExams(root); };
    root.querySelector('#ex-go-recite').onclick = () => window.App.navigate('pro-recite', { clearReturn: true });
    root.querySelector('#ex-go-ops').onclick = () => window.App.navigate('pro-ops', { clearReturn: true });
    root.querySelectorAll('[data-pick-exq]').forEach(b => {
      b.onclick = () => { examActiveQId = b.dataset.pickExq; renderExams(root); };
    });

    if (!curQ) return;
    const ta = root.querySelector('#ex-draft');
    ta.oninput = (e) => {
      if (!state.pro.examDrafts[curQ.id]) state.pro.examDrafts[curQ.id] = {};
      state.pro.examDrafts[curQ.id].text = e.target.value;
      saveState();
      root.querySelector('#ex-wc').textContent = e.target.value.replace(/\s+/g, '').length + ' 字';
    };
    root.querySelector('#ex-toggle-ans').onclick = () => {
      if (!state.pro.examDrafts[curQ.id]) state.pro.examDrafts[curQ.id] = {};
      state.pro.examDrafts[curQ.id].showAns = !state.pro.examDrafts[curQ.id].showAns;
      saveState();
      renderExams(root);
    };
    root.querySelector('#ex-mark-done').onclick = () => {
      if (!state.pro.examDrafts[curQ.id]) state.pro.examDrafts[curQ.id] = {};
      state.pro.examDrafts[curQ.id].done = !state.pro.examDrafts[curQ.id].done;
      if (state.pro.examDrafts[curQ.id].done) bumpDaily('pro', 1);
      saveState();
      renderExams(root);
    };
    root.querySelector('#ex-prev').onclick = () => { if (qIdx > 0) { examActiveQId = qList[qIdx - 1].id; renderExams(root); } };
    root.querySelector('#ex-next').onclick = () => { if (qIdx < qList.length - 1) { examActiveQId = qList[qIdx + 1].id; renderExams(root); } };

    root.querySelectorAll('[data-jump-duxue]').forEach(b => {
      b.onclick = () => {
        const sid = b.dataset.jumpDuxue;
        window.Core.setReturnPoint('pro-exams', `${curQ.year}-${curQ.code} 第${qIdx + 1}题`, () => renderExams(document.getElementById('viewport'), { paperId: curPaper.id, qId: curQ.id }));
        window.App.navigate('pro-recite', { secId: sid });
      };
    });
  }

  window.ModPro = { renderRecite, renderExams };
})();
