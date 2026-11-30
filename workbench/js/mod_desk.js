/* 研墨 · 极简总索引工作台（按需清理后的三科直达入口） */
(function () {
  function renderDesk(root) {
    const { state, saveState, escHtml, todayStr } = window.Core;
    const enIdx = window.EN_ARCHIVE_INDEX;
    const vocabData = window.EN_VOCAB_CARDS;
    const proExams = window.PRO_EXAMS;
    const proKb = window.PRO_KB;
    const totalProSections = (proKb && proKb.chapters)
      ? proKb.chapters.reduce((acc, ch) => acc + ((ch.sections && ch.sections.length) || 0), 0)
      : 188;
    const totalProPapers = Array.isArray(proExams) ? proExams.length : 50;

    if (!state.desk) state.desk = { selectedEnYear: '2014' };
    const selYear = state.desk.selectedEnYear || '2014';

    const target = new Date((state.examDate || '2026-12-19') + 'T08:30:00');
    const diffDays = Math.max(0, Math.ceil((target - new Date()) / (1000 * 60 * 60 * 24)));
    const today = state.dailyLog[todayStr()] || { pol: 0, en: 0, pro: 0, minutes: 0 };

    const yrObj = (enIdx.readingYears || []).find(y => y.year === selYear) || enIdx.readingYears[0];
    const doneReadingCount = Object.values(state.english.paperChecklist || {}).filter(Boolean).length;
    const vocabSummary = window.Core.getUnifiedVocabSummary
      ? window.Core.getUnifiedVocabSummary()
      : { known: Object.values(state.english.vocabSvgMastery || {}).filter(v => v === 'known').length, unknown: 0, fuzzy: 0 };
    const knownVocabCount = vocabSummary.known;
    const polDone = Object.keys(state.politics.answers || {}).length;
    const proSecDone = Object.values(state.pro.secMastery || {}).filter(v => v === 'ok').length;
    const proExamDone = Object.values(state.pro.examDrafts || {}).filter(v => v && v.done).length;
    const proOpsDone = Object.keys(state.pro.opsProgress || {}).length;

    root.innerHTML = `
      <div class="container">
        <header class="desk-head">
          <div>
            <h1 class="desk-title">考研冲刺索引台</h1>
            <div class="desk-sub">南师 610+802 与公共课极简入口 · 按需点开即学</div>
          </div>
          <div class="desk-meta">
            <span>今日 政 ${today.pol || 0} / 英 ${today.en || 0} / 专 ${today.pro || 0}</span>
            <span style="color:var(--line-strong)">|</span>
            <span>距初试 <span class="desk-days">${diffDays}</span> 天</span>
          </div>
        </header>

        <div class="desk-cols">
          <!-- 列 1：英语一 -->
          <section class="desk-col">
            <div class="desk-col-head">
              <span><span class="subj-dot" style="background:var(--en)"></span>英语一 · 真题与词卡</span>
              <span style="font-size:12px;color:var(--muted)">已复盘 ${doneReadingCount} 篇</span>
            </div>

            <div style="font-size:12px;color:var(--muted);margin-bottom:4px">选择阅读年份（工作台内嵌原版 HTML）</div>
            <div class="year-row">
              ${(enIdx.readingYears || []).map(y => `
                <button class="year-pill ${y.year === selYear ? 'active' : ''}" data-dyr="${y.year}">${y.year}</button>
              `).join('')}
            </div>

            <div class="link-list" style="margin-bottom:14px">
              ${(yrObj?.texts || []).map(item => {
                const chkKey = `${yrObj.year}-T${item.text}`;
                const done = !!state.english.paperChecklist[chkKey];
                return `
                  <div class="link-row" style="cursor:default;padding:5px 4px">
                    <button class="btn btn-ghost btn-xs" style="padding:2px 4px;font-weight:600;color:var(--ink)" data-open-read="${yrObj.year}:${item.text}:solve">
                      ${done ? '✓ ' : ''}${yrObj.year} Text ${item.text}
                    </button>
                    <div style="display:flex;gap:5px">
                      <button class="btn btn-xs btn-primary" data-open-read="${yrObj.year}:${item.text}:solve">做题</button>
                      <button class="btn btn-xs" data-open-read="${yrObj.year}:${item.text}:review">复盘</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <div style="border-top:1px solid var(--line);padding-top:10px" class="link-list">
              <button class="link-row" data-go="en-vocab" data-vmode="cijian">
                <span>词间 · 英语一速刷（含 SVG 详卡）</span>
                <span class="link-row-meta">3,480 词条 · 已斩 ${knownVocabCount}</span>
              </button>
              <button class="link-row" data-go="en-vocab" data-vmode="cards">
                <span>SVG 词卡 · 2–4天速成按册图库</span>
                <span class="link-row-meta">${vocabData ? vocabData.fast.rowCount : 3474} 卡 · 跟随速刷进度</span>
              </button>
              <button class="link-row" data-go="en-essay" data-estab="small">
                <span>小作文套写（2010–26 进阶 + 速通）</span>
                <span class="link-row-meta">${(enIdx.smallEssayHtmls || []).length} 套 HTML</span>
              </button>
              <button class="link-row" data-go="en-essay" data-estab="big">
                <span>大作文套写（2020–26）与 PDF</span>
                <span class="link-row-meta">${(enIdx.bigEssayHtmls || []).length} 套 HTML</span>
              </button>
              <div style="display:flex;gap:12px;padding:6px 6px 0;font-size:12px">
                <a href="${escHtml(enIdx.readingIndexUrl)}" target="_blank">阅读总索引页</a>
                <a href="${escHtml(enIdx.legacyRootIndexUrl)}" target="_blank">原始总目录</a>
              </div>
            </div>
          </section>

          <!-- 列 2：专业课 610 + 802（仅保留核心两项联动） -->
          <section class="desk-col">
            <div class="desk-col-head">
              <span><span class="subj-dot" style="background:var(--pro)"></span>专业课 · 南师 610 + 802</span>
              <span style="font-size:12px;color:var(--muted)">已过 ${proSecDone} 节</span>
            </div>

            <div class="link-list">
              <button class="link-row" data-go="pro-recite">
                <span>笃学三科单栏默写</span>
                <span class="link-row-meta">${totalProSections} 章节</span>
              </button>
              <button class="link-row" data-go="pro-exams">
                <span>南师历年与 26 真题串联</span>
                <span class="link-row-meta">${totalProPapers} 卷 / 已刷 ${proExamDone} 题</span>
              </button>
              <button class="link-row" data-go="pro-ops">
                <span>802 操作与古汉专项（繁简 / 字词 / 语法 / 六书）</span>
                <span class="link-row-meta">9 大专项 · 已刷 ${proOpsDone} 题</span>
              </button>
            </div>
          </section>

          <!-- 列 3：政治一页纸 -->
          <section class="desk-col">
            <div class="desk-col-head">
              <span><span class="subj-dot" style="background:var(--pol)"></span>政治 · 澄潇宇一页纸</span>
              <span style="font-size:12px;color:var(--muted)">已刷 ${polDone} / 133</span>
            </div>

            <div class="link-list">
              <button class="link-row" data-go="pol-practice">
                <span>133 道真题遴选专刷</span>
                <span class="link-row-meta">单题聚焦</span>
              </button>
              <button class="link-row" data-go="pol-tf">
                <span>90 道墓碑词高频辨析</span>
                <span class="link-row-meta">绝对词排雷</span>
              </button>
              <button class="link-row" data-go="pol-meetings">
                <span>史纲 28 个核心会议大观</span>
                <span class="link-row-meta">时间线梳理</span>
              </button>
              <button class="link-row" data-go="pol-kb">
                <span>知识点分册与解题方法分册</span>
                <span class="link-row-meta">双手册串联</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-dyr]').forEach(btn => {
      btn.onclick = () => {
        state.desk.selectedEnYear = btn.dataset.dyr;
        state.english.readYear = btn.dataset.dyr;
        saveState();
        renderDesk(root);
      };
    });

    root.querySelectorAll('[data-open-read]').forEach(btn => {
      btn.onclick = () => {
        const [year, text, mode] = btn.dataset.openRead.split(':');
        window.App.navigate('en-reading', { year, text: Number(text), mode, clearReturn: true });
      };
    });

    root.querySelectorAll('[data-go]').forEach(btn => {
      btn.onclick = () => {
        const opts = { clearReturn: true };
        if (btn.dataset.estab) opts.tab = btn.dataset.estab;
        if (btn.dataset.vmode) opts.mode = btn.dataset.vmode;
        window.App.navigate(btn.dataset.go, opts);
      };
    });
  }

  window.ModDesk = { render: renderDesk };
})();
