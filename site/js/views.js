/* views.js: home, browse, problem, topics, papers, about */
(function () {
  'use strict';
  const App = window.App;
  const { esc, $, $$ } = App;
  const V = (App.views = {});

  function countBy(list, fn) {
    const m = {};
    list.forEach((x) => { const k = fn(x); m[k] = (m[k] || 0) + 1; });
    return m;
  }
  function visible(p) {
    const s = App.state.settings;
    if (s.hideProof && p.f && p.f.includes('p')) return false;
    if (s.hideEst && p.f && p.f.includes('e')) return false;
    return true;
  }
  App.visible = visible;

  // ================================================================ HOME
  V.home = function (el) {
    const P = App.P;
    const solved = Object.values(App.state.attempts).filter((a) => a.s === 'c').length;
    const nContests = App.CONTEST_KEYS.length;
    const nPapers = App.byPaper.size;
    const years = P.reduce((m, p) => [Math.min(m[0], p.y), Math.max(m[1], p.y)], [9999, 0]);
    const cards = App.CONTEST_KEYS.map((k) => {
      const c = App.CONTESTS[k];
      return '<a class="card contest-card" href="#/papers/' + k + '"><span class="name">' + esc(c.name) + '</span>' +
        '<span class="meta">' + c.count.toLocaleString() + ' problems · ' + c.years[0] + '–' + c.years[1] + ' · ' + c.papers + ' papers</span>' +
        '<span class="blurb">' + esc(c.blurb) + '</span></a>';
    }).join('');
    const tcount = countBy(P.filter(visible), (p) => p.t);
    const topics = Object.keys(App.TOPICS).map((t) =>
      '<a class="chip topic topic-' + t + '" href="#/browse?t=' + t + '">' + esc(App.TOPICS[t]) + ' · ' + (tcount[t] || 0).toLocaleString() + '</a>').join(' ');
    const scale = App.BANDS.map((b) => {
      return '<a class="scale-step" href="#/browse?d0=' + b.lo + '&d1=' + b.hi + '" style="color:inherit;text-decoration:none">' + App.pips(b.key) + '<b>' + (b.key === 6 ? b.lo + '–' + b.hi + ' · ' : '') + b.name + '</b><span class="muted">' + b.desc + '</span></a>';
    }).join('');
    const recent = Object.entries(App.state.attempts).filter(([, a]) => a.s && a.s !== 'v').sort((a, b) => b[1].t - a[1].t).slice(0, 6)
      .map(([id, a]) => App.byId.get(id) ? '<a class="chip" href="#/p/' + id + '">' + esc(App.shortTitle(App.byId.get(id))) + ' ' + App.statusPill(id) + '</a>' : '').join(' ');

    const daily = App.daily();
    el.innerHTML = `
      ${daily.countdown}
      <section class="hero">
        <div class="card">
          <h1>Prepare for the AIME with ${P.length.toLocaleString()} past problems</h1>
          <p class="lead">Every AIME since 1983, plus HMMT, PUMaC, CMIMC, BMT, SMT, Math Prize for Girls and the HK IMO Preliminary Selection Contest.
          Each problem is tagged by topic and rated on one difficulty scale, 1–15 by its place on a modern AIME and 16–18 for olympiad problems, so you can train at exactly your level.</p>
          <div class="hero-actions">
            <a class="btn primary lg" href="#/mock">Start a mock AIME</a>
            <a class="btn lg" href="#/practice">Practice, problem after problem</a>
            <a class="btn lg" href="#/book">Read the book</a>
            <button class="btn lg" id="levelBtn">Random problem at my level</button>
          </div>
          <div class="row" style="margin-top:14px">
            <label class="field" style="flex:1;max-width:340px"><span>My level: <b id="lvlVal">${App.state.settings.level || 7}</b> <span id="lvlEq" class="muted"></span></span>
            <input type="range" id="lvl" min="1" max="18" step="1" value="${App.state.settings.level || 7}"></label>
          </div>
        </div>
        <div class="kpis">
          <div class="kpi"><div class="v">${P.length.toLocaleString()}</div><div class="k">Problems</div></div>
          <div class="kpi"><div class="v">${nPapers.toLocaleString()}</div><div class="k">Papers · ${nContests} contests</div></div>
          <div class="kpi"><div class="v">${years[0]}–${years[1]}</div><div class="k">Years covered</div></div>
          <div class="kpi"><div class="v">${solved.toLocaleString()}</div><div class="k">Solved by you</div></div>
        </div>
      </section>
      ${daily.today}
      ${recent ? '<div class="section"><div class="section-title"><h2>Recently worked on</h2><a href="#/progress">All progress →</a></div><div class="row">' + recent + '</div></div>' : ''}
      <div class="section"><div class="section-title"><h2>Difficulty scale</h2><span class="muted">From the book <a href="#/book">Three Digits</a></span></div><div class="scale">${scale}</div></div>
      <div class="section"><div class="section-title"><h2>Topics</h2><span>${App.HANDOUTS ? '<a href="#/handouts">Handouts</a> · ' : ''}<a href="#/topics">Sub-topics →</a></span></div><div class="row">${topics}</div></div>
      <div class="section"><div class="section-title"><h2>Contests</h2><a href="#/papers">Past papers →</a></div><div class="grid grid-4">${cards}</div></div>
    `;
    const lvl = $('#lvl', el);
    const upd = () => {
      const v = +lvl.value;
      $('#lvlVal', el).textContent = v;
      $('#lvlEq', el).textContent = '(' + App.aimeEquiv(v) + ')';
    };
    lvl.addEventListener('input', upd);
    lvl.addEventListener('change', () => { App.state.settings.level = +lvl.value; App.save(); });
    upd();
    $('#levelBtn', el).addEventListener('click', () => App.randomAtLevel(+lvl.value));
    daily.start(el);
  };

  App.randomAtLevel = function (level) {
    const pool = App.P.filter((p) => visible(p) && p.a && !(App.plan && App.plan.reserved(p)) && Math.abs(p.d - level) <= 1 && !(App.att(p.i) && App.att(p.i).s === 'c'));
    if (!pool.length) { App.toast('No unsolved problems near that level.'); return; }
    const p = pool[Math.floor(Math.random() * pool.length)];
    App.setListContext([p.i], 'Random at level ' + level, '#/');
    App.navigate('/p/' + p.i);
  };

  // ================================================================ BROWSE
  const PAGE = 40;
  V.browse = function (el, qs) {
    const f = App.qsToFilters(qs);
    const waiting = f.sol && !App.bookSearch.ready();
    const all = waiting ? [] : App.filterProblems(f);
    const focused = document.activeElement;
    const restore = focused && el.contains(focused) && ['fq', 'fsol'].includes(focused.id);
    App.setListContext(all.map((p) => p.i), 'Browse results', '#/browse' + (qs ? '?' + qs : ''));
    const pages = Math.max(1, Math.ceil(all.length / PAGE));
    f.page = Math.min(Math.max(1, f.page || 1), pages);
    const slice = all.slice((f.page - 1) * PAGE, f.page * PAGE);
    const full = !!App.state.settings.fullStatements;
    const go = (patch) => {
      const nf = Object.assign({}, f, patch);
      if (!('page' in patch)) nf.page = 1;
      App.navigate('/browse' + (App.filtersToQS(nf) ? '?' + App.filtersToQS(nf) : ''));
    };

    const contestChips = App.CONTEST_KEYS.map((k) => '<button class="chip' + (f.c.includes(k) ? ' on' : '') + '" data-c="' + k + '">' + esc(App.contestName(k)) + '</button>').join('');
    const topicChips = Object.keys(App.TOPICS).map((t) => '<button class="chip' + (f.t.includes(t) ? ' on' : '') + '" data-t="' + t + '"><span class="dot" style="background:var(--t' + t + ')"></span>' + esc(App.TOPICS[t]) + '</button>').join('');
    const tagPool = App.TAGS.map((g, i) => ({ g, i })).filter(({ g }) => !f.t.length || f.t.includes(g.topic));
    const tagChips = tagPool.map(({ g, i }) => '<button class="chip' + (f.g.includes(String(i)) ? ' on' : '') + '" data-g="' + i + '">' + esc(g.name) + '</button>').join('');

    const cards = slice.map((p) => card(p, full)).join('');
    const pager = pages > 1 ? pagerHTML(f.page, pages) : '';

    el.innerHTML = `
      <div class="page-head"><div><h1>Browse problems</h1><p>Filter by contest, topic, sub-topic and difficulty. Your filters are kept in the URL, so you can bookmark them.</p></div></div>
      <div class="browse">
        <aside class="card filters" aria-label="Filters"><details id="fbox" ${window.innerWidth > 860 || qs ? 'open' : ''}>
          <summary class="filters-summary">Filters${qs ? ' (active)' : ''}</summary>
          <h3>Search</h3>
          <input type="search" id="fq" placeholder="words, e.g. tangent circle" value="${esc(f.q)}">
          <h3><label for="fsol">Three Digits solution</label></h3>
          <input type="search" id="fsol" placeholder="phrase, e.g. Vieta jumping" value="${esc(f.sol)}">
          <h3>Contest</h3><div class="filter-chips">${contestChips}</div>
          <h3>Topic</h3><div class="filter-chips">${topicChips}</div>
          <h3>Sub-topic</h3><div class="filter-chips">${tagChips}</div>
          <h3>Difficulty <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:500">${f.d0}–${f.d1}</span></h3>
          <div class="range-row">
            <label class="field"><span>Min</span><input type="number" id="fd0" min="1" max="18" step="1" value="${f.d0}"></label>
            <label class="field"><span>Max</span><input type="number" id="fd1" min="1" max="18" step="1" value="${f.d1}"></label>
          </div>
          <h3>Year</h3>
          <div class="range-row">
            <label class="field"><span>From</span><input type="number" id="fy0" min="1983" max="2030" value="${esc(f.y0)}" placeholder="1983"></label>
            <label class="field"><span>To</span><input type="number" id="fy1" min="1983" max="2030" value="${esc(f.y1)}" placeholder="2026"></label>
          </div>
          <h3>Status</h3>
          <select id="fst">
            ${[['all', 'All problems'], ['new', 'Not attempted'], ['unsolved', 'Not yet solved'], ['solved', 'Solved'], ['wrong', 'Missed / revealed'], ['starred', 'Starred']]
              .map(([v, l]) => '<option value="' + v + '"' + (f.st === v ? ' selected' : '') + '>' + l + '</option>').join('')}
          </select>
          <h3>Answers</h3>
          <label class="check"><input type="checkbox" id="fans" ${f.ans ? 'checked' : ''}> Has an official answer</label>
          <label class="check"><input type="checkbox" id="faf" ${f.af ? 'checked' : ''}> AIME-style answer (integer 0–999)</label>
          <label class="check"><input type="checkbox" id="fproof" ${App.state.settings.hideProof ? 'checked' : ''}> Hide proof problems</label>
          <label class="check"><input type="checkbox" id="fest" ${App.state.settings.hideEst ? 'checked' : ''}> Hide estimation problems</label>
          <div class="row" style="margin-top:14px"><a class="btn sm" href="#/browse">Reset filters</a></div>
        </details></aside>
        <section>
          <div class="results-head">
            <span class="count" role="status">${waiting ? 'Searching…' : all.length.toLocaleString() + (all.length === 1 ? ' problem' : ' problems')}</span>
            <span class="spacer"></span>
            <label class="check"><input type="checkbox" id="ffull" ${full ? 'checked' : ''}> Show full statements</label>
            <select id="fsort" style="width:auto">
              ${[['default', 'Contest order'], ['easy', 'Easiest first'], ['hard', 'Hardest first'], ['new', 'Newest first'], ['old', 'Oldest first'], ['random', 'Shuffled']]
                .map(([v, l]) => '<option value="' + v + '"' + (f.sort === v ? ' selected' : '') + '>' + l + '</option>').join('')}
            </select>
            ${all.length ? '<a class="btn sm primary" href="#/p/' + (slice[0] ? slice[0].i : '') + '">Practice this list →</a>' : ''}
          </div>
          <div class="plist">${waiting ? '<div class="card empty" id="solLoading" role="status">Loading Three Digits solutions…</div>' : cards || '<div class="card empty">No problems match these filters.</div>'}</div>
          ${pager}
        </section>
      </div>`;
    App.renderMath($('.plist', el));

    $$('[data-c]', el).forEach((b) => b.addEventListener('click', () => go({ c: toggle(f.c, b.dataset.c) })));
    $$('[data-t]', el).forEach((b) => b.addEventListener('click', () => go({ t: toggle(f.t, b.dataset.t), g: [] })));
    $$('[data-g]', el).forEach((b) => b.addEventListener('click', () => go({ g: toggle(f.g, b.dataset.g) })));
    const q = $('#fq', el), sol = $('#fsol', el);
    let qt;
    const search = () => {
      clearTimeout(qt);
      if (q.isConnected) go({ q: q.value.trim(), sol: sol.value.trim() });
    };
    for (const input of [q, sol]) {
      input.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(search, 450); });
      input.addEventListener('keydown', e => { if (e.key === 'Enter') search(); });
    }
    if (restore) {
      const fresh = focused.id === 'fq' ? q : sol;
      fresh.focus({ preventScroll: true });
      fresh.setSelectionRange(focused.selectionStart, focused.selectionEnd);
    }
    if (waiting) {
      const loading = $('#solLoading', el);
      const route = App.current;
      const current = () => loading.isConnected && route === App.current;
      App.bookSearch.load().then(() => {
        if (!current()) return;
        if (sol.value.trim() !== f.sol || q.value.trim() !== f.q) search();
        else App.route();
      }, () => {
        if (!current()) return;
        $('.count', el).textContent = 'Search unavailable';
        loading.innerHTML = 'Could not load all book solutions. <button class="btn sm">Retry</button>';
        $('button', loading).onclick = () => App.route();
      });
    }
    const num = (id, key, lo, hi) => $(id, el).addEventListener('change', (e) => {
      const v = e.target.value === '' ? '' : Math.min(hi, Math.max(lo, +e.target.value));
      go({ [key]: key.startsWith('d') ? (v === '' ? (key === 'd0' ? 1 : App.DMAX) : v) : v });
    });
    num('#fd0', 'd0', 1, App.DMAX); num('#fd1', 'd1', 1, App.DMAX); num('#fy0', 'y0', 1983, 2030); num('#fy1', 'y1', 1983, 2030);
    $('#fst', el).addEventListener('change', (e) => go({ st: e.target.value }));
    $('#fsort', el).addEventListener('change', (e) => go({ sort: e.target.value, seed: Math.floor(Math.random() * 1e6) }));
    $('#fans', el).addEventListener('change', (e) => go({ ans: e.target.checked }));
    $('#faf', el).addEventListener('change', (e) => go({ af: e.target.checked }));
    $('#fproof', el).addEventListener('change', (e) => { App.state.settings.hideProof = e.target.checked; App.save(); go({}); App.route(); });
    $('#fest', el).addEventListener('change', (e) => { App.state.settings.hideEst = e.target.checked; App.save(); go({}); App.route(); });
    $('#ffull', el).addEventListener('change', (e) => { App.state.settings.fullStatements = e.target.checked; App.save(); App.route(); });
    $$('[data-page]', el).forEach((b) => b.addEventListener('click', () => { go({ page: +b.dataset.page }); window.scrollTo(0, 0); }));
  };

  function toggle(arr, v) {
    return arr.includes(v) ? arr.filter((x) => x !== v) : arr.concat([v]);
  }
  function pagerHTML(cur, pages) {
    const btn = (p, label, on) => '<button class="btn sm' + (on ? ' on' : '') + '" data-page="' + p + '">' + label + '</button>';
    const out = [];
    if (cur > 1) out.push(btn(cur - 1, '← Prev'));
    const show = new Set([1, pages, cur - 2, cur - 1, cur, cur + 1, cur + 2].filter((x) => x >= 1 && x <= pages));
    let last = 0;
    [...show].sort((a, b) => a - b).forEach((p) => {
      if (p - last > 1) out.push('<span class="muted">…</span>');
      out.push(btn(p, p, p === cur));
      last = p;
    });
    if (cur < pages) out.push(btn(cur + 1, 'Next →'));
    return '<div class="pager">' + out.join('') + '</div>';
  }
  function card(p, full) {
    const a = App.att(p.i);
    const cls = a && a.s === 'c' ? ' solved' : a && (a.s === 'w' || a.s === 'r') ? ' wrong' : '';
    const tags = (p.g || []).map((g) => '<span class="chip">' + esc(App.TAGS[g].name) + '</span>').join(' ');
    let body;
    if (full) body = '<div class="pcard-body full">' + App.statementHTML(p) + '</div>';
    else if (p.x || !p.m) body = '<div class="pcard-body">' + (p.x ? App.prepLatex(App.previewText(p), null) : esc(App.previewText(p))) + '</div>';
    else body = '<div class="pcard-body pic">' + App.imgTag(p.m, 'stmt-img', App.title(p)) + '</div>'; // the printed problem: its extracted text has broken maths
    return '<a class="pcard' + cls + '" href="#/p/' + p.i + '">' +
      '<div class="pcard-head"><span class="pcard-title">' + esc(App.title(p)) + '</span>' + App.diffBadge(p) + App.topicChip(p.t) + tags +
      '<span class="spacer"></span>' + App.statusPill(p.i) + '</div>' + body + '</a>';
  }
  V.card = card;

  // ================================================================ PROBLEM
  let problemTimer = null;
  V.problem = function (el, id) {
    const p = App.byId.get(id);
    clearInterval(problemTimer);
    if (!p) { el.innerHTML = '<div class="card empty">Problem not found. <a href="#/browse">Browse problems</a></div>'; return; }
    const before = App.att(p.i);
    // "opened before" only counts an earlier visit, not this one re-rendered after a sync
    const seenBefore = !!(before && before.first && Date.now() - before.first > 120e3);
    App.record(p.i, 'v');
    const a = App.att(p.i) || {};
    const ctx = App.getListContext();
    let prev = null, next = null, pos = '';
    if (ctx && ctx.ids) {
      const k = ctx.ids.indexOf(p.i);
      if (k >= 0) {
        prev = ctx.ids[k - 1] || null;
        next = ctx.ids[k + 1] || null;
        pos = (k + 1) + ' / ' + ctx.ids.length;
      }
    }
    const paper = App.byPaper.get(p.q) || [];
    const tags = (p.g || []).map((g) => '<a class="chip" href="#/browse?g=' + g + '">' + esc(App.TAGS[g].name) + '</a>').join(' ');
    const hasBoth = p.m && p.x;
    const flags = [];
    if (p.f && p.f.includes('p')) flags.push('<span class="chip" title="Asks for a proof">Proof</span>');
    if (p.f && p.f.includes('e')) flags.push('<span class="chip" title="Estimation problem, scored by closeness">Estimation</span>');
    if (p.pt) flags.push('<span class="chip" title="Point value in the original round">' + esc(p.pt) + ' pts</span>');

    const links = [];
    if (p.w) links.push('<a href="' + esc(p.w) + '" target="_blank" rel="noopener">AoPS Wiki page & solutions ↗</a>');
    if (p.u && App.LOCAL_PDFS) links.push('<a href="' + esc(p.u) + '" target="_blank" rel="noopener">Official solution (local PDF, p. ' + esc(p.u.split('page=')[1]) + ') ↗</a>');
    if (p.o) links.push('<a href="' + esc(p.o) + '" target="_blank" rel="noopener">Official solutions (online) ↗</a>');
    if (p.sp && App.LOCAL_PDFS) links.push('<a href="' + esc(p.sp) + '" target="_blank" rel="noopener">Original problem PDF (local) ↗</a>');
    if (p.so) links.push('<a href="' + esc(p.so) + '" target="_blank" rel="noopener">Original problem PDF (online) ↗</a>');

    const sim = similar(p).map((s) => '<a href="#/p/' + s.i + '"><span>' + esc(App.shortTitle(s)) + '</span>' + App.diffBadge(s) + '</a>').join('');
    const answerable = !!p.a;
    const inputHint = p.af ? 'Integer 0–999' : 'e.g. 3/4, 2\\sqrt{3}, (1,2)';

    el.innerHTML = `
      <div class="problem-layout">
        <section>
          <div class="crumbs"><a href="#/papers/${esc(p.c)}">${esc(App.contestName(p.c))}</a> › <a href="#/paper/${esc(p.q)}">${p.y} ${esc(p.r)}</a> › Problem ${p.n}
            ${ctx && pos ? ' · <a href="' + esc(ctx.href || '#/browse') + '">' + esc(ctx.label || 'list') + '</a> ' + pos : ''}</div>
          <div class="problem-title"><h1>${esc(App.title(p))}</h1>${App.diffBadge(p, true)}</div>
          <div class="row" style="margin-bottom:14px">${App.topicChip(p.t)} ${tags} ${flags.join(' ')} <span class="spacer"></span>
            <button class="btn sm ghost" id="starBtn" title="Star (s)">${a.star ? '★ Starred' : '☆ Star'}</button></div>
          <div id="past">${pastHTML(a, seenBefore, true)}</div>
          <div class="card">
            ${hasBoth ? '<div class="view-tabs"><button class="btn sm on" data-view="orig">Original</button><button class="btn sm" data-view="text">Text (LaTeX)</button></div>' : ''}
            <div id="stmt">${App.statementHTML(p, 'orig')}</div>
            ${p.m && !p.x ? '<details style="margin-top:10px"><summary class="hint">Extracted text (for search; may contain glitches)</summary><div class="hint" style="margin-top:6px;white-space:pre-line">' + esc(p.p || '') + '</div></details>' : ''}
          </div>

          <div class="card" style="margin-top:14px">
            <div class="row"><h3 style="margin:0">Your answer</h3><span class="spacer"></span><span class="timer" id="ptimer" title="Time on this problem">0:00</span></div>
            <div class="answer-box" style="margin-top:10px">
              <input type="text" id="ansIn" placeholder="${esc(inputHint)}" autocomplete="off" ${answerable ? '' : 'disabled'}>
              <button class="btn primary" id="checkBtn" ${answerable ? '' : 'disabled'}>Check</button>
              <button class="btn" id="revealBtn">${answerable ? 'Show answer' : 'Show solution links'}</button>
            </div>
            ${answerable ? '' : '<p class="hint" style="margin-top:8px">No answer was extracted for this problem. Use the official solution links, then mark how you did.</p>'}
            <div id="feedback"></div>
            <div id="reveal"></div>
            <div class="row" style="margin-top:12px">
              <span class="hint">Mark it yourself:</span>
              <button class="btn sm" id="markC">✓ I solved it</button>
              <button class="btn sm" id="markW">✗ I missed it</button>
              <button class="btn sm" id="markR" title="Record that you saw the answer, without showing it here">? Mark as revealed</button>
              <span class="spacer"></span>
              <span id="attInfo" class="hint">${attInfo(a)}</span>
            </div>
          </div>

          ${p.db ? '<div id="bookCard"></div>' : ''}

          <div class="card" style="margin-top:14px">
            <div class="row"><h3 style="margin:0">Solutions</h3><span class="spacer"></span>
              ${p.s ? '<button class="btn sm" id="solBtn">Show worked solution' + '</button>' : ''}</div>
            <div id="sols" style="margin-top:10px">${p.s ? '<p class="hint">Hidden, so it doesn\'t spoil the problem.</p>' : '<p class="hint">No worked solution is bundled for this problem. Use the official links below.</p>'}</div>
            <div class="linklist" style="margin-top:10px">${links.join('')}</div>
          </div>

          <div class="row" style="margin-top:16px">
            ${prev ? '<a class="btn" href="#/p/' + prev + '">← Previous</a>' : ''}
            <span class="spacer"></span>
            <span class="kbd-help"><kbd>←</kbd>/<kbd>→</kbd> navigate · <kbd>s</kbd> star · <kbd>a</kbd> answer</span>
            <span class="spacer"></span>
            ${next ? '<a class="btn primary" href="#/p/' + next + '">Next →</a>' : ''}
          </div>
        </section>
        <aside class="side">
          <div class="card">
            <h3>About this problem</h3>
            <dl class="kv">
              <dt>Contest</dt><dd>${esc(App.CONTESTS[p.c] ? App.CONTESTS[p.c].full : p.c)}</dd>
              <dt>Round</dt><dd>${p.y} · ${esc(p.r)} · #${p.n}${paper.length ? ' of ' + paper.length : ''}</dd>
              <dt>Difficulty</dt><dd>${p.d} of 18, ${App.aimeEquiv(p.d)} (${p.db ? 'rated in <a href="#/book">Three Digits</a>' : '<a href="#/about">estimate</a>'})</dd>
              <dt>Topic</dt><dd>${esc(App.TOPICS[p.t])}</dd>
              ${p.k ? '<dt>Also as</dt><dd>' + p.k.map(esc).join(', ') + '</dd>' : ''}
            </dl>
          </div>
          <div class="card">
            <h3>Notes</h3>
            <textarea id="note" placeholder="Your notes: key idea, mistakes to avoid…">${esc(a.note || '')}</textarea>
          </div>
          ${App.HANDOUTS && (p.g || []).length ? '<div class="card"><h3>Handouts</h3><div class="linklist">' + p.g.map((g) => '<a href="#/handout/' + App.tagSlug(App.TAGS[g].name) + '">' + esc(App.TAGS[g].name) + '</a>').join('') + '</div></div>' : ''}
          ${sim ? '<div class="card"><h3>Similar problems</h3><div class="simlist">' + sim + '</div></div>' : ''}
          <div class="card">
            <h3>Same paper</h3>
            <div class="row" style="gap:4px">${paper.map((q) => '<a class="btn sm' + (q.i === p.i ? ' on' : '') + '" href="#/p/' + q.i + '" title="Difficulty ' + q.d + '">' + q.n + '</a>').join('')}</div>
          </div>
        </aside>
      </div>`;

    App.renderMath($('#stmt', el));
    if (hasBoth) {
      $$('[data-view]', el).forEach((b) => b.addEventListener('click', () => {
        $$('[data-view]', el).forEach((x) => x.classList.toggle('on', x === b));
        $('#stmt', el).innerHTML = App.statementHTML(p, b.dataset.view === 'text' ? 'text' : 'orig');
        App.renderMath($('#stmt', el));
      }));
    }
    // timer
    const t0 = Date.now();
    problemTimer = setInterval(() => {
      const t = $('#ptimer');
      if (!t) { clearInterval(problemTimer); return; }
      t.textContent = App.fmtTime((Date.now() - t0) / 1000);
    }, 1000);

    const fb = $('#feedback', el);
    const showAnswer = () => {
      const r = $('#reveal', el);
      let html = '<div class="answer-reveal"><div class="lab">Official answer</div><div class="val">';
      if (p.ai && !(p.af || /^-?\d+$/.test(p.a || ''))) html += App.imgTag(p.ai, 'stmt-img ans', 'Official answer') + (p.a ? '<div class="hint" style="margin-top:4px">Text: ' + App.answerHTML(p.a) + '</div>' : '');
      else if (p.a) html += App.answerHTML(p.a);
      else html += '<span class="muted">Not available. See the official solutions linked below.</span>';
      html += '</div>';
      if (p.ax) html += '<div class="hint" style="margin-top:6px">Sources disagree: the official solutions PDF reads <b>' + App.answerHTML(p.a2 || '?') + '</b>. Check the official solution.</div>';
      html += '</div>';
      r.innerHTML = html;
      App.renderMath(r);
    };
    let unjudged = '';                 // an answer the checker couldn't judge: logged when you mark it yourself
    const check = () => {
      const v = $('#ansIn', el).value;
      if (!v.trim()) return;
      unjudged = '';
      const res = App.checkAnswer(p, v);
      if (res.verdict === 'correct') {
        fb.innerHTML = '<div class="feedback ok"><b>Correct!</b> Nice work. Solved in ' + App.fmtTime((Date.now() - t0) / 1000) + '.</div>';
        App.record(p.i, 'c', { lastTime: Math.round((Date.now() - t0) / 1000) }, v);
        showAnswer();
      } else if (res.verdict === 'wrong') {
        fb.innerHTML = '<div class="feedback no"><b>Not quite.</b> Try again, or reveal the answer.</div>';
        App.record(p.i, 'w', null, v);
      } else {
        unjudged = v;
        fb.innerHTML = '<div class="feedback info">Couldn\'t verify automatically (answer formats differ). Compare with the official answer and mark yourself.</div>';
        showAnswer();
      }
      refreshAtt();
    };
    const refreshAtt = () => {
      $('#attInfo', el).textContent = attInfo(App.att(p.i));
      $('#past', el).innerHTML = pastHTML(App.att(p.i), seenBefore, true);
    };
    // "Clear result" in the banner: forget solved / missed / revealed for this problem, keep its star and note
    $('#past', el).addEventListener('click', (e) => {
      const b = e.target.closest('[data-clear]');
      if (!b) return;
      const step = b.dataset.clear;
      if (step === 'no') { refreshAtt(); return; }
      if (step === 'ask') {
        b.parentNode.innerHTML = '<span>Forget your results here?</span><button class="btn sm bad" data-clear="yes">Clear</button><button class="btn sm" data-clear="no">Cancel</button>';
        $('#past [data-clear="no"]', el).focus();
        return;
      }
      const note = $('#note', el).value;
      if (note !== ((App.att(p.i) || {}).note || '')) App.setNote(p.i, note);   // typed a moment ago, not saved yet
      App.clearResult(p.i);
      App.toast('Result cleared');
      V.problem(el, p.i);
    });
    if (answerable) {
      $('#checkBtn', el).addEventListener('click', check);
      $('#ansIn', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); });
    }
    // the answer was revealed, by "Show answer" or by the book's solution: logged unless you have solved it
    const revealed = () => {
      const cur = App.att(p.i);
      if (!cur || cur.s !== 'c') App.record(p.i, 'r');
      refreshAtt();
    };
    $('#revealBtn', el).addEventListener('click', () => { showAnswer(); revealed(); });
    $('#markC', el).addEventListener('click', () => { App.record(p.i, 'c', null, unjudged); unjudged = ''; refreshAtt(); App.toast('Marked as solved'); });
    $('#markW', el).addEventListener('click', () => {
      const cur = App.att(p.i);
      if (cur && cur.s === 'c') { cur.s = 'w'; cur.t = Date.now(); App.addHist(cur, 'w', unjudged); App.save(); } else App.record(p.i, 'w', null, unjudged);
      unjudged = '';
      refreshAtt();
      App.toast('Marked as missed. It will show up under "Missed / revealed".');
    });
    $('#markR', el).addEventListener('click', () => { App.markRevealed(p.i); unjudged = ''; refreshAtt(); App.toast('Marked as revealed'); });
    $('#starBtn', el).addEventListener('click', () => {
      const on = !(App.att(p.i) && App.att(p.i).star);
      App.setStar(p.i, on);
      $('#starBtn', el).textContent = on ? '★ Starred' : '☆ Star';
    });
    let nt;
    $('#note', el).addEventListener('input', (e) => { clearTimeout(nt); nt = setTimeout(() => App.setNote(p.i, e.target.value), 400); });
    // looking at a worked solution counts as a reveal, unless a result is already recorded
    const gaveUp = () => {
      const cur = App.att(p.i);
      if (!cur || !cur.s || cur.s === 'v') { App.record(p.i, 'r'); refreshAtt(); }
    };
    if ($('#bookCard', el)) App.bookCard($('#bookCard', el), p, revealed);
    if (p.s) {
      $('#solBtn', el).addEventListener('click', async () => {
        const box = $('#sols', el);
        box.innerHTML = '<p class="hint">Loading…</p>';
        const sols = await App.loadSolutions(p.c);
        const s = sols[p.i];
        if (!s) { box.innerHTML = '<p class="hint">Solution file not found.</p>'; return; }
        box.innerHTML = '<p class="hint">Source: ' + esc(s.src) + '</p>' + s.list.map((t, k) =>
          '<div class="solution">' + (s.list.length > 1 ? '<b style="font-family:var(--sans)">Solution ' + (k + 1) + '</b>\n' : '') + App.prepLatex(t, p.w) + '</div>').join('');
        App.renderMath(box);
        gaveUp();
      });
    }
    // keyboard
    App.keys = (e) => {
      if (e.target.matches('input, textarea, select')) return;
      if (e.key === 'ArrowRight' && next) App.navigate('/p/' + next);
      else if (e.key === 'ArrowLeft' && prev) App.navigate('/p/' + prev);
      else if (e.key === 's') $('#starBtn').click();
      else if (e.key === 'a' && answerable) { e.preventDefault(); $('#ansIn').focus(); }
    };
  };
  // ---- your record with a problem: the banner under the title
  function day(t) {
    const d = new Date(t), now = new Date();
    const key = (x) => x.getFullYear() * 10000 + x.getMonth() * 100 + x.getDate();
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (key(d) === key(now)) return 'today';
    if (key(d) === key(y)) return 'yesterday';
    const o = { day: 'numeric', month: 'short' };
    if (d.getFullYear() !== now.getFullYear()) o.year = 'numeric';
    return d.toLocaleDateString(undefined, o);
  }
  const plural = (k, word) => k + ' ' + word + (k === 1 ? '' : 's');
  function pastHTML(a, seenBefore, canClear) {
    const h = a && Array.isArray(a.h) ? a.h : [];
    const s = a && a.s;
    const count = (code, list) => (list || h).filter((e) => e[1] === code).length;
    const lastOf = (code) => { for (let k = h.length - 1; k >= 0; k--) if (h[k][1] === code) return h[k][0]; return 0; };
    let cls, icon, head;
    const bits = [];
    if (s === 'c') {
      cls = 'good'; icon = '✓'; head = 'You solved this';
      const k = h.findIndex((e) => e[1] === 'c');
      const when = a.solvedAt || (k >= 0 ? h[k][0] : 0);
      if (when) bits.push(day(when));
      if (k === 0) bits.push('right on the first try');
      else if (k > 0) {
        const wr = count('w', h.slice(0, k)), rv = count('r', h.slice(0, k));
        bits.push(wr ? 'after ' + plural(wr, 'wrong answer') : rv ? 'after looking at the answer' : '');
      } else if (a.n > 0) bits.push(plural(a.n, 'check'));
      if (k >= 0 && count('c', h.slice(k + 1))) bits.push('solved again ' + day(lastOf('c')));
    } else if (s === 'w') {
      cls = 'bad'; icon = '✗'; head = 'You got this wrong';
      const wr = count('w') || a.n || 0;
      if (lastOf('w')) bits.push('last tried ' + day(lastOf('w')));
      if (wr) bits.push(plural(wr, 'wrong answer'));
      bits.push(count('c') ? 'marked as missed after solving it' : 'not solved yet');
      if (lastOf('r') > lastOf('w')) bits.push('then looked at the answer');
    } else if (s === 'r') {
      cls = 'warn'; icon = '?'; head = count('c') ? 'You marked this as revealed' : 'You looked at the answer without solving it';
      const when = a.rv || (h.find((e) => e[1] === 'r') || [0])[0];       // when you marked it, or first looked
      if (when) bits.push(day(when));
      if (count('c')) bits.push('solved it before that');
    } else if (seenBefore) {
      cls = 'plain'; icon = '·'; head = "You opened this before but didn't answer it";
      bits.push('first opened ' + day(a.first));
    } else {
      cls = 'plain'; icon = '★'; head = 'New to you';
      bits.push("you haven't tried this one before");
    }
    const meta = bits.filter(Boolean).join(' · ');
    const label = { c: 'Right', w: 'Wrong', r: 'Answer revealed' };
    const counted = App.countedHist(a), shown = counted.slice(-8);
    const steps = counted.length > 1 ? '<div class="past-steps">' + (counted.length > shown.length ? '<span class="muted">' + (counted.length - shown.length) + ' earlier ·</span>' : '') +
      shown.map((e) => '<span class="past-step ps-' + e[1] + '" title="' + label[e[1]] + (e[2] ? ': ' + esc(e[2]) : '') + ' · ' + esc(new Date(e[0]).toLocaleString()) + '">' +
        { c: '✓', w: '✗', r: '?' }[e[1]] + ' ' + esc(day(e[0])) + '</span>').join('') + '</div>' : '';
    return '<div class="past past-' + cls + '"><span class="past-icon" aria-hidden="true">' + icon + '</span>' +
      '<div class="past-main"><div><b>' + head + '</b>' + (meta ? '<span class="past-meta"> · ' + esc(meta) + '</span>' : '') + '</div>' + steps + '</div>' +
      (canClear && s && s !== 'v' ? '<div class="past-clear"><button class="btn sm" data-clear="ask">Clear result</button></div>' : '') + '</div>';
  }
  V.pastHTML = pastHTML;

  function attInfo(a) {
    if (!a || !a.s || a.s === 'v') return 'Not attempted yet';
    const st = { c: 'Solved', w: 'Missed', r: 'Answer revealed' }[a.s] || '';
    return st + (a.n ? ' · ' + a.n + ' check' + (a.n > 1 ? 's' : '') : '');
  }
  function similar(p) {
    const g = new Set(p.g || []);
    const scored = [];
    for (const q of App.P) {
      if ((App.plan && App.plan.reserved(q)) || q.i === p.i || q.t !== p.t || !visible(q) || Math.abs(q.d - p.d) > 2) continue;
      const shared = (q.g || []).filter((x) => g.has(x)).length;
      if (!shared) continue;
      scored.push([shared * 2 - Math.abs(q.d - p.d) / 3 + Math.random() * 0.8 - (App.att(q.i) && App.att(q.i).s === 'c' ? 2 : 0), q]);
    }
    return scored.sort((a, b) => b[0] - a[0]).slice(0, 6).map((x) => x[1]);
  }

  // ================================================================ TOPICS
  V.topics = function (el) {
    const P = App.P.filter(visible);
    const html = Object.keys(App.TOPICS).map((t) => {
      const inT = P.filter((p) => p.t === t);
      const hist = new Array(App.DMAX).fill(0);
      inT.forEach((p) => { hist[p.d - 1]++; });
      const mx = Math.max(1, ...hist);
      const subs = App.TAGS.map((g, i) => ({ g, i })).filter(({ g }) => g.topic === t).map(({ g, i }) => {
        const n = P.filter((p) => (p.g || []).includes(i)).length;
        const nameLink = App.HANDOUTS
          ? '<a href="#/handout/' + App.tagSlug(g.name) + '" title="Open the handout">' + esc(g.name) + '</a>'
          : '<a href="#/browse?g=' + i + '" title="Browse these problems">' + esc(g.name) + '</a>';
        return '<div class="sub-row">' + nameLink +
          '<a class="n" href="#/browse?g=' + i + '" title="Browse these problems">' + n.toLocaleString() + '</a></div>';
      }).join('');
      const solved = inT.filter((p) => App.att(p.i) && App.att(p.i).s === 'c').length;
      return '<div class="card topic-card topic-' + t + '"><h2><span class="dot"></span>' + esc(App.TOPICS[t]) + '</h2>' +
        '<div class="row"><a class="btn sm primary" href="#/browse?t=' + t + '">All ' + inT.length.toLocaleString() + ' problems</a>' +
        '<a class="btn sm" href="#/practice?t=' + t + '">Practise</a><span class="muted" style="font-size:13px">' + solved + ' solved</span></div>' +
        '<div class="mini-bars" title="Problems by difficulty 1–18">' + hist.map((h, i) => '<span title="' + (i + 1) + ': ' + h + '" style="height:' + (100 * h / mx).toFixed(0) + '%"></span>').join('') + '</div>' +
        '<div class="hint" style="display:flex;justify-content:space-between"><span>easier</span><span>harder</span></div>' +
        '<div class="sub-list" style="margin-top:10px">' + subs + '</div></div>';
    }).join('');
    el.innerHTML = '<div class="page-head"><div><h1>Topics</h1><p>Five main areas, each split into sub-topics. ' +
      (App.HANDOUTS ? 'Click a sub-topic for its handout, or its count to browse the problems.' : 'Click a sub-topic to browse its problems.') + '</p></div>' +
      (App.HANDOUTS ? '<a class="btn" href="#/handouts">All handouts</a>' : '') + '</div>' +
      '<div class="grid grid-3">' + html + '</div>' +
      '<p class="hint" style="margin-top:16px">Every problem’s topic and sub-topics were reviewed by hand (starting from the round name and a text classifier). A few garbled or image-only problems may still be misfiled.</p>';
  };

  // ================================================================ PAPERS
  V.papers = function (el, contest) {
    const keys = App.CONTEST_KEYS;
    const c = contest && App.CONTESTS[contest] ? contest : keys[0];
    const papers = [];
    App.byPaper.forEach((list, q) => { if (list[0].c === c) papers.push({ q, list }); });
    const byYear = {};
    papers.forEach((pp) => { (byYear[pp.list[0].y] = byYear[pp.list[0].y] || []).push(pp); });
    const years = Object.keys(byYear).sort((a, b) => b - a);
    const rows = years.map((y) => {
      const chips = byYear[y].sort((a, b) => a.list[0].r.localeCompare(b.list[0].r)).map(({ q, list }) => {
        const done = list.filter((p) => App.att(p.i) && App.att(p.i).s === 'c').length;
        return '<a class="paper-chip' + (done === list.length ? ' done' : '') + '" href="#/paper/' + q + '">' + esc(list[0].r) +
          ' <span class="prog">' + done + '/' + list.length + '</span></a>';
      }).join('');
      return '<div class="year-row"><div class="yr">' + y + '</div><div>' + chips + '</div></div>';
    }).join('');
    el.innerHTML = '<div class="page-head"><div><h1>Past papers</h1><p>Every round, in its original order. Open one to read it or sit it as a timed test.</p></div></div>' +
      '<div class="tabs">' + keys.map((k) => '<a href="#/papers/' + k + '" class="' + (k === c ? 'on' : '') + '">' + esc(App.contestName(k)) + '</a>').join('') + '</div>' +
      '<div class="card"><h2 style="margin-bottom:4px">' + esc(App.CONTESTS[c].full) + '</h2><p class="muted">' + esc(App.CONTESTS[c].blurb) + '</p>' + rows + '</div>';
  };

  V.paper = function (el, q) {
    const list = App.byPaper.get(q);
    if (!list) { el.innerHTML = '<div class="card empty">Paper not found.</div>'; return; }
    const p0 = list[0];
    App.setListContext(list.map((p) => p.i), p0.y + ' ' + p0.r, '#/paper/' + q);
    const answered = list.filter((p) => p.a).length;
    const avg = list.reduce((s, p) => s + p.d, 0) / list.length;
    const sugMin = p0.c === 'AIME' ? 180 : Math.max(10, Math.round(list.length * (p0.r.match(/guts/i) ? 2.5 : 6)));
    el.innerHTML = `
      <div class="crumbs"><a href="#/papers/${esc(p0.c)}">${esc(App.contestName(p0.c))}</a> › ${p0.y}</div>
      <div class="page-head"><div><h1>${esc(App.contestName(p0.c))} ${p0.y} · ${esc(p0.r)}</h1>
        <p>${list.length} problems · ${answered} with official answers · average difficulty ${avg.toFixed(1)}</p></div>
        <div class="row"><label class="field" style="width:120px"><span>Minutes</span><input type="number" id="mins" min="5" max="400" value="${sugMin}"></label>
        <button class="btn${p0.c === 'AIME' ? '' : ' primary'} lg" id="takeBtn" style="align-self:flex-end">Take as timed test</button>
        ${p0.c === 'AIME' && list.length === 15 ? '<button class="btn primary lg" id="takeTwo" style="align-self:flex-end" title="The AIME format from 2027: the 8 odd-numbered problems, a break, then the 7 even-numbered ones, each with half the time">Take in two parts (new format)</button>' : ''}</div></div>
      <div class="plist">${list.map((p) => card(p, true)).join('')}</div>`;
    App.renderMath($('.plist', el));
    const take = (twoParts) => {
      const mins = Math.max(5, +$('#mins', el).value || sugMin);
      App.tests.create({ kind: 'paper', title: App.contestName(p0.c) + ' ' + p0.y + ' ' + p0.r, ids: list.map((p) => p.i), minutes: mins, aimeFormat: p0.c === 'AIME', twoParts });
    };
    $('#takeBtn', el).addEventListener('click', () => take(false));
    if ($('#takeTwo', el)) $('#takeTwo', el).addEventListener('click', () => take(true));
  };

  // ================================================================ ABOUT
  V.about = function (el) {
    const m = App.data.meta;
    const counts = App.CONTEST_KEYS.map((k) => '<tr><td>' + esc(App.CONTESTS[k].full) + '</td><td class="num">' + App.CONTESTS[k].years.join('–') +
      '</td><td class="num">' + App.CONTESTS[k].papers + '</td><td class="num">' + App.CONTESTS[k].count.toLocaleString() + '</td></tr>').join('');
    const withAns = App.P.filter((p) => p.a).length;
    el.innerHTML = `<div class="prose">
      <h1>About this archive</h1>
      <p>A study site for AIME preparation. It brings together past problems from the AIME and from similar short-answer competitions, sorted by topic and placed on one difficulty scale. It runs in your browser, and your progress is saved there (localStorage). Where you are signed in, it is also kept on the server for your account.</p>
      <table class="tbl"><thead><tr><th>Contest</th><th class="num">Years</th><th class="num">Papers</th><th class="num">Problems</th></tr></thead><tbody>${counts}</tbody></table>
      <p class="hint">${App.P.length.toLocaleString()} problems in total, ${withAns.toLocaleString()} with an official answer. Built ${esc(m.built)}.</p>
      <h2>Where the problems come from</h2>
      <ul>
        <li><b>AIME (1983–2026)</b>: statements, answers and community solutions from public mirrors of the AoPS Wiki (HuggingFace datasets), cross-checked between sources. Each problem links to its AoPS Wiki page, which also shows any diagram.</li>
        <li><b>HMMT, PUMaC, CMIMC, BMT, SMT, Math Prize for Girls</b>: the official problem and solution PDFs from each tournament's public archive. Each problem is cut out of the PDF as an image, so you see exactly what contestants saw. Answers are read from the official solutions. ${m.omni_matches.toLocaleString()} HMMT problems also come with clean LaTeX text and a worked solution from the Omni-MATH dataset.</li>
        <li><b>HK IMO Preliminary Selection Contest (2002–2025)</b>: papers and answer keys from a public archive of the official papers (bilingual).</li>
        <li><b><a href="#/book">Three Digits</a></b>, second edition: the lessons, hints and book solutions for every AIME problem, converted from the book's LaTeX source. For 2026 AIME II #1 and #10 the book's PDF words the question differently; the text here follows this archive.</li>
        <li>Proof-based rounds (power rounds, HMIC, PUMaC individual finals, CMIMC TCS, the Math Prize Olympiad) and non-math events are excluded. Proof and estimation questions inside other rounds are tagged and hidden by default.</li>
      </ul>
      <h2>How topics are assigned</h2>
      <p>If a round covers a single subject (e.g. "HMMT Geometry" or "PUMaC Number Theory A"), that is the problem's topic. For mixed rounds (AIME, guts, team, general, HK) a text classifier picks the topic. It was trained on the single-subject rounds plus the labelled Omni-MATH set (${m.classifier.train_size.toLocaleString()} examples, about ${(m.classifier.cv_accuracy * 100).toFixed(0)}% cross-validated accuracy). For two-subject rounds such as "Algebra & Number Theory", the classifier only chooses between those two. After that, every problem's topic and 1–3 sub-topics were checked by hand. A problem can be filed under its true subject even when the round says otherwise (e.g. a number theory problem in an algebra test), and sub-topics may come from another subject (a probability problem set on a grid gets both tags).</p>
      <h2>How difficulty is rated</h2>
      <p>The scale comes from the book <a href="#/book">Three Digits</a>. A problem rated 1 to 15 would fit at that number on a modern AIME (2015–2026), and 16 to 18 are olympiad problems. The badges show it as the book does: one dot for 1–3, up to five dots for 13–15, and a star for olympiad problems. A problem's original number can mislead, because older AIMEs were easier at the end: #13–15 from the 1980s and 1990s are on average like a modern #8–10.</p>
      <p>${App.P.filter((p) => p.db).length.toLocaleString()} ratings are the book's own: every AIME problem, and ${App.P.filter((p) => p.db && p.c !== 'AIME').length} from HMMT, PUMaC and SMT. The rest are estimates from where the problem sits in its round and how hard that round is, fitted to the book's ratings and to a sample of about 500 problems that Claude read and rated, blended with Claude's own rating of each problem. On problems the book rates, more than 9 out of 10 estimates come within 2 of its rating; for contests the book doesn't cover they are less certain. Each problem page says which kind it has.</p>
      <h2>Caveats</h2>
      <ul>
        <li>Problem boundaries in PDFs were found automatically. A few problems may be clipped or carry a stray header. The original PDF is always linked.</li>
        <li>Answers taken from PDFs can lose formatting (fractions, radicals). Then the original answer image is shown, and you can always mark your result yourself.</li>
        <li>Problems remain the property of their respective competitions (MAA, HMMT, PUMaC, CMIMC, BMT, SMT, Advantage Testing Foundation, HKAGE/EDB). This archive is for personal study.</li>
      </ul>
      <h2>Keyboard shortcuts</h2>
      <p><kbd>←</kbd>/<kbd>→</kbd> previous/next problem in the current list · <kbd>a</kbd> focus answer box · <kbd>s</kbd> star · <kbd>g</kbd> then <kbd>r</kbd> random problem at your level. In Practice: <kbd>Enter</kbd> checks your answer, then <kbd>Enter</kbd> or <kbd>n</kbd> moves to the next problem.</p>
      <h2>Your data</h2>
      <p>${esc(App.sync ? App.sync.text() : 'Saved in this browser only.')} Use <a href="#/progress">Progress → Export</a> to back it up or move it to another computer.</p>
      <p>Everyone signed in here can see your username, results and test scores on the <a href="#/leaderboard">leaderboard</a> and your profile. Your notes, stars and typed answers stay private.</p>
    </div>`;
  };
})();
