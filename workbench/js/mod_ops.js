/* 研墨 · 专业课 802 操作与古汉专项练习引擎（繁简转换 / 文选字词常识 / 文言语法句式 / 六书造字 + 句法 / IPA / 义素 / 翻译 / 句读） */
(function () {
  const QUIZ_MODS = ['trad', 'words', 'grammar', 'liushu'];
  let activeMod = 'trad';
  let qIdxMap = {
    trad: 0, words: 0, grammar: 0, liushu: 0,
    syntax: 0, ipa: 0, sememe: 0, translate: 0, punct: 0
  };
  let quizFilter = {
    tier: 'all',      // 'all' | 'nnu' | 'wangli' | 'ext'
    subTopic: 'all',  // 'all' | ...
    status: 'all'     // 'all' | 'todo' | 'wrong'
  };

  // Ephemeral working drafts for interactive 5 modules
  let synState = {};
  let ipaDraft = {};
  let semDraft = {};
  let trDraft = {};
  let puDraft = {};

  const IPA_GROUPS = [
    { label: '声母/辅音', keys: ['p', 'pʰ', 't', 'tʰ', 'k', 'kʰ', 'm', 'n', 'ŋ', 'f', 's', 'x', 'tɕ', 'tɕʰ', 'ɕ', 'ts', 'tsʰ', 'ʈʂ', 'ʈʂʰ', 'ʂ', 'ʐ', 'l'] },
    { label: '元音/特殊', keys: ['a', 'ɑ', 'A', 'ɛ', 'e', 'ɤ', 'o', 'ɔ', 'i', 'u', 'y', 'ɿ', 'ʅ', 'ɚ', 'ən', 'ŋ'] },
    { label: '调值与框', keys: ['⁵⁵', '³⁵', '²¹⁴', '⁵¹', '[', ']', ' '] }
  ];

  const PUNCT_MARKS = ['，', '。', '、', '：', '；', '？', '！', '“', '”', '：“', '。”', '？’'];

  function renderQuizView(root, rawList, opts = {}) {
    const { state, saveState, escHtml, bumpDaily } = window.Core;
    state.pro.opsProgress ||= {};
    const prog = state.pro.opsProgress;

    const allInMod = rawList || [];
    if (opts.qid) {
      quizFilter.tier = 'all';
      quizFilter.subTopic = 'all';
      quizFilter.status = 'all';
    }

    const subTopics = ['all', ...new Set(allInMod.map(q => q.subTopic).filter(Boolean))];
    if (!subTopics.includes(quizFilter.subTopic)) quizFilter.subTopic = 'all';

    // Stats across entire module
    let modDone = 0, modCorrect = 0, modWrong = 0, modTodo = 0;
    allInMod.forEach(item => {
      const rec = prog[item.id];
      if (!rec) { modTodo++; return; }
      modDone++;
      if (rec.correct) modCorrect++;
      else modWrong++;
    });

    const filtered = allInMod.filter(q => {
      if (quizFilter.tier !== 'all' && q.tier !== quizFilter.tier) return false;
      if (quizFilter.subTopic !== 'all' && q.subTopic !== quizFilter.subTopic) return false;
      const rec = prog[q.id];
      if (quizFilter.status === 'todo' && rec) return false;
      if (quizFilter.status === 'wrong' && (!rec || rec.correct)) return false;
      return true;
    });

    if (opts.qid) {
      const hitIdx = filtered.findIndex(q => q.id === opts.qid);
      if (hitIdx >= 0) qIdxMap[activeMod] = hitIdx;
    }

    if (qIdxMap[activeMod] >= filtered.length) qIdxMap[activeMod] = Math.max(0, filtered.length - 1);
    const curIdx = qIdxMap[activeMod];
    const q = filtered[curIdx] || null;
    const rec = q ? prog[q.id] : null;

    const tierCounts = {
      nnu: allInMod.filter(x => x.tier === 'nnu').length,
      wangli: allInMod.filter(x => x.tier === 'wangli').length,
      ext: allInMod.filter(x => x.tier === 'ext').length
    };
    const acc = modDone ? Math.round((modCorrect / modDone) * 100) : 0;

    const tierBadgeCls = q?.tier === 'nnu' ? 'pill-pro' : (q?.tier === 'wangli' ? 'pill-en' : '');
    const kindLabel = q?.kind === 'tf' ? '判断题' : (q?.kind === 'liushu-pick' ? '六书定型判断' : '单选题');
    const targetIsGlyph = q?.target && [...q.target].length <= 4 && q.kind === 'liushu-pick';

    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const wrapCls = q?.kind === 'liushu-pick'
      ? 'ops-opt-grid'
      : (q?.kind === 'tf' ? 'ops-opt-tf' : 'ops-opt-list');

    return `
      <div class="card" style="max-width:920px;margin:0 auto">
        <div class="filter-bar" style="padding:8px 10px;margin-bottom:12px;background:var(--bg)">
          <select id="ops-tier-sel" class="clean-select" aria-label="来源筛选">
            <option value="all" ${quizFilter.tier === 'all' ? 'selected' : ''}>全部来源 (${allInMod.length})</option>
            <option value="nnu" ${quizFilter.tier === 'nnu' ? 'selected' : ''}>① 南师真题优先 (${tierCounts.nnu})</option>
            <option value="wangli" ${quizFilter.tier === 'wangli' ? 'selected' : ''}>② 王力一二册同单元 (${tierCounts.wangli})</option>
            <option value="ext" ${quizFilter.tier === 'ext' ? 'selected' : ''}>③ 外校高频真题 (${tierCounts.ext})</option>
          </select>

          ${subTopics.length > 2 ? `
            <select id="ops-sub-sel" class="clean-select" aria-label="专题筛选">
              ${subTopics.map(st => `<option value="${escHtml(st)}" ${quizFilter.subTopic === st ? 'selected' : ''}>${st === 'all' ? '全部专题' : escHtml(st)}</option>`).join('')}
            </select>
          ` : ''}

          <select id="ops-stat-sel" class="clean-select" aria-label="做题状态">
            <option value="all" ${quizFilter.status === 'all' ? 'selected' : ''}>全部状态 (${allInMod.length})</option>
            <option value="todo" ${quizFilter.status === 'todo' ? 'selected' : ''}>只看未刷 (${modTodo})</option>
            <option value="wrong" ${quizFilter.status === 'wrong' ? 'selected' : ''}>错题本 (${modWrong})</option>
          </select>

          <div style="margin-left:auto;display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span class="pill ${acc >= 80 && modDone ? 'pill-ok' : ''}">已刷 ${modDone}/${allInMod.length} · 正确率 ${acc}%</span>
            ${modDone > 0 ? `<button class="btn btn-xs btn-ghost" id="ops-reset-mod" title="清空当前专项的作答记录">重刷本块</button>` : ''}
          </div>
        </div>

        ${!q ? `
          <div style="padding:36px 16px;text-align:center;color:var(--muted)">
            当前筛选条件下暂无题目（${quizFilter.status === 'wrong' ? '暂无错题，保持得不错！' : '可切回“全部状态”'}）。
            <div style="margin-top:10px">
              <button class="btn btn-sm" id="ops-clear-filters">查看本块全部题目</button>
            </div>
          </div>
        ` : `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="pill ${tierBadgeCls}">${escHtml(q.tierLabel || '精选')}</span>
              <span class="pill">${escHtml(kindLabel)}</span>
              ${q.subTopic ? `<span class="pill">${escHtml(q.subTopic)}</span>` : ''}
              <span style="font-size:12px;color:var(--muted)">${escHtml(q.source)}</span>
            </div>
            <div style="display:flex;align-items:center;gap:6px">
              ${q.secId ? `<button class="btn btn-xs" id="ops-jump-sec" data-sec="${escHtml(q.secId)}">↗ 看《笃学》讲义</button>` : ''}
              <span style="font-family:var(--font-mono);font-size:12px;color:var(--muted)">${curIdx + 1} / ${filtered.length}</span>
            </div>
          </div>

          ${q.passage ? `<div class="ops-passage-box">${escHtml(q.passage)}</div>` : ''}

          ${q.target ? `
            <div style="text-align:${targetIsGlyph ? 'center' : 'left'}">
              <div class="ops-target-hero ${targetIsGlyph ? 'is-glyph' : 'is-phrase'}">${escHtml(q.target)}</div>
            </div>
          ` : ''}

          <div style="font-size:15px;font-weight:600;line-height:1.7;margin-bottom:6px">${escHtml(q.prompt)}</div>

          <div class="${wrapCls}">
            ${q.options.map((opt, idx) => {
              let stateCls = '';
              if (rec) {
                if (idx === q.answer) stateCls = 'is-correct';
                else if (idx === rec.choice && !rec.correct) stateCls = 'is-wrong';
              }
              const isCentered = q.kind === 'tf' || q.kind === 'liushu-pick';
              const keyLabel = q.kind === 'choice' ? letters[idx] : String(idx + 1);
              return `
                <button class="ops-opt-btn ${isCentered ? 'is-center' : ''} ${stateCls}" data-quizopt="${idx}">
                  <span class="ops-opt-key">${escHtml(keyLabel)}</span>
                  <span>${escHtml(opt)}</span>
                </button>`;
            }).join('')}
          </div>

          ${rec ? `
            <div style="margin-top:14px;padding:13px 15px;border-radius:8px;border:1px solid ${rec.correct ? 'var(--ok)' : 'var(--bad)'};background:${rec.correct ? 'var(--ok-soft)' : 'var(--bad-soft)'}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap">
                <b style="color:${rec.correct ? 'var(--ok)' : 'var(--bad)'};font-size:13.5px">
                  ${rec.correct ? '✓ 回答正确' : `✕ 回答有误（你的选择：${q.kind === 'choice' ? letters[rec.choice] : q.options[rec.choice]} · 正确答案：${q.kind === 'choice' ? letters[q.answer] : q.options[q.answer]}）`}
                </b>
                <button class="btn btn-xs" id="ops-redo-one">↺ 重练此题</button>
              </div>
              <div style="font-size:13px;line-height:1.78;color:var(--ink);white-space:pre-line">${escHtml(q.explain)}</div>
            </div>
          ` : `
            <div style="margin-top:8px;font-size:12px;color:var(--muted)">点击选项直接判分并显示解析（快捷键：${q.kind === 'choice' ? 'A–D 或 1–4' : (q.kind === 'liushu-pick' ? '1–6' : '1=正确 / 2=错误')} · ←/→ 切题）</div>
          `}

          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:14px;flex-wrap:wrap">
            <div style="display:flex;gap:8px">
              <button class="btn btn-sm" id="ops-prev" ${curIdx === 0 ? 'disabled' : ''}>← 上一题</button>
              <button class="btn btn-sm btn-primary" id="ops-next" ${curIdx >= filtered.length - 1 ? 'disabled' : ''}>下一题 →</button>
            </div>
            ${curIdx < filtered.length - 1 ? `<button class="btn btn-xs" id="ops-next-todo">跳下一未刷 →</button>` : ''}
          </div>

          <div class="ops-qnav" aria-label="题号速览">
            ${filtered.map((item, idx) => {
              const r = prog[item.id];
              const cls = idx === curIdx
                ? 'is-cur'
                : (r ? (r.correct ? 'is-ok' : 'is-bad') : '');
              return `<button class="ops-qnav-chip ${cls}" data-qnav="${idx}" title="${escHtml(item.tierLabel || '')} · ${escHtml(item.subTopic || '')}">${idx + 1}</button>`;
            }).join('')}
          </div>
        `}
      </div>
    `;
  }

  function renderSyntaxView(root, list) {
    const { escHtml } = window.Core;
    const q = list[qIdxMap.syntax] || list[0];
    if (!synState[q.id]) synState[q.id] = { cuts: [], showAns: false };
    const st = synState[q.id];

    const buildTreeHtml = () => {
      if (!st.cuts.length) {
        return `<div style="font-size:12.5px;color:var(--muted);padding:10px;background:var(--bg);border-radius:6px">尚未切分。点击下方词语之间的「刀口」决定第 1 刀切在哪里，再选定结构关系。</div>`;
      }
      return st.cuts.map((c, idx) => {
        const leftStr = q.tokens.slice(c.s, c.cut + 1).join('');
        const rightStr = q.tokens.slice(c.cut + 1, c.e + 1).join('');
        return `
          <div style="display:flex;align-items:center;gap:8px;padding:6px 10px;border:1px solid var(--line);border-radius:6px;background:var(--bg);font-size:13px;margin-bottom:5px;flex-wrap:wrap">
            <span class="pill pill-pro" style="font-family:var(--font-mono)">第 ${idx + 1} 刀</span>
            <span style="padding:2px 8px;background:var(--surface);border:1px solid var(--line);border-radius:4px">${escHtml(leftStr)}</span>
            <b style="color:var(--pro)">｜ ${escHtml(c.rel || '待定关系')} ｜</b>
            <span style="padding:2px 8px;background:var(--surface);border:1px solid var(--line);border-radius:4px">${escHtml(rightStr)}</span>
          </div>`;
      }).join('');
    };

    const findActiveRanges = () => {
      const splitSet = new Set(st.cuts.map(c => c.cut));
      const ranges = [];
      let start = 0;
      for (let i = 0; i < q.tokens.length; i++) {
        if (splitSet.has(i) || i === q.tokens.length - 1) {
          if (i > start) ranges.push({ s: start, e: i });
          start = i + 1;
        }
      }
      return ranges;
    };
    const ranges = findActiveRanges();
    const curRange = ranges[0] || null;
    if (st.pendingCut === undefined) st.pendingCut = null;

    return `
      <div class="card" style="max-width:920px;margin:0 auto">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="pill pill-pro">${escHtml(q.source)}</span>
            ${q.ambiguous ? '<span class="pill pill-warn">歧义双解题</span>' : ''}
            <span style="font-size:12px;color:var(--muted)">第 ${qIdxMap.syntax + 1} / ${list.length} 题</span>
          </div>
          <div style="display:flex;gap:6px">
            ${q.secId ? `<button class="btn btn-xs" id="ops-jump-sec" data-sec="${q.secId}">↗ 看《笃学》语法讲义</button>` : ''}
            <button class="btn btn-xs" id="syn-undo" ${!st.cuts.length && st.pendingCut === null ? 'disabled' : ''}>↶ 撤回一刀</button>
            <button class="btn btn-xs" id="syn-reset">清空重切</button>
          </div>
        </div>

        <div style="padding:16px;background:var(--bg);border:1px solid var(--line);border-radius:10px;margin-bottom:14px">
          <div style="font-size:12px;color:var(--muted);margin-bottom:10px">
            ${curRange
              ? `当前切分范围：<b>「${escHtml(q.tokens.slice(curRange.s, curRange.e + 1).join(' '))}」</b>（点击词间 <b>｜</b> 落刀，再按 1–9 选定关系）`
              : '<span style="color:var(--ok);font-weight:600">✓ 已切分至词语级！可点击下方「对照标准层次」核对。</span>'}
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px;font-family:var(--font-serif);font-size:21px;line-height:1.8">
            ${q.tokens.map((tok, i) => {
              const isCut = st.cuts.some(c => c.cut === i);
              const inRange = curRange && i >= curRange.s && i < curRange.e;
              const isPend = st.pendingCut === i;
              let gapHtml = '';
              if (i < q.tokens.length - 1) {
                if (isCut) {
                  const cutObj = st.cuts.find(c => c.cut === i);
                  gapHtml = `<span class="pill pill-ok" style="font-size:11px;margin:0 4px" title="第${st.cuts.indexOf(cutObj)+1}刀">${escHtml(cutObj.rel)}</span>`;
                } else if (inRange) {
                  gapHtml = `<button class="btn btn-xs ${isPend ? 'btn-pro' : ''}" data-syncut="${i}" style="margin:0 2px;font-family:var(--font-mono);height:26px" title="点击在此切分">${isPend ? '▼ 选关系' : '｜'}</button>`;
                } else {
                  gapHtml = `<span style="width:8px;display:inline-block"></span>`;
                }
              }
              return `<span style="padding:2px 8px;border-radius:6px;background:${inRange || (curRange && i === curRange.e) ? 'var(--surface)' : 'transparent'};border:1px solid ${inRange || (curRange && i === curRange.e) ? 'var(--line)' : 'transparent'}">${escHtml(tok)}</span>${gapHtml}`;
            }).join('')}
          </div>

          ${st.pendingCut !== null ? `
            <div style="margin-top:14px;padding:10px 12px;background:var(--surface);border:1px solid var(--pro);border-radius:8px">
              <div style="font-size:12px;font-weight:700;color:var(--pro);margin-bottom:8px">请为这刀选定直接成分关系（或直接按数字键 1–9）：</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px">
                ${window.PRO_OPS_DATA.relations.map(r => `<button class="btn btn-sm" data-synrel="${escHtml(r.name)}"><span style="font-family:var(--font-mono);color:var(--muted)">${r.key}</span> ${escHtml(r.name)}</button>`).join('')}
              </div>
            </div>
          ` : ''}
        </div>

        <div style="margin-bottom:14px">${buildTreeHtml()}</div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div style="display:flex;gap:8px">
            <button class="btn btn-sm" id="ops-prev" ${qIdxMap.syntax === 0 ? 'disabled' : ''}>← 上一题</button>
            <button class="btn btn-sm" id="ops-next" ${qIdxMap.syntax >= list.length - 1 ? 'disabled' : ''}>下一题 →</button>
          </div>
          <button class="btn btn-pro" id="syn-toggle-ans">${st.showAns ? '收起参考答案' : '对照标准层次 (Enter)'}</button>
        </div>

        ${st.showAns ? `
          <div style="margin-top:14px;padding:14px;background:var(--pro-soft);border:1px solid var(--pro);border-radius:8px">
            <div style="font-weight:700;color:var(--pro);margin-bottom:6px">参考层次图与关系</div>
            <div style="font-family:var(--font-mono);font-size:13.5px;white-space:pre-line;line-height:1.7;margin-bottom:6px">${escHtml(q.answerText)}</div>
            <div style="font-size:12.5px;color:var(--ink-2)">${escHtml(q.note)}</div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderIpaView(root, list) {
    const { escHtml } = window.Core;
    const q = list[qIdxMap.ipa] || list[0];
    if (!ipaDraft[q.id]) ipaDraft[q.id] = { ipa: '', initial: '', medial: '', nucleus: '', coda: '', sihuTone: '', showAns: false };
    const st = ipaDraft[q.id];
    const norm = (s) => String(s || '').replace(/[\[\]\s]/g, '').toLowerCase();
    const isExactMatch = st.showAns && (q.accept || []).some(a => norm(a) === norm(st.ipa));

    return `
      <div class="card" style="max-width:920px;margin:0 auto">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="pill pill-pro">${escHtml(q.source)}</span>
            <span style="font-size:12px;color:var(--muted)">第 ${qIdxMap.ipa + 1} / ${list.length} 题</span>
          </div>
          ${q.secId ? `<button class="btn btn-xs" id="ops-jump-sec" data-sec="${q.secId}">↗ 看《笃学》音标章节</button>` : ''}
        </div>

        <div style="padding:14px 16px;background:var(--bg);border:1px solid var(--line);border-radius:10px;margin-bottom:14px">
          <div style="font-size:12.5px;color:var(--muted);margin-bottom:6px">${escHtml(q.prompt)}</div>
          <div style="font-family:var(--font-serif);font-size:26px;font-weight:700">${escHtml(q.targetWord)}</div>
        </div>

        <div style="margin-bottom:10px">
          <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px">国际音标（可用下方固定按钮免切换键盘直点插入）：</label>
          <div style="display:flex;gap:8px">
            <input type="text" id="ipa-input" class="search-input" style="font-family:var(--font-mono);font-size:16px;padding-left:12px" placeholder="如：[yn³⁵]（或点击下方符号）" value="${escHtml(st.ipa)}">
            <button class="btn btn-sm" id="ipa-clr">清空</button>
          </div>
        </div>

        <div style="padding:10px 12px;background:var(--surface-2);border:1px solid var(--line);border-radius:8px;margin-bottom:14px">
          ${IPA_GROUPS.map(g => `
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-bottom:5px">
              <span style="font-size:11px;color:var(--muted);width:60px;flex-shrink:0">${g.label}</span>
              ${g.keys.map(k => `<button class="btn btn-xs" data-ipachar="${escHtml(k)}" style="font-family:var(--font-mono);font-size:13px;min-width:28px">${k === ' ' ? '空格' : escHtml(k)}</button>`).join('')}
            </div>
          `).join('')}
        </div>

        <details style="margin-bottom:14px;border:1px solid var(--line);border-radius:8px;padding:8px 12px;background:var(--bg)" open>
          <summary style="cursor:pointer;font-size:12.5px;font-weight:600">音节结构五栏速填（声母 / 韵头 / 韵腹 / 韵尾 / 四呼调值）</summary>
          <div class="ops-syl-grid">
            ${[['initial', '声母'], ['medial', '韵头'], ['nucleus', '韵腹'], ['coda', '韵尾'], ['sihuTone', '四呼与调值']].map(([k, lbl]) => `
              <div>
                <div style="font-size:11px;color:var(--muted);margin-bottom:3px">${lbl}</div>
                <input type="text" class="search-input" style="padding-left:8px;font-size:12.5px" data-syl="${k}" value="${escHtml(st[k] || '')}" placeholder="填写...">
              </div>
            `).join('')}
          </div>
        </details>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div style="display:flex;gap:8px">
            <button class="btn btn-sm" id="ops-prev" ${qIdxMap.ipa === 0 ? 'disabled' : ''}>← 上一题</button>
            <button class="btn btn-sm" id="ops-next" ${qIdxMap.ipa >= list.length - 1 ? 'disabled' : ''}>下一题 →</button>
          </div>
          <button class="btn btn-pro" id="ipa-check">${st.showAns ? '收起标准音标' : '核对标准音标与音节表'}</button>
        </div>

        ${st.showAns ? `
          <div style="margin-top:14px;padding:14px;background:${isExactMatch ? 'var(--ok-soft)' : 'var(--pro-soft)'};border:1px solid ${isExactMatch ? 'var(--ok)' : 'var(--pro)'};border-radius:8px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px">
              <b>标准音标：<span style="font-family:var(--font-mono);font-size:16px">${escHtml(q.answerIpa)}</span></b>
              ${st.ipa.trim() ? `<span class="pill ${isExactMatch ? 'pill-ok' : 'pill-warn'}">${isExactMatch ? '✓ 拼写匹配' : '对照下列要点复核'}</span>` : ''}
            </div>
            <div class="md-body">
              <table>
                <thead><tr><th>声母</th><th>韵头</th><th>韵腹</th><th>韵尾</th><th>四呼与调类</th></tr></thead>
                <tbody><tr><td>${escHtml(q.syllable.initial)}</td><td>${escHtml(q.syllable.medial)}</td><td>${escHtml(q.syllable.nucleus)}</td><td>${escHtml(q.syllable.coda)}</td><td>${escHtml(q.syllable.sihuTone)}</td></tr></tbody>
              </table>
            </div>
            <div style="font-size:12.5px;color:var(--ink-2);margin-top:6px">${escHtml(q.note)}</div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderSememeView(root, list) {
    const { escHtml } = window.Core;
    const q = list[qIdxMap.sememe] || list[0];
    if (!semDraft[q.id]) {
      semDraft[q.id] = { grid: q.words.map(() => q.cols.map(() => '')), checked: false };
    }
    const st = semDraft[q.id];

    return `
      <div class="card" style="max-width:920px;margin:0 auto">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="pill pill-pro">${escHtml(q.source)}</span>
            <span style="font-size:12px;color:var(--muted)">第 ${qIdxMap.sememe + 1} / ${list.length} 组</span>
          </div>
          ${q.secId ? `<button class="btn btn-xs" id="ops-jump-sec" data-sec="${q.secId}">↗ 看《笃学》义素分析</button>` : ''}
        </div>

        <div style="font-size:13px;color:var(--muted);margin-bottom:10px">点击任意方格循环切换 <b>+ → − → ± → 空</b>，用最少区别义素将下列词义完全区分开：</div>

        <div class="md-body" style="overflow-x:auto;margin-bottom:14px">
          <table>
            <thead>
              <tr>
                <th style="width:120px">对比词项</th>
                ${q.cols.map(c => `<th style="text-align:center">${escHtml(c)}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${q.words.map((w, rIdx) => `
                <tr>
                  <td><b>${escHtml(w)}</b></td>
                  ${q.cols.map((_, cIdx) => {
                    const v = st.grid[rIdx][cIdx] || '';
                    const ans = q.matrix[rIdx][cIdx];
                    const ok = st.checked && v === ans;
                    const bad = st.checked && v !== ans;
                    return `
                      <td style="text-align:center;cursor:pointer;user-select:none;background:${ok ? 'var(--ok-soft)' : (bad ? 'var(--bad-soft)' : 'transparent')}" data-semcell="${rIdx}-${cIdx}">
                        <span style="font-family:var(--font-mono);font-size:15px;font-weight:700">${v || '·'}</span>
                        ${bad ? `<span style="font-size:11px;color:var(--ok);margin-left:4px">(应为${ans})</span>` : ''}
                      </td>`;
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div style="display:flex;gap:8px">
            <button class="btn btn-sm" id="ops-prev" ${qIdxMap.sememe === 0 ? 'disabled' : ''}>← 上一组</button>
            <button class="btn btn-sm" id="ops-next" ${qIdxMap.sememe >= list.length - 1 ? 'disabled' : ''}>下一组 →</button>
            <button class="btn btn-sm" id="sem-clear">清空矩阵</button>
          </div>
          <button class="btn btn-pro" id="sem-check">${st.checked ? '收起逐格核验' : '提交并逐格核对'}</button>
        </div>

        ${st.checked ? `<div style="margin-top:12px;padding:12px;background:var(--pro-soft);border-radius:8px;font-size:12.5px"><b>解题点拨：</b>${escHtml(q.note)}</div>` : ''}
      </div>
    `;
  }

  function renderTranslateView(root, list) {
    const { escHtml, evaluateKeywords } = window.Core;
    const q = list[qIdxMap.translate] || list[0];
    if (!trDraft[q.id]) trDraft[q.id] = { text: '', checked: false };
    const st = trDraft[q.id];
    const evalRes = st.checked ? evaluateKeywords(st.text, q.reference, q.keywords) : null;

    return `
      <div class="card" style="max-width:920px;margin:0 auto">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="pill pill-pro">${escHtml(q.source)}</span>
            <span style="font-size:12px;color:var(--muted)">第 ${qIdxMap.translate + 1} / ${list.length} 篇</span>
          </div>
          ${q.secId ? `<button class="btn btn-xs" id="ops-jump-sec" data-sec="${q.secId}">↗ 看《笃学》实虚词句法</button>` : ''}
        </div>

        <div style="padding:14px 16px;background:var(--bg);border:1px solid var(--line);border-radius:10px;font-family:var(--font-serif);font-size:17px;line-height:1.95;margin-bottom:12px">
          ${escHtml(q.original)}
        </div>

        <details style="margin-bottom:12px">
          <summary style="cursor:pointer;font-size:12.5px;color:var(--muted)">考前采分实虚词（仅作提醒：点击展开）</summary>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">
            ${q.keywords.map(k => `<span class="pill">${escHtml(k)}</span>`).join('')}
          </div>
        </details>

        <textarea id="tr-pad" class="desk-pad tall" placeholder="在此写下直译/意译（保留主语补出与词类活用还原，Ctrl+Enter 核对采分点）...">${escHtml(st.text)}</textarea>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px;flex-wrap:wrap">
          <div style="display:flex;gap:8px">
            <button class="btn btn-sm" id="ops-prev" ${qIdxMap.translate === 0 ? 'disabled' : ''}>← 上一篇</button>
            <button class="btn btn-sm" id="ops-next" ${qIdxMap.translate >= list.length - 1 ? 'disabled' : ''}>下一篇 →</button>
          </div>
          <button class="btn btn-pro" id="tr-check">${st.checked ? '更新/收起参考译文' : '核验采分点 & 看参考译文'}</button>
        </div>

        ${st.checked ? `
          <div style="margin-top:14px;padding:14px;background:var(--pro-soft);border:1px solid var(--pro);border-radius:8px">
            <div style="font-weight:700;margin-bottom:8px;color:var(--pro)">参考全译 & 采分重点（关键采分点：${q.keywords.length} 个）</div>
            <div style="font-size:13.5px;line-height:1.85;margin-bottom:10px">${escHtml(q.reference)}</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;font-size:12px">
              ${q.keywords.map(k => `<span class="pill pill-ok">采分点：${escHtml(k)}</span>`).join('')}
              ${evalRes ? `<span class="pill">字数：${st.text.trim().length} 字</span>` : ''}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderPunctView(root, list) {
    const { escHtml } = window.Core;
    const q = list[qIdxMap.punct] || list[0];
    if (!puDraft[q.id]) puDraft[q.id] = { breaks: {}, activeGap: null, checked: false };
    const st = puDraft[q.id];
    const chars = Array.from(q.text);

    return `
      <div class="card" style="max-width:920px;margin:0 auto">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="pill pill-pro">${escHtml(q.source)}</span>
            <span style="font-size:12px;color:var(--muted)">第 ${qIdxMap.punct + 1} / ${list.length} 段</span>
          </div>
          <div style="display:flex;gap:6px">
            ${q.secId ? `<button class="btn btn-xs" id="ops-jump-sec" data-sec="${q.secId}">↗ 看《笃学》句法</button>` : ''}
            <button class="btn btn-xs" id="pu-clear">清空标点</button>
          </div>
        </div>

        <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">点击任意两字之间的空隙处选中断点，然后在下方点选标点（点击已加符号可移除或替换）：</div>

        <div style="padding:18px;background:var(--bg);border:1px solid var(--line);border-radius:10px;font-family:var(--font-serif);font-size:21px;line-height:2.25;margin-bottom:12px;user-select:none">
          ${chars.map((ch, idx) => {
            const userMark = st.breaks[idx] || '';
            const stdMark = q.breaks[idx] || '';
            const isSel = st.activeGap === idx;
            let gapCls = 'btn btn-xs';
            let gapStyle = 'padding:0 3px;min-width:14px;height:26px;font-family:var(--font-mono);font-size:14px;vertical-align:middle;margin:0 1px;border-color:transparent;background:transparent';
            if (isSel) gapStyle = 'padding:0 5px;min-width:20px;height:26px;font-size:14px;vertical-align:middle;margin:0 2px;background:var(--pro);color:#fff';
            else if (st.checked) {
              if (userMark && stdMark) gapStyle += ';background:var(--ok-soft);color:var(--ok);font-weight:700';
              else if (userMark && !stdMark) gapStyle += ';background:var(--bad-soft);color:var(--bad);text-decoration:line-through';
              else if (!userMark && stdMark) gapStyle += ';background:var(--warn-soft);color:var(--warn);font-weight:700';
            } else if (userMark) {
              gapStyle += ';background:var(--pro-soft);color:var(--pro);font-weight:700';
            }
            const disp = st.checked ? (userMark || (stdMark ? `(${stdMark})` : '·')) : (userMark || '·');
            return `<span>${escHtml(ch)}</span>${idx < chars.length - 1 ? `<button class="${gapCls}" data-pgap="${idx}" style="${gapStyle}">${escHtml(disp)}</button>` : ''}`;
          }).join('')}
        </div>

        <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;padding:10px 12px;background:var(--surface-2);border:1px solid var(--line);border-radius:8px;margin-bottom:14px">
          <span style="font-size:12px;color:var(--muted);margin-right:4px">${st.activeGap !== null ? `已选第 ${st.activeGap + 1} 字后：` : '先点上方字缝：'}</span>
          ${PUNCT_MARKS.map(pm => `<button class="btn btn-sm" data-pmark="${escHtml(pm)}" ${st.activeGap === null ? 'disabled' : ''}>${escHtml(pm)}</button>`).join('')}
          <button class="btn btn-sm" data-pmark="" ${st.activeGap === null ? 'disabled' : ''}>✕ 移除</button>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div style="display:flex;gap:8px">
            <button class="btn btn-sm" id="ops-prev" ${qIdxMap.punct === 0 ? 'disabled' : ''}>← 上一段</button>
            <button class="btn btn-sm" id="ops-next" ${qIdxMap.punct >= list.length - 1 ? 'disabled' : ''}>下一段 →</button>
          </div>
          <button class="btn btn-pro" id="pu-check">${st.checked ? '收起断句校对' : '校对全部断句位置'}</button>
        </div>

        ${st.checked ? `
          <div style="margin-top:14px;padding:14px;background:var(--pro-soft);border:1px solid var(--pro);border-radius:8px">
            <div style="font-weight:700;color:var(--pro);margin-bottom:6px">参考标点全文</div>
            <div style="font-family:var(--font-serif);font-size:16px;line-height:1.9;margin-bottom:6px">${escHtml(q.reference)}</div>
            <div style="font-size:12.5px;color:var(--ink-2)">${escHtml(q.note)}</div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderOps(root, opts = {}) {
    const { state, saveState, bumpDaily, escHtml } = window.Core;
    const data = window.PRO_OPS_DATA;
    if (!data) {
      root.innerHTML = `<div class="container"><div class="card">操作练习题库尚未加载</div></div>`;
      return;
    }

    if (opts.mod && data[opts.mod]) activeMod = opts.mod;
    else if (!data[activeMod]) activeMod = 'trad';

    const list = data[activeMod] || [];

    const guhanTabs = [
      ['trad', `繁简转换 (${data.trad.length})`],
      ['words', `文选字词与常识 (${data.words.length})`],
      ['grammar', `文言语法句式 (${data.grammar.length})`],
      ['liushu', `六书造字判断 (${data.liushu.length})`]
    ];
    const xianhanTabs = [
      ['syntax', `句法层次 (${data.syntax.length})`],
      ['ipa', `音标与音节 (${data.ipa.length})`],
      ['sememe', `义素分析 (${data.sememe.length})`],
      ['translate', `古文翻译 (${data.translate.length})`],
      ['punct', `句读标点 (${data.punct.length})`]
    ];

    let body = '';
    if (QUIZ_MODS.includes(activeMod)) body = renderQuizView(root, list, opts);
    else if (activeMod === 'syntax') body = renderSyntaxView(root, list);
    else if (activeMod === 'ipa') body = renderIpaView(root, list);
    else if (activeMod === 'sememe') body = renderSememeView(root, list);
    else if (activeMod === 'translate') body = renderTranslateView(root, list);
    else body = renderPunctView(root, list);

    root.innerHTML = `
      <div class="container">
        <div class="filter-bar" style="max-width:920px;margin:0 auto 12px;flex-direction:column;align-items:stretch;gap:8px">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span style="font-size:11.5px;font-weight:700;color:var(--pro);margin-right:2px">802 古汉专项：</span>
            ${guhanTabs.map(([k, lbl]) => `<button class="tab-chip ${activeMod === k ? 'active' : ''}" data-opsmod="${k}">${escHtml(lbl)}</button>`).join('')}
            <div style="margin-left:auto;display:flex;gap:6px">
              <button class="btn btn-xs" id="ops-go-recite">← 笃学默写</button>
              <button class="btn btn-xs" id="ops-go-exams">真题串联 →</button>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--line)">
            <span style="font-size:11.5px;font-weight:700;color:var(--muted);margin-right:2px">现代与综合：</span>
            ${xianhanTabs.map(([k, lbl]) => `<button class="tab-chip ${activeMod === k ? 'active' : ''}" data-opsmod="${k}">${escHtml(lbl)}</button>`).join('')}
          </div>
        </div>
        ${body}
      </div>
    `;

    root.querySelectorAll('[data-opsmod]').forEach(b => {
      b.onclick = () => {
        if (b.dataset.opsmod !== activeMod) {
          activeMod = b.dataset.opsmod;
          quizFilter = { tier: 'all', subTopic: 'all', status: 'all' };
        }
        renderOps(root);
      };
    });
    root.querySelector('#ops-go-recite').onclick = () => {
      if (window.App?.navigate) window.App.navigate('pro-recite', { clearReturn: true });
      else window.location.href = '../考研冲刺工作台.html';
    };
    root.querySelector('#ops-go-exams').onclick = () => {
      if (window.App?.navigate) window.App.navigate('pro-exams', { clearReturn: true });
      else window.location.href = '../考研冲刺工作台.html';
    };

    const jumpBtn = root.querySelector('#ops-jump-sec');
    if (jumpBtn) {
      jumpBtn.onclick = () => {
        if (window.App && window.App.navigate) {
          window.Core.setReturnPoint('pro-ops', '802 操作专项', () => renderOps(document.getElementById('viewport'), { mod: activeMod }));
          window.App.navigate('pro-recite', { secId: jumpBtn.dataset.sec });
        } else {
          window.location.href = '../考研冲刺工作台.html';
        }
      };
    }

    // Quiz modules handlers (trad / words / grammar / liushu)
    if (QUIZ_MODS.includes(activeMod)) {
      const prog = state.pro.opsProgress ||= {};
      const filtered = list.filter(q => {
        if (quizFilter.tier !== 'all' && q.tier !== quizFilter.tier) return false;
        if (quizFilter.subTopic !== 'all' && q.subTopic !== quizFilter.subTopic) return false;
        const rec = prog[q.id];
        if (quizFilter.status === 'todo' && rec) return false;
        if (quizFilter.status === 'wrong' && (!rec || rec.correct)) return false;
        return true;
      });
      const curQ = filtered[qIdxMap[activeMod]] || null;

      const tSel = root.querySelector('#ops-tier-sel');
      const sSel = root.querySelector('#ops-sub-sel');
      const stSel = root.querySelector('#ops-stat-sel');
      if (tSel) tSel.onchange = (e) => { quizFilter.tier = e.target.value; qIdxMap[activeMod] = 0; renderOps(root); };
      if (sSel) sSel.onchange = (e) => { quizFilter.subTopic = e.target.value; qIdxMap[activeMod] = 0; renderOps(root); };
      if (stSel) stSel.onchange = (e) => { quizFilter.status = e.target.value; qIdxMap[activeMod] = 0; renderOps(root); };

      const clrBtn = root.querySelector('#ops-clear-filters');
      if (clrBtn) clrBtn.onclick = () => { quizFilter = { tier: 'all', subTopic: 'all', status: 'all' }; qIdxMap[activeMod] = 0; renderOps(root); };

      const resetModBtn = root.querySelector('#ops-reset-mod');
      if (resetModBtn) resetModBtn.onclick = () => {
        if (!confirm('确定清空当前板块的全部已刷记录并从第 1 题重刷吗？')) return;
        list.forEach(item => delete prog[item.id]);
        qIdxMap[activeMod] = 0;
        saveState();
        renderOps(root);
      };

      const prevBtn = root.querySelector('#ops-prev');
      const nextBtn = root.querySelector('#ops-next');
      if (prevBtn) prevBtn.onclick = () => { if (qIdxMap[activeMod] > 0) { qIdxMap[activeMod]--; renderOps(root); } };
      if (nextBtn) nextBtn.onclick = () => { if (qIdxMap[activeMod] < filtered.length - 1) { qIdxMap[activeMod]++; renderOps(root); } };

      const nextTodoBtn = root.querySelector('#ops-next-todo');
      if (nextTodoBtn) nextTodoBtn.onclick = () => {
        const curI = qIdxMap[activeMod];
        let nextUnseen = filtered.findIndex((item, i) => i > curI && !prog[item.id]);
        if (nextUnseen < 0) nextUnseen = Math.min(filtered.length - 1, curI + 1);
        qIdxMap[activeMod] = nextUnseen;
        renderOps(root);
      };

      root.querySelectorAll('[data-qnav]').forEach(b => {
        b.onclick = () => { qIdxMap[activeMod] = Number(b.dataset.qnav); renderOps(root); };
      });

      if (curQ) {
        root.querySelectorAll('[data-quizopt]').forEach(b => {
          b.onclick = () => {
            const picked = Number(b.dataset.quizopt);
            const firstTime = !prog[curQ.id];
            prog[curQ.id] = {
              choice: picked,
              correct: picked === curQ.answer,
              updatedAt: Date.now()
            };
            if (firstTime) bumpDaily('pro', 1);
            else saveState();
            renderOps(root);
          };
        });
        const redoBtn = root.querySelector('#ops-redo-one');
        if (redoBtn) redoBtn.onclick = () => {
          delete prog[curQ.id];
          saveState();
          renderOps(root);
        };
      }
      saveState();
      return;
    }

    // Legacy interactive 5 modules handlers
    const curQ = list[qIdxMap[activeMod]] || list[0];
    const prevBtn = root.querySelector('#ops-prev');
    const nextBtn = root.querySelector('#ops-next');
    if (prevBtn) prevBtn.onclick = () => { if (qIdxMap[activeMod] > 0) { qIdxMap[activeMod]--; renderOps(root); } };
    if (nextBtn) nextBtn.onclick = () => { if (qIdxMap[activeMod] < list.length - 1) { qIdxMap[activeMod]++; renderOps(root); } };

    if (activeMod === 'syntax') {
      const st = synState[curQ.id];
      root.querySelectorAll('[data-syncut]').forEach(b => {
        b.onclick = () => { st.pendingCut = Number(b.dataset.syncut); renderOps(root); };
      });
      root.querySelectorAll('[data-synrel]').forEach(b => {
        b.onclick = () => {
          const splitSet = new Set(st.cuts.map(c => c.cut));
          let s = 0, e = curQ.tokens.length - 1;
          for (let i = st.pendingCut; i >= 0; i--) { if (splitSet.has(i)) { s = i + 1; break; } }
          for (let i = st.pendingCut + 1; i < curQ.tokens.length; i++) { if (splitSet.has(i)) { e = i; break; } }
          st.cuts.push({ s, e, cut: st.pendingCut, rel: b.dataset.synrel });
          st.pendingCut = null;
          renderOps(root);
        };
      });
      root.querySelector('#syn-undo').onclick = () => {
        if (st.pendingCut !== null) st.pendingCut = null;
        else st.cuts.pop();
        renderOps(root);
      };
      root.querySelector('#syn-reset').onclick = () => {
        synState[curQ.id] = { cuts: [], pendingCut: null, showAns: false };
        renderOps(root);
      };
      root.querySelector('#syn-toggle-ans').onclick = () => {
        st.showAns = !st.showAns;
        if (st.showAns) bumpDaily('pro', 1);
        renderOps(root);
      };
    }

    if (activeMod === 'ipa') {
      const st = ipaDraft[curQ.id];
      const inp = root.querySelector('#ipa-input');
      inp.oninput = (e) => { st.ipa = e.target.value; };
      root.querySelector('#ipa-clr').onclick = () => { st.ipa = ''; inp.value = ''; inp.focus(); };
      root.querySelectorAll('[data-ipachar]').forEach(b => {
        b.onclick = () => {
          const ch = b.dataset.ipachar;
          const pos = inp.selectionStart ?? inp.value.length;
          const end = inp.selectionEnd ?? pos;
          inp.value = inp.value.slice(0, pos) + ch + inp.value.slice(end);
          st.ipa = inp.value;
          inp.focus();
          inp.setSelectionRange(pos + ch.length, pos + ch.length);
        };
      });
      root.querySelectorAll('[data-syl]').forEach(el => {
        el.oninput = (e) => { st[el.dataset.syl] = e.target.value; };
      });
      root.querySelector('#ipa-check').onclick = () => {
        st.showAns = !st.showAns;
        if (st.showAns) bumpDaily('pro', 1);
        renderOps(root);
      };
    }

    if (activeMod === 'sememe') {
      const st = semDraft[curQ.id];
      const cycle = ['', '+', '−', '±'];
      root.querySelectorAll('[data-semcell]').forEach(td => {
        td.onclick = () => {
          const [r, c] = td.dataset.semcell.split('-').map(Number);
          const cur = st.grid[r][c] || '';
          st.grid[r][c] = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
          renderOps(root);
        };
      });
      root.querySelector('#sem-clear').onclick = () => {
        st.grid = curQ.words.map(() => curQ.cols.map(() => ''));
        st.checked = false;
        renderOps(root);
      };
      root.querySelector('#sem-check').onclick = () => {
        st.checked = !st.checked;
        if (st.checked) bumpDaily('pro', 1);
        renderOps(root);
      };
    }

    if (activeMod === 'translate') {
      const st = trDraft[curQ.id];
      const pad = root.querySelector('#tr-pad');
      pad.oninput = (e) => { st.text = e.target.value; };
      pad.onkeydown = (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          st.checked = true; bumpDaily('pro', 1); renderOps(root);
        }
      };
      root.querySelector('#tr-check').onclick = () => {
        st.checked = !st.checked;
        if (st.checked) bumpDaily('pro', 1);
        renderOps(root);
      };
    }

    if (activeMod === 'punct') {
      const st = puDraft[curQ.id];
      root.querySelectorAll('[data-pgap]').forEach(b => {
        b.onclick = () => { st.activeGap = Number(b.dataset.pgap); renderOps(root); };
      });
      root.querySelectorAll('[data-pmark]').forEach(b => {
        b.onclick = () => {
          if (st.activeGap === null) return;
          const m = b.dataset.pmark;
          if (!m) delete st.breaks[st.activeGap];
          else st.breaks[st.activeGap] = m;
          st.activeGap = null;
          renderOps(root);
        };
      });
      root.querySelector('#pu-clear').onclick = () => { st.breaks = {}; st.activeGap = null; st.checked = false; renderOps(root); };
      root.querySelector('#pu-check').onclick = () => {
        st.checked = !st.checked;
        if (st.checked) bumpDaily('pro', 1);
        renderOps(root);
      };
    }
    saveState();
  }

  let opsKeyBound = false;
  function bindOpsKeys() {
    if (opsKeyBound) return;
    opsKeyBound = true;
    document.addEventListener('keydown', (e) => {
      const vp = document.getElementById('viewport');
      if (!vp || (!window.App && !document.getElementById('ops-standalone'))) return;
      if (window.App && window.Core.state.route !== 'pro-ops') return;
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || e.ctrlKey || e.metaKey || e.altKey) return;

      if (QUIZ_MODS.includes(activeMod)) {
        const keyLower = e.key.toLowerCase();
        let optIdx = -1;
        if (/^[1-6]$/.test(e.key)) optIdx = Number(e.key) - 1;
        else if (['a', 'b', 'c', 'd'].includes(keyLower)) optIdx = keyLower.charCodeAt(0) - 97;
        if (optIdx >= 0) {
          const btn = vp.querySelector(`[data-quizopt="${optIdx}"]`);
          if (btn) { e.preventDefault(); btn.click(); return; }
        }
        if (e.key === 'Enter' || e.key === 'ArrowRight') {
          const nb = vp.querySelector('#ops-next');
          if (nb && !nb.disabled) { e.preventDefault(); nb.click(); return; }
        }
        if (e.key === 'ArrowLeft') {
          const pb = vp.querySelector('#ops-prev');
          if (pb && !pb.disabled) { e.preventDefault(); pb.click(); return; }
        }
        return;
      }

      if (activeMod === 'syntax') {
        if (/^[1-9]$/.test(e.key)) {
          const btn = vp.querySelectorAll('[data-synrel]')[Number(e.key) - 1];
          if (btn) { e.preventDefault(); btn.click(); }
        } else if (e.key === 'Backspace') {
          const u = vp.querySelector('#syn-undo');
          if (u && !u.disabled) { e.preventDefault(); u.click(); }
        } else if (e.key === 'Enter') {
          const c = vp.querySelector('#syn-toggle-ans');
          if (c) { e.preventDefault(); c.click(); }
        }
      }
      if (e.key === 'ArrowLeft') vp.querySelector('#ops-prev')?.click();
      if (e.key === 'ArrowRight') vp.querySelector('#ops-next')?.click();
    });
  }

  window.ModOps = {
    render(root, opts) {
      bindOpsKeys();
      renderOps(root, opts);
    }
  };
})();
