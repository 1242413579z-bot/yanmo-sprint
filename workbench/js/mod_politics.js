/* 政治 · 澄潇宇一页纸刷题与知识点串联台 */
(function () {
  let activeQIdx = 0;
  let filterCh = 'all';
  let filterType = 'all';
  let filterStatus = 'all';
  let autoJumpSingle = false;
  let crossedMap = {}; // qid -> { A: bool, ... }
  let activeTfIdx = 0;
  let tfFilter = 'all';
  let kbTab = 'kb'; // 'kb' | 'method' | 'tomb' | 'essay'
  let kbSearch = '';
  let kbHighlightId = null;
  let meetingMask = true;
  let polKeyBound = false;

  function highlightTombstones(text, tombstones) {
    const { escHtml } = window.Core;
    let html = escHtml(text);
    const words = (tombstones || []).map(t => t.word).filter(Boolean);
    const uniq = [...new Set(words)].sort((a, b) => b.length - a.length);
    uniq.forEach(w => {
      const re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
      html = html.replace(re, `<span class="tomb-hl" title="墓碑预警词：${escHtml(w)}">${escHtml(w)}</span>`);
    });
    return html;
  }

  function getFilteredQuestions() {
    const { state } = window.Core;
    return window.POLITICS_DATA.questions.filter(q => {
      if (filterCh !== 'all' && q.chapterId !== filterCh) return false;
      if (filterType !== 'all' && q.type !== filterType) return false;
      const done = state.politics.answers[q.id];
      if (filterStatus === 'todo' && done) return false;
      if (filterStatus === 'wrong' && !state.politics.wrongIds.includes(q.id)) return false;
      if (filterStatus === 'fav' && !state.politics.favIds.includes(q.id)) return false;
      return true;
    });
  }

  function renderPractice(root, opts = {}) {
    const { state, saveState, escHtml, bumpDaily } = window.Core;
    const pol = window.POLITICS_DATA;

    if (opts.qid) {
      filterCh = 'all'; filterType = 'all'; filterStatus = 'all';
      const listAll = getFilteredQuestions();
      const idx = listAll.findIndex(q => q.id === opts.qid);
      if (idx >= 0) activeQIdx = idx;
    }

    const list = getFilteredQuestions();
    if (activeQIdx >= list.length) activeQIdx = Math.max(0, list.length - 1);
    const q = list[activeQIdx];

    const chapters = [
      ['all', '全部(133)'], ['01', '01 立场'], ['02', '02 墓碑词'], ['03', '03 夸张'],
      ['04', '04 唯心'], ['05', '05 时态'], ['06', '06 不合题意'], ['07', '07 对冲'],
      ['08', '08 时政'], ['09', '09 其他']
    ];

    let draftAns = q ? (state.politics.answers[q.id] || '') : '';
    const submitted = !!(q && state.politics.answers[q.id]);
    let workingChoice = q ? (crossedMap[q.id]?.draft || draftAns) : '';

    const renderBody = () => {
      const currQ = list[activeQIdx];
      if (!currQ) {
        return `<div class="card"><p>当前筛选条件下暂无题目。</p></div>`;
      }
      const userAns = state.politics.answers[currQ.id] || '';
      const isSubmitted = !!userAns;
      const curSel = isSubmitted ? userAns : (crossedMap[currQ.id]?.draft || '');
      const crossed = crossedMap[currQ.id]?.crossed || {};
      const isFav = state.politics.favIds.includes(currQ.id);
      const isRight = isSubmitted && userAns === currQ.answer;

      // Linked method & KB cards (revealed only after submit to keep solving distraction-free)
      const linkedMethods = isSubmitted ? (currQ.methodLinks || []).map(id => pol.methodCards.find(m => m.id === id)).filter(Boolean) : [];
      const linkedKbs = isSubmitted ? (currQ.kbLinks || []).map(id => pol.kbCards.find(k => k.id === id)).filter(Boolean) : [];

      return `
        <div class="${isSubmitted ? 'split-desk' : ''}" style="${isSubmitted ? '' : 'max-width:780px;margin:0 auto'}">
          <!-- 做题区 -->
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;color:var(--muted)">
                <span class="pill pill-pol">习题 ${currQ.id} · ${escHtml(currQ.type)}</span>
                <span>${escHtml(currQ.chapterName)} › ${escHtml(currQ.subGroup)}</span>
                <span style="font-family:var(--font-mono)">[${escHtml(currQ.source)}]</span>
              </div>
              <div style="display:flex;gap:5px;align-items:center">
                <button class="btn btn-xs ${autoJumpSingle ? 'btn-pol' : ''}" id="pol-fast-btn" title="单选点击选项立即判分">${autoJumpSingle ? '✓ 单选点即判' : '单选点即判'}</button>
                <button class="btn btn-xs ${state.politics.radarOn ? 'btn-pol' : ''}" id="pol-radar-btn" title="高亮选项中的高风险墓碑词">${state.politics.radarOn ? '✓ 墓碑雷达' : '雷达关'}</button>
                <button class="btn btn-xs ${isFav ? 'btn-primary' : ''}" id="pol-fav-btn">${isFav ? '★ 已收藏' : '☆ 收藏'}</button>
              </div>
            </div>

            <div style="font-size:15.5px;line-height:1.8;font-weight:500;margin-bottom:14px">${escHtml(currQ.stem)}</div>

            <div class="opt-list">
              ${['A', 'B', 'C', 'D'].map(letter => {
                const text = currQ.options[letter];
                const isSel = curSel.includes(letter);
                const isAns = currQ.answer.includes(letter);
                const isCross = !!crossed[letter];
                let cls = 'opt-item';
                if (isSubmitted) {
                  if (isAns && isSel) cls += ' correct';
                  else if (isAns && !isSel) cls += ' missed';
                  else if (!isAns && isSel) cls += ' wrong';
                } else {
                  if (isSel) cls += ' selected';
                  if (isCross) cls += ' crossed';
                }
                const optHtml = (state.politics.radarOn || isSubmitted) ? highlightTombstones(text, currQ.tombstones) : escHtml(text);
                return `
                  <div class="${cls}" data-opt="${letter}">
                    <div style="display:flex;align-items:flex-start;gap:10px;flex:1">
                      <span class="opt-key">${letter}</span>
                      <span style="line-height:1.65">${optHtml}</span>
                    </div>
                    ${!isSubmitted ? `<button class="btn btn-xs btn-ghost" data-cross="${letter}" title="标记排除（疑罪从无）">${isCross ? '撤销排除' : '✗ 排除'}</button>` : ''}
                  </div>`;
              }).join('')}
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:14px;flex-wrap:wrap">
              <div style="display:flex;gap:8px">
                <button class="btn btn-sm" id="pol-prev" ${activeQIdx === 0 ? 'disabled' : ''}>← 上一题</button>
                <button class="btn btn-sm" id="pol-next" ${activeQIdx >= list.length - 1 ? 'disabled' : ''}>下一题 →</button>
                <span style="font-family:var(--font-mono);font-size:12px;color:var(--muted);align-self:center">${activeQIdx + 1} / ${list.length}</span>
              </div>
              <div style="display:flex;gap:8px">
                ${isSubmitted ? `<button class="btn btn-sm" id="pol-redo">重做本题</button>` : `<button class="btn btn-pol" id="pol-submit" ${!curSel ? 'disabled' : ''}>提交判分 (Enter)</button>`}
              </div>
            </div>

            ${isSubmitted ? `
              <div style="margin-top:16px;padding:14px;border-radius:8px;border:1px solid ${isRight ? 'var(--ok)' : 'var(--bad)'};background:${isRight ? 'var(--ok-soft)' : 'var(--bad-soft)'}">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                  <span style="font-weight:700;font-size:15px;color:${isRight ? 'var(--ok)' : 'var(--bad)'}">
                    ${isRight ? '✓ 回答正确！' : `✗ 回答有误（你的选择：${escHtml(userAns)}）`}
                  </span>
                  <span style="font-family:var(--font-mono);font-weight:700">标准答案：${currQ.answer}</span>
                </div>
                <div style="font-size:13.5px;line-height:1.75;color:var(--ink)">
                  <b>澄潇宇逐题解析：</b>${escHtml(currQ.explanation)}
                </div>
                ${currQ.tombstones.length ? `
                  <div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center">
                    <span style="font-size:12px;color:var(--muted)">本题预警墓碑词：</span>
                    ${currQ.tombstones.map(t => `<span class="pill pill-pol pill-link" data-jump-method="${t.methodId}">⚑ ${escHtml(t.word)} → 方法${t.methodId}</span>`).join('')}
                  </div>` : ''}
              </div>
            ` : ''}
          </div>

          ${isSubmitted ? `
            <!-- 右栏：交卷后展开解题方法与知识点手册串联 -->
            <div class="card split-sticky">
              <div class="card-title">
                <span>一页纸方法 & 知识点串联</span>
                <span style="font-size:11.5px;color:var(--muted)">点击卡片跳转手册</span>
              </div>

              <div style="font-size:12px;font-weight:700;color:var(--pol);margin:8px 0 6px">解题方法关联（${linkedMethods.length}）</div>
              ${linkedMethods.map(m => `
                <div style="padding:10px 12px;margin-bottom:8px;border-radius:8px;border:1px solid var(--line);background:var(--bg)">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px">
                    <span style="font-weight:700;font-size:13px">方法 ${m.id} · ${escHtml(m.title)}</span>
                    <button class="btn btn-xs" data-jump-method="${m.id}">↗ 跳至手册</button>
                  </div>
                  <div style="font-size:12.5px;line-height:1.65;color:var(--ink-2);white-space:pre-line">${escHtml(m.body)}</div>
                </div>
              `).join('')}

              <div style="font-size:12px;font-weight:700;color:var(--accent);margin:12px 0 6px">知识点手册关联（${linkedKbs.length}）</div>
              ${linkedKbs.length ? linkedKbs.map(k => `
                <div style="padding:10px 12px;margin-bottom:8px;border-radius:8px;border:1px solid var(--line);background:var(--bg)">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px">
                    <span style="font-weight:700;font-size:13px">知识点 ${k.id} · ${escHtml(k.title)}</span>
                    <button class="btn btn-xs" data-jump-kb="${k.id}">↗ 跳至手册</button>
                  </div>
                  <div style="font-size:12.5px;line-height:1.65;color:var(--ink-2);white-space:pre-line">${escHtml(k.body)}</div>
                </div>
              `).join('') : '<div style="font-size:12px;color:var(--muted)">本题侧重墓碑词语义与题干匹配判断，无须死记额外知识点。</div>'}
            </div>
          ` : ''}
        </div>
      `;
    };

    root.innerHTML = `
      <div class="container">
        <div class="filter-bar" style="max-width:${q && state.politics.answers[q.id] ? '1320px' : '780px'};margin:0 auto 14px">
          <select id="pol-fch" style="padding:4px 8px;border-radius:6px;border:1px solid var(--line);background:var(--bg)">
            ${chapters.map(([cid, cname]) => `<option value="${cid}" ${filterCh === cid ? 'selected' : ''}>专题：${cname}</option>`).join('')}
          </select>
          <select id="pol-ftype" style="padding:4px 8px;border-radius:6px;border:1px solid var(--line);background:var(--bg)">
            <option value="all" ${filterType === 'all' ? 'selected' : ''}>全部题型</option>
            <option value="单选" ${filterType === '单选' ? 'selected' : ''}>只看单选</option>
            <option value="多选" ${filterType === '多选' ? 'selected' : ''}>只看多选</option>
          </select>
          <select id="pol-fstat" style="padding:4px 8px;border-radius:6px;border:1px solid var(--line);background:var(--bg)">
            <option value="all" ${filterStatus === 'all' ? 'selected' : ''}>全部状态</option>
            <option value="todo" ${filterStatus === 'todo' ? 'selected' : ''}>未做</option>
            <option value="wrong" ${filterStatus === 'wrong' ? 'selected' : ''}>错题本(${state.politics.wrongIds.length})</option>
            <option value="fav" ${filterStatus === 'fav' ? 'selected' : ''}>收藏(${state.politics.favIds.length})</option>
          </select>
          <span style="margin-left:auto;font-size:11.5px;color:var(--muted)">键位：1-4 选 / Enter 判分·下一题</span>
        </div>
        ${renderBody()}
      </div>
    `;

    // Bind filter events
    root.querySelector('#pol-fch').onchange = (e) => { filterCh = e.target.value; activeQIdx = 0; renderPractice(root); };
    root.querySelector('#pol-ftype').onchange = (e) => { filterType = e.target.value; activeQIdx = 0; renderPractice(root); };
    root.querySelector('#pol-fstat').onchange = (e) => { filterStatus = e.target.value; activeQIdx = 0; renderPractice(root); };

    if (!q) return;

    root.querySelector('#pol-fast-btn').onclick = () => {
      autoJumpSingle = !autoJumpSingle;
      renderPractice(root);
    };
    root.querySelector('#pol-radar-btn').onclick = () => {
      state.politics.radarOn = !state.politics.radarOn;
      saveState();
      renderPractice(root);
    };
    root.querySelector('#pol-fav-btn').onclick = () => {
      const i = state.politics.favIds.indexOf(q.id);
      if (i >= 0) state.politics.favIds.splice(i, 1);
      else state.politics.favIds.push(q.id);
      saveState();
      renderPractice(root);
    };

    const submitCurQ = () => {
      const val = crossedMap[q.id]?.draft || '';
      if (!val) return;
      state.politics.answers[q.id] = val;
      if (val !== q.answer) {
        if (!state.politics.wrongIds.includes(q.id)) state.politics.wrongIds.push(q.id);
      } else {
        state.politics.wrongIds = state.politics.wrongIds.filter(x => x !== q.id);
      }
      bumpDaily('pol', 1);
      saveState();
      renderPractice(root);
    };

    if (!state.politics.answers[q.id]) {
      root.querySelectorAll('[data-opt]').forEach(el => {
        el.onclick = (e) => {
          if (e.target.closest('[data-cross]')) return;
          const letter = el.dataset.opt;
          if (!crossedMap[q.id]) crossedMap[q.id] = { draft: '', crossed: {} };
          if (q.type === '单选') {
            crossedMap[q.id].draft = letter;
            if (autoJumpSingle) { submitCurQ(); return; }
          } else {
            let arr = crossedMap[q.id].draft.split('').filter(Boolean);
            if (arr.includes(letter)) arr = arr.filter(x => x !== letter);
            else arr.push(letter);
            arr.sort();
            crossedMap[q.id].draft = arr.join('');
          }
          renderPractice(root);
        };
      });
      root.querySelectorAll('[data-cross]').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const letter = btn.dataset.cross;
          if (!crossedMap[q.id]) crossedMap[q.id] = { draft: '', crossed: {} };
          crossedMap[q.id].crossed[letter] = !crossedMap[q.id].crossed[letter];
          if (crossedMap[q.id].crossed[letter]) {
            crossedMap[q.id].draft = crossedMap[q.id].draft.replace(letter, '');
          }
          renderPractice(root);
        };
      });
      const subBtn = root.querySelector('#pol-submit');
      if (subBtn) subBtn.onclick = submitCurQ;
    } else {
      const redoBtn = root.querySelector('#pol-redo');
      if (redoBtn) {
        redoBtn.onclick = () => {
          delete state.politics.answers[q.id];
          delete crossedMap[q.id];
          saveState();
          renderPractice(root);
        };
      }
    }

    if (!polKeyBound) {
      polKeyBound = true;
      document.addEventListener('keydown', (e) => {
        if (window.Core.state.route !== 'pol-practice') return;
        const tag = (document.activeElement?.tagName || '').toUpperCase();
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || e.ctrlKey || e.metaKey || e.altKey) return;
        const vp = document.getElementById('viewport');
        const map = { '1': 'A', '2': 'B', '3': 'C', '4': 'D', 'a': 'A', 'b': 'B', 'c': 'C', 'd': 'D' };
        const letter = map[e.key.toLowerCase()];
        if (letter) {
          vp.querySelector(`[data-opt="${letter}"]`)?.click();
        } else if (e.key === 'Enter') {
          const sb = vp.querySelector('#pol-submit');
          if (sb && !sb.disabled) { e.preventDefault(); sb.click(); }
          else {
            const nb = vp.querySelector('#pol-next');
            if (nb && !nb.disabled) { e.preventDefault(); nb.click(); }
          }
        } else if (e.key === 'ArrowLeft') {
          vp.querySelector('#pol-prev')?.click();
        } else if (e.key === 'ArrowRight') {
          vp.querySelector('#pol-next')?.click();
        }
      });
    }

    root.querySelector('#pol-prev').onclick = () => { if (activeQIdx > 0) { activeQIdx--; renderPractice(root); } };
    root.querySelector('#pol-next').onclick = () => { if (activeQIdx < list.length - 1) { activeQIdx++; renderPractice(root); } };

    root.querySelectorAll('[data-jump-method]').forEach(el => {
      el.onclick = () => {
        const mid = el.dataset.jumpMethod;
        window.Core.setReturnPoint('pol-practice', `政治习题 ${q.id}`, () => { filterCh = 'all'; renderPractice(document.getElementById('viewport'), { qid: q.id }); });
        kbTab = 'method';
        kbHighlightId = 'method-' + mid;
        window.App.navigate('pol-kb');
      };
    });
    root.querySelectorAll('[data-jump-kb]').forEach(el => {
      el.onclick = () => {
        const kid = el.dataset.jumpKb;
        window.Core.setReturnPoint('pol-practice', `政治习题 ${q.id}`, () => { filterCh = 'all'; renderPractice(document.getElementById('viewport'), { qid: q.id }); });
        kbTab = 'kb';
        kbHighlightId = 'kb-' + kid;
        window.App.navigate('pol-kb');
      };
    });
  }

  function renderTF(root) {
    const { state, saveState, escHtml, bumpDaily } = window.Core;
    const pol = window.POLITICS_DATA;
    const items = pol.tfDrills.filter(it => {
      if (tfFilter === 'todo') return !state.politics.tfStats[it.id];
      if (tfFilter === 'wrong') return state.politics.tfStats[it.id]?.ok === false;
      return true;
    });
    if (activeTfIdx >= items.length) activeTfIdx = Math.max(0, items.length - 1);
    const cur = items[activeTfIdx];
    const doneCnt = Object.keys(state.politics.tfStats).length;
    const okCnt = Object.values(state.politics.tfStats).filter(x => x.ok).length;

    root.innerHTML = `
      <div class="container">
        <div class="filter-bar">
          <div style="display:flex;gap:6px;flex:1;align-items:center;flex-wrap:wrap">
            <span class="pill pill-pol">墓碑词 · 真题原句正误快刷</span>
            <button class="tab-chip ${tfFilter === 'all' ? 'active' : ''}" data-tff="all">全部 (${pol.tfDrills.length})</button>
            <button class="tab-chip ${tfFilter === 'todo' ? 'active' : ''}" data-tff="todo">未做</button>
            <button class="tab-chip ${tfFilter === 'wrong' ? 'active' : ''}" data-tff="wrong">易错句</button>
          </div>
          <span style="font-family:var(--font-mono);font-size:12px;color:var(--muted)">已刷 ${doneCnt}/${pol.tfDrills.length} · 正确 ${okCnt}</span>
        </div>

        ${cur ? (() => {
          const stat = state.politics.tfStats[cur.id];
          const mCard = pol.methodCards.find(m => m.id === cur.methodId);
          return `
            <div class="split-desk">
              <div class="card">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
                  <span class="pill">第 ${activeTfIdx + 1} / ${items.length} 句</span>
                  <span class="pill" style="font-family:var(--font-mono)">真题来源：${escHtml(cur.source)}</span>
                </div>
                <div style="font-size:18px;font-weight:600;line-height:1.7;padding:18px;background:var(--bg);border-radius:8px;border:1px solid var(--line);margin-bottom:16px">
                  ${highlightTombstones(cur.statement, [{ word: cur.trigger.split('/')[0] }])}
                </div>
                <div style="display:flex;gap:12px;margin-bottom:14px">
                  <button class="btn ${stat?.choice === true ? 'btn-en' : ''}" id="tf-true" style="flex:1;padding:12px;font-size:15px">✓ 说法正确 (1)</button>
                  <button class="btn ${stat?.choice === false ? 'btn-pol' : ''}" id="tf-false" style="flex:1;padding:12px;font-size:15px">✗ 错误挖坑 (2)</button>
                </div>
                ${stat ? `
                  <div style="padding:12px 14px;border-radius:8px;border:1px solid ${stat.ok ? 'var(--ok)' : 'var(--bad)'};background:${stat.ok ? 'var(--ok-soft)' : 'var(--bad-soft)'}">
                    <div style="font-weight:700;margin-bottom:4px;color:${stat.ok ? 'var(--ok)' : 'var(--bad)'}">
                      ${stat.ok ? '✓ 判断准确！' : '✗ 中了命题老头的圈套！'}（该句实际为：${cur.isTrue ? '✅ 正确表述' : '❌ 错误干扰项'}）
                    </div>
                    <div style="font-size:13.5px;line-height:1.65"><b>预警触发词：</b>${escHtml(cur.trigger)}<br><b>解析与改正：</b>${escHtml(cur.reason)}</div>
                  </div>
                ` : ''}
                <div style="display:flex;justify-content:space-between;margin-top:14px">
                  <button class="btn btn-sm" id="tf-prev" ${activeTfIdx === 0 ? 'disabled' : ''}>← 上一句</button>
                  <button class="btn btn-sm btn-primary" id="tf-next" ${activeTfIdx >= items.length - 1 ? 'disabled' : ''}>下一句 →</button>
                </div>
              </div>

              <div class="card split-sticky">
                <div class="card-title">
                  <span>对应解题方法卡片</span>
                  <button class="btn btn-xs" id="tf-jump-method">↗ 跳至方法手册</button>
                </div>
                ${mCard ? `
                  <div style="font-weight:700;margin-bottom:6px">方法 ${mCard.id} · ${escHtml(mCard.title)}</div>
                  <div style="font-size:13px;line-height:1.7;white-space:pre-line;color:var(--ink-2)">${escHtml(mCard.body)}</div>
                ` : ''}
              </div>
            </div>`;
        })() : '<div class="card">当前筛选下已全部完成！</div>'}
      </div>
    `;

    root.querySelectorAll('[data-tff]').forEach(b => {
      b.onclick = () => { tfFilter = b.dataset.tff; activeTfIdx = 0; renderTF(root); };
    });
    if (!cur) return;

    const judge = (choice) => {
      state.politics.tfStats[cur.id] = { choice, ok: choice === cur.isTrue };
      bumpDaily('pol', 1);
      saveState();
      renderTF(root);
    };
    root.querySelector('#tf-true').onclick = () => judge(true);
    root.querySelector('#tf-false').onclick = () => judge(false);
    root.querySelector('#tf-prev').onclick = () => { if (activeTfIdx > 0) { activeTfIdx--; renderTF(root); } };
    root.querySelector('#tf-next').onclick = () => { if (activeTfIdx < items.length - 1) { activeTfIdx++; renderTF(root); } };
    root.querySelector('#tf-jump-method').onclick = () => {
      window.Core.setReturnPoint('pol-tf', '墓碑词判断快刷', () => renderTF(document.getElementById('viewport')));
      kbTab = 'method';
      kbHighlightId = 'method-' + cur.methodId;
      window.App.navigate('pol-kb');
    };
  }

  function renderMeetings(root) {
    const { state, saveState, escHtml, evaluateKeywords } = window.Core;
    const pol = window.POLITICS_DATA;
    const c091 = pol.kbCards.find(c => c.id === '091');

    root.innerHTML = `
      <div class="container">
        <div class="card" style="margin-bottom:14px;border-left:4px solid var(--pol)">
          <div class="card-title">
            <span>史纲会议大观 · 必背核心专题 (091–094)</span>
            <div style="display:flex;gap:8px">
              <button class="btn btn-sm ${meetingMask ? 'btn-pol' : ''}" id="mt-mask-btn">${meetingMask ? '✓ 遮罩记忆模式开' : '显示全部要点'}</button>
            </div>
          </div>
          <div style="font-size:12.5px;color:var(--ink-2);line-height:1.7;background:var(--surface-2);padding:8px 12px;border-radius:6px">
            <b>总口诀（091）：</b>${escHtml(c091.body)}
          </div>
        </div>

        <div class="grid-2">
          ${pol.meetings.map((m, idx) => {
            const mastery = state.politics.meetingMastery[idx] || '';
            return `
              <div class="card">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
                  <div>
                    <span class="pill pill-pol" style="font-family:var(--font-mono)">${escHtml(m.year)}</span>
                    <b style="font-size:15px;margin-left:6px">${escHtml(m.name)}</b>
                    <span style="font-size:11.5px;color:var(--muted);margin-left:6px">(${escHtml(m.tag)})</span>
                  </div>
                  <button class="btn btn-xs ${mastery === 'ok' ? 'btn-en' : ''}" data-mt-ok="${idx}">${mastery === 'ok' ? '✓ 已稳' : '标为已稳'}</button>
                </div>
                <ul class="${meetingMask ? 'md-mask' : ''}" style="margin:0 0 10px;padding-left:18px;font-size:13px;line-height:1.7">
                  ${m.points.map(pt => `<li>${meetingMask ? `<strong>${escHtml(pt)}</strong>` : escHtml(pt)}</li>`).join('')}
                </ul>
                <div style="display:flex;gap:6px">
                  <input type="text" class="search-input" style="padding-left:10px" placeholder="写下该会议的核心意义/口诀关键词..." data-mt-inp="${idx}">
                  <button class="btn btn-xs" data-mt-chk="${idx}">核验</button>
                </div>
                <div id="mt-res-${idx}" style="font-size:12px;margin-top:6px"></div>
              </div>`;
          }).join('')}
        </div>
      </div>
    `;

    root.querySelector('#mt-mask-btn').onclick = () => { meetingMask = !meetingMask; renderMeetings(root); };
    root.querySelectorAll('.md-mask strong').forEach(el => {
      el.onclick = () => el.classList.toggle('revealed');
    });
    root.querySelectorAll('[data-mt-ok]').forEach(btn => {
      btn.onclick = () => {
        const i = btn.dataset.mtOk;
        state.politics.meetingMastery[i] = state.politics.meetingMastery[i] === 'ok' ? '' : 'ok';
        saveState();
        renderMeetings(root);
      };
    });
    root.querySelectorAll('[data-mt-chk]').forEach(btn => {
      btn.onclick = () => {
        const i = Number(btn.dataset.mtChk);
        const inp = root.querySelector(`[data-mt-inp="${i}"]`).value;
        const ref = pol.meetings[i].points.join(' ');
        const res = evaluateKeywords(inp, ref);
        const box = root.querySelector(`#mt-res-${i}`);
        box.innerHTML = `关键词命中率 <b>${res.ratio}%</b> · ` +
          res.hits.map(h => `<span class="kw-hit">${escHtml(h)}</span>`).join(' ') + ' ' +
          res.misses.map(ms => `<span class="kw-miss">漏:${escHtml(ms)}</span>`).join(' ');
      };
    });
  }

  function renderKB(root) {
    const { escHtml } = window.Core;
    const pol = window.POLITICS_DATA;
    const qLower = kbSearch.trim().toLowerCase();

    let contentHtml = '';
    if (kbTab === 'kb') {
      const cards = pol.kbCards.filter(c => !qLower || (c.id + c.part + c.group + c.title + c.body).toLowerCase().includes(qLower));
      contentHtml = `<div class="grid-2">${cards.map(c => `
        <div class="card" id="kb-${c.id}" style="${kbHighlightId === 'kb-' + c.id ? 'border:2px solid var(--pol);background:var(--pol-soft)' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <span><span class="pill pill-pol">知识点 ${c.id}</span> <b style="margin-left:4px">${escHtml(c.title)}</b></span>
            <span style="font-size:11.5px;color:var(--muted)">${escHtml(c.part)} › ${escHtml(c.group)}</span>
          </div>
          <div style="font-size:13px;line-height:1.7;white-space:pre-line;color:var(--ink-2)">${escHtml(c.body)}</div>
        </div>
      `).join('')}</div>`;
    } else if (kbTab === 'method') {
      const cards = pol.methodCards.filter(m => !qLower || (m.id + m.group + m.title + m.body).toLowerCase().includes(qLower));
      contentHtml = `<div class="grid-2">${cards.map(m => `
        <div class="card" id="method-${m.id}" style="${kbHighlightId === 'method-' + m.id ? 'border:2px solid var(--pol);background:var(--pol-soft)' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <span><span class="pill pill-pol">方法 ${m.id}</span> <b style="margin-left:4px">${escHtml(m.title)}</b></span>
            <span style="font-size:11.5px;color:var(--muted)">${escHtml(m.group)}</span>
          </div>
          <div style="font-size:13px;line-height:1.7;white-space:pre-line;color:var(--ink-2)">${escHtml(m.body)}</div>
        </div>
      `).join('')}</div>`;
    } else if (kbTab === 'tomb') {
      const words = pol.tombstoneIndex.filter(t => !qLower || t.word.includes(qLower) || t.methodId.includes(qLower));
      contentHtml = `
        <div class="card">
          <div class="card-title"><span>墓碑词速查索引表（点击直达对应方法卡片 & 关联题目）</span><span class="pill">${words.length} 词</span></div>
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            ${words.map(t => `<button class="btn btn-sm" data-tomb-go="${t.methodId}">${escHtml(t.word)} <span style="font-family:var(--font-mono);color:var(--pol)">${t.methodId}</span></button>`).join('')}
          </div>
        </div>`;
    } else {
      contentHtml = `
        <div class="card" style="border-left:4px solid var(--pol)">
          <div class="card-title">${escHtml(pol.essayGuide.title)}</div>
          <ul>${pol.essayGuide.principles.map(p => `<li style="margin-bottom:8px;line-height:1.75">${escHtml(p)}</li>`).join('')}</ul>
        </div>`;
    }

    root.innerHTML = `
      <div class="container">
        <div class="filter-bar">
          <button class="tab-chip ${kbTab === 'kb' ? 'active' : ''}" data-ktab="kb">知识点手册 (100)</button>
          <button class="tab-chip ${kbTab === 'method' ? 'active' : ''}" data-ktab="method">解题方法手册 (73)</button>
          <button class="tab-chip ${kbTab === 'tomb' ? 'active' : ''}" data-ktab="tomb">墓碑词速查索引 (${pol.tombstoneIndex.length})</button>
          <button class="tab-chip ${kbTab === 'essay' ? 'active' : ''}" data-ktab="essay">大题「抄+水+框」策略</button>
          <input type="text" id="pol-kb-search" class="search-input" style="width:220px;margin-left:auto;padding-left:10px" placeholder="检索知识点 / 墓碑词..." value="${escHtml(kbSearch)}">
        </div>
        ${contentHtml}
      </div>
    `;

    root.querySelectorAll('[data-ktab]').forEach(b => {
      b.onclick = () => { kbTab = b.dataset.ktab; kbHighlightId = null; renderKB(root); };
    });
    const sInp = root.querySelector('#pol-kb-search');
    sInp.oninput = (e) => { kbSearch = e.target.value; renderKB(root); };
    root.querySelectorAll('[data-tomb-go]').forEach(b => {
      b.onclick = () => {
        kbTab = 'method';
        kbHighlightId = 'method-' + b.dataset.tombGo;
        renderKB(root);
      };
    });

    if (kbHighlightId) {
      setTimeout(() => {
        const target = document.getElementById(kbHighlightId);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 40);
    }
  }

  window.ModPolitics = {
    renderPractice, renderTF, renderMeetings, renderKB,
    jumpToKB(id, isMethod) {
      kbTab = isMethod ? 'method' : 'kb';
      kbHighlightId = (isMethod ? 'method-' : 'kb-') + id;
      window.App.navigate('pol-kb');
    }
  };
})();
