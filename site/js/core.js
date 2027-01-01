/* core.js: data access, persistent store, answer checking, rendering helpers, filtering */
(function () {
  'use strict';
  const App = (window.App = {});
  // HOSTED: served as a claude.ai artifact (data fetched as JSON, images packed, no local PDFs)
  App.HOSTED = !!window.PREP_HOSTED;
  // LOCAL_PDFS: the downloaded PDFs (../data/raw) are reachable only when the page is opened as a file
  // from a full checkout. On a web server (Vercel, a local http server of site/) those links would 404.
  App.LOCAL_PDFS = !App.HOSTED && location.protocol === 'file:';
  // HANDOUTS: show the sub-topic handouts (nav link, pages, links). Set to true to bring them back;
  // build_hosted.py reads this line and leaves the handout data out of the hosted copy when false.
  App.HANDOUTS = false;

  // ------------------------------------------------------------ indexing
  // The data arrives either synchronously (local: data/problems.js) or via fetch (hosted),
  // so everything that needs it is set up in setData().
  let D = null;
  let P = [];
  const byId = new Map();
  const byPaper = new Map();
  const imgPack = new Map();
  App.setData = function (data) {
    D = data;
    App.data = D;
    P = D.problems;
    P.forEach((p, idx) => {
      p._idx = idx;
      byId.set(p.i, p);
      if (!byPaper.has(p.q)) byPaper.set(p.q, []);
      byPaper.get(p.q).push(p);
      if (p.mp != null) {
        if (p.m) imgPack.set(p.m, p.mp);
        if (p.ai) imgPack.set(p.ai, p.mp);
        (p.fg || []).forEach((f) => imgPack.set(f, p.mp));
      }
    });
    byPaper.forEach((list) => list.sort((a, b) => a.n - b.n));
    App.P = P;
    App.TAGS = D.tags;
    App.TOPICS = D.topics;
    App.CONTESTS = D.contests;
    App.CONTEST_KEYS = Object.keys(D.contests);
    const roundsPer = {};
    P.forEach((p) => { (roundsPer[p.c] = roundsPer[p.c] || new Set()).add(p.r); });
    App.singleRound = (c) => c !== 'AIME' && roundsPer[c] && roundsPer[c].size === 1;
  };
  App.byId = byId;
  App.byPaper = byPaper;

  // Difficulty is the scale of the book Three Digits: 1-15 = the place a problem would have on a modern AIME
  // (2015-2026), 16-18 = olympiad problems. p.db marks the book's own ratings; the others are estimates.
  App.DMAX = 18;
  App.AIME_CURVE = [1.8, 2.3, 3.2, 3.8, 5.0, 5.3, 6.0, 6.8, 7.4, 8.4, 9.1, 9.6, 10.9, 11.5, 12.9];   // mean rating of #1 ... #15, 2015-2026
  App.BANDS = [
    { lo: 1, hi: 3, key: 1, name: 'AIME #1–3', desc: 'Most qualifiers solve these' },
    { lo: 4, hi: 6, key: 2, name: 'AIME #4–6', desc: 'The median qualifier gets most' },
    { lo: 7, hi: 9, key: 3, name: 'AIME #7–9', desc: 'The step from a 6 to a 10' },
    { lo: 10, hi: 12, key: 4, name: 'AIME #10–12', desc: 'The step from a 10 to a 13' },
    { lo: 13, hi: 15, key: 5, name: 'AIME #13–15', desc: 'The hardest AIME problems' },
    { lo: 16, hi: 18, key: 6, name: 'Olympiad', desc: 'USAJMO and USAMO level' },
  ];
  App.band = (d) => App.BANDS.find((b) => Math.round(d) <= b.hi) || App.BANDS[5];
  App.aimeEquiv = (d) => (Math.round(d) > 15 ? 'olympiad level' : 'like a modern AIME #' + Math.max(1, Math.round(d)));
  App.fmtLevel = (v) => String(Math.round(v * 10) / 10);

  // Levels and ranges saved before December 2026 are on the old 1-10 scale
  const OLD = [[1, 1], [2.5, 1], [3, 2], [4.5, 8], [5.5, 12], [6.5, 15], [10, 18]];
  const convert = (d) => {
    d = Math.min(10, d);
    const k = Math.max(1, OLD.findIndex((q) => d <= q[0]));
    const [x0, y0] = OLD[k - 1], [x1, y1] = OLD[k];
    return Math.round(Math.min(18, Math.max(1, y0 + (y1 - y0) * (d - x0) / (x1 - x0))));
  };
  App.upgradeScale = function (o) {
    if (o.scale === 18) return o;
    [o, o.practice, o.opts].forEach((q) => {
      if (q) ['level', 'level0', 'd0', 'd1'].forEach((k) => { if (typeof q[k] === 'number') q[k] = convert(q[k]); });
    });
    if (o.mock && o.mock.curve) o.mock.curve = { '-0.75': -2, 0.5: 1.5, 1: 3 }[o.mock.curve] || 0;
    o.scale = 18;
    return o;
  };

  // ------------------------------------------------------------ store
  const KEY = 'aimeprep.v1';
  function emptyState() {
    return { attempts: {}, tests: [], settings: { hideProof: true, hideEst: true, theme: 'system', scale: 18 }, deleted: { tests: {}, attempts: {} }, chapters: {} };
  }
  let state;
  try {
    state = Object.assign(emptyState(), JSON.parse(localStorage.getItem(KEY) || '{}'));
  } catch (e) {
    state = emptyState();
  }
  delete state.activity;      // a separate count per day, before the calendar was made from the History entries
  state.settings = Object.assign(emptyState().settings, App.upgradeScale(state.settings || {}));
  let saveTimer = null;
  App.state = state;
  App.saveLocal = function () {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* blocked or full: account sync may still hold it */ }
  };
  App.save = function () {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(App.saveLocal, 120);
    if (App.sync && App.sync.schedule) App.sync.schedule();
  };
  // the local calendar day, '2026-01-31'
  App.dayKey = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  App.today = () => App.dayKey(new Date());
  App.att = (id) => state.attempts[id];

  // Each attempt keeps a log of results, h = [[time, 'c' | 'w' | 'r', answer?], ...] oldest first, for the
  // History page and so a problem page can say "wrong twice, then solved". Views are not logged.
  const HIST_MAX = 200;
  const RANK = { v: 0, r: 1, w: 2, c: 3 };
  App.addHist = function (a, code, ans) {
    const h = Array.isArray(a.h) ? a.h : [];
    const last = h[h.length - 1];
    // revealing again soon after (answer button, then the worked solution) is the same give-up
    if (code === 'r' && last && last[1] === 'r' && Date.now() - last[0] < 3600e3) return;
    ans = String(ans == null ? '' : ans).trim().slice(0, 80);
    h.push(ans ? [Date.now(), code, ans] : [Date.now(), code]);
    a.h = h.slice(-HIST_MAX);
  };
  // The log as it is shown and counted: looking at a problem's answer counts once, the first time. The log itself
  // keeps every reveal, because the merge rules below go by their times. Clearing the result starts over.
  App.countedHist = function (a) {
    const h = a && Array.isArray(a.h) ? a.h : [];
    const first = h.findIndex((e) => e[1] === 'r');
    return h.filter((e, k) => e[1] !== 'r' || k === first);
  };
  App.mergeHist = function (x, y) {
    const seen = new Map();
    for (const e of [...(x || []), ...(y || [])]) {
      if (!Array.isArray(e)) continue;
      const same = seen.get(e[0] + e[1]);
      if (!same || e.length > same.length) seen.set(e[0] + e[1], e);     // keep the copy that has the answer
    }
    return [...seen.values()].sort((p, q) => p[0] - q[0]).slice(-HIST_MAX);
  };
  // "Mark as revealed" stores its time as rv. Unlike opening the answer, it replaces solved / missed,
  // until a right or wrong answer is logged after it. Same rules as the server (lib/progress.js).
  const lastJudged = (h) => (h || []).reduce((t, e) => (e[1] === 'r' ? t : Math.max(t, e[0])), 0);
  // The star and the note each carry the time they were last changed (starAt, noteAt), and the later change
  // wins. Without it a removed star or an erased note looks like a missing field, and an old copy fills it back in.
  function laterField(out, mine, v, key, at) {
    if ((mine[at] || 0) === (v[at] || 0)) return;
    const from = (mine[at] || 0) > (v[at] || 0) ? mine : v;
    out[at] = from[at];
    if (from[key]) out[key] = from[key]; else delete out[key];
  }
  // Combine two copies of one attempt (this browser's and another device's). Same rules as the
  // server (lib/progress.js): the newer copy's fields win, except that opening a problem never hides a
  // result recorded elsewhere, the more recent result decides solved / missed, and the counts, first
  // dates and result logs are combined. The star and note go by their own times (laterField).
  App.mergeAttempt = function (mine, v) {
    if (!mine) return v;
    if (!v) return mine;
    const newer = (v.t || 0) > (mine.t || 0) ? v : mine;
    const out = Object.assign({}, newer === v ? mine : v, newer);
    const rm = RANK[mine.s] || 0, rv = RANK[v.s] || 0;
    const lastOf = (a) => (a.h && a.h.length ? a.h[a.h.length - 1][0] : 0);
    if (!rm || !rv) out.s = rm >= rv ? mine.s : v.s;
    else {
      const lm = lastOf(mine), lv = lastOf(v);
      const later = lm && lv && lm !== lv ? (lm > lv ? mine : v) : newer, other = later === mine ? v : mine;
      out.s = later.s === 'r' && other.s !== 'r' ? other.s : later.s;   // as in record(): a reveal never replaces solved / missed
    }
    const minPos = (x, y) => (x && y ? Math.min(x, y) : x || y || 0);
    if (mine.n || v.n) out.n = Math.max(mine.n || 0, v.n || 0);
    if (mine.first || v.first) out.first = minPos(mine.first, v.first);
    if (mine.solvedAt || v.solvedAt) out.solvedAt = minPos(mine.solvedAt, v.solvedAt);
    if (mine.h || v.h) out.h = App.mergeHist(mine.h, v.h);
    if (mine.rv || v.rv) out.rv = Math.max(mine.rv || 0, v.rv || 0);
    if (out.rv > lastJudged(out.h)) out.s = 'r';
    laterField(out, mine, v, 'star', 'starAt');
    laterField(out, mine, v, 'note', 'noteAt');
    return out;
  };

  // Deletions are remembered as state.deleted = { tests: {id: time}, attempts: {id: time} }, because every
  // sync merges copies: without this, another device's old copy would bring a deleted test or a cleared
  // result back. Same rules as the server (lib/progress.js).
  App.deletions = function () {
    const d = state.deleted && typeof state.deleted === 'object' ? state.deleted : (state.deleted = {});
    if (!d.tests) d.tests = {};
    if (!d.attempts) d.attempts = {};
    return d;
  };
  // an attempt without the results logged up to `time`; its star, note and first-opened date stay
  App.scrubAttempt = function (a, time) {
    if (!a || !time) return a;
    const old = Array.isArray(a.h) ? a.h : [];
    const h = old.filter((e) => e[0] > time);
    if (h.length ? h.length === old.length : (!a.s || a.s === 'v') && !a.n && !a.solvedAt && !old.length) return a;
    const out = Object.assign({}, a, { s: 'v' });
    delete out.h; delete out.n; delete out.solvedAt; delete out.lastTime;
    if (!(out.rv > time)) delete out.rv;
    if (h.length) {
      const solve = h.find((e) => e[1] === 'c');
      const n = h.filter((e) => e[1] !== 'r').length;
      out.h = h;
      out.s = solve ? 'c' : n ? 'w' : 'r';
      if (n) out.n = n;
      if (solve) out.solvedAt = solve[0];
      if (out.rv > lastJudged(h)) out.s = 'r';
    }
    return out;
  };
  // take in another copy's deletions and apply them all here; returns true if anything changed
  App.mergeDeleted = function (other) {
    const d = App.deletions();
    let changed = false;
    for (const kind of ['tests', 'attempts']) {
      for (const [id, time] of Object.entries((other && other[kind]) || {})) {
        if (!(d[kind][id] >= time)) { d[kind][id] = time; changed = true; }
      }
    }
    if (state.tests.some((t) => d.tests[t.id])) { state.tests = state.tests.filter((t) => !d.tests[t.id]); changed = true; }
    for (const [id, time] of Object.entries(d.attempts)) {
      const a = App.scrubAttempt(state.attempts[id], time);
      if (a !== state.attempts[id]) { state.attempts[id] = a; changed = true; }
    }
    return changed;
  };
  App.deleteTest = function (id) {
    App.mergeDeleted({ tests: { [id]: Date.now() } });
    App.save();
  };
  App.clearResult = function (id) {
    const h = (state.attempts[id] && state.attempts[id].h) || [];
    // a result logged by a device whose clock runs ahead must go too
    App.mergeDeleted({ attempts: { [id]: Math.max(Date.now(), ...h.map((e) => e[0])) } });
    App.save();
  };

  App.record = function (id, status, extra, ans) {
    // status: c = correct, w = wrong, r = revealed (gave up), v = viewed; ans: what was typed, for the History page
    const a = state.attempts[id] || { n: 0, first: Date.now() };
    if (status === 'c' || status === 'w') {
      a.n = (a.n || 0) + 1;
      if (a.s !== 'c' || status === 'c') a.s = status;
      if (status === 'c' && !a.solvedAt) a.solvedAt = Date.now();
      App.addHist(a, status, ans);
    } else if (!a.s || RANK[status] > RANK[a.s]) {
      a.s = status;
    }
    if (status === 'r') App.addHist(a, 'r');
    a.t = Date.now();
    Object.assign(a, extra || {});
    if (status === 'c' && App.plan) App.plan.solved(id);
    state.attempts[id] = a;
    App.save();
    return a;
  };
  App.markRevealed = function (id) {
    const a = App.record(id, 'r');
    a.s = 'r';
    a.rv = a.h[a.h.length - 1][0];
    return a;
  };
  App.setStar = function (id, on) {
    const a = state.attempts[id] || { n: 0, first: Date.now(), s: 'v' };
    if (on) a.star = 1; else delete a.star;
    a.starAt = Math.max(Date.now(), (a.starAt || 0) + 1);
    state.attempts[id] = a;
    App.save();
  };
  App.setNote = function (id, note) {
    const a = state.attempts[id] || { n: 0, first: Date.now(), s: 'v' };
    note = String(note || '').slice(0, 2000);
    if (note === (a.note || '')) return;
    if (note) a.note = note; else delete a.note;
    a.noteAt = Math.max(Date.now(), (a.noteAt || 0) + 1);
    state.attempts[id] = a;
    App.save();
  };

  // Book chapters ticked off in the contents: state.chapters = { chapter: time ticked, or minus the time unticked }.
  // The unticking is kept so that the later of two devices' changes wins. Same rule as the server (lib/progress.js).
  App.chapterDone = (n) => (state.chapters || {})[n] > 0;
  App.setChapterDone = function (n, on) {
    const c = state.chapters || (state.chapters = {});
    const t = Math.max(Date.now(), Math.abs(c[n] || 0) + 1);
    c[n] = on ? t : -t;
    App.save();
  };
  // take in another copy's ticks; returns true if anything changed
  App.mergeChapters = function (other) {
    const c = state.chapters || (state.chapters = {});
    let changed = false;
    for (const [n, t] of Object.entries(other || {})) {
      if (Math.abs(t) > Math.abs(c[n] || 0)) { c[n] = t; changed = true; }
    }
    return changed;
  };

  // ------------------------------------------------------------ helpers
  App.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  App.$ = (sel, root) => (root || document).querySelector(sel);
  App.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  App.shuffle = function (arr, seed) {
    const a = arr.slice();
    let s = seed == null ? Math.random() * 1e9 : seed;
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor((seed == null ? Math.random() : rnd()) * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  App.toast = function (msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(App._toastT);
    App._toastT = setTimeout(() => t.classList.remove('show'), 2200);
  };
  App.fmtTime = function (sec) {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  };
  App.contestName = (c) => (D.contests[c] ? D.contests[c].name : c);
  // contests with a single round per year (Math Prize, HK Prelim) don't repeat the round name in titles
  // (App.singleRound is defined in setData)
  App.title = (p) => App.contestName(p.c) + ' ' + p.y + (p.c === 'AIME' ? (p.r !== 'AIME' ? ' ' + p.r.replace('AIME ', '') : '') : App.singleRound(p.c) ? '' : ' · ' + p.r) + ' #' + p.n;
  App.shortTitle = (p) => (p.c === 'AIME' ? p.y + ' ' + p.r : App.contestName(p.c) + ' ' + p.y + (App.singleRound(p.c) ? '' : ' ' + p.r)) + ' #' + p.n;

  App.pips = function (key) {
    if (key > 5) return '<span class="pips" aria-hidden="true">★</span>';
    let h = '<span class="pips" aria-hidden="true">';
    for (let i = 1; i <= 5; i++) h += '<i' + (i <= key ? ' class="on"' : '') + '></i>';
    return h + '</span>';
  };
  App.diffBadge = function (p, withLabel) {
    return '<span class="diff" title="Difficulty ' + p.d + ' of ' + App.DMAX + ', ' + App.aimeEquiv(p.d) + (p.db ? ' (rated in Three Digits)' : ' (estimate)') + '">' +
      App.pips(App.band(p.d).key) + p.d + (withLabel ? ' <span class="lbl">' + App.aimeEquiv(p.d) + '</span>' : '') + '</span>';
  };
  App.topicChip = (t) => '<span class="chip topic topic-' + t + '">' + App.esc(D.topics[t]) + '</span>';
  App.statusPill = function (id) {
    const a = state.attempts[id];
    if (!a || !a.s) return '';
    const txt = { c: 'Solved', w: 'Missed', r: 'Revealed', v: 'Seen' }[a.s];
    return '<span class="status-pill st-' + a.s + '">' + txt + '</span>' + (a.star ? ' <span class="star" title="Starred">★</span>' : '');
  };

  // ------------------------------------------------------------ math rendering
  const ASY_RE = /\[asy\][\s\S]*?\[\/asy\]/g;
  // figs: statement figure images (p.fg). They take the place of the [asy] blocks in order;
  // any left over (or all of them, when the text has no [asy]) go after the text.
  App.prepLatex = function (text, wikiUrl, figs) {
    let t = App.esc(text || '');
    t = t.replace(ASY_RE, () => '\u0000ASY\u0000');
    t = t.replace(/\\(begin|end)\{(eqnarray\*?)\}/g, '\\$1{aligned}');
    const note = wikiUrl
      ? '<a class="asy-note" href="' + App.esc(wikiUrl) + '" target="_blank" rel="noopener">Diagram: view it on the AoPS Wiki ↗</a>'
      : '<span class="asy-note">[diagram omitted]</span>';
    const fig = (path) => App.imgTag(path, 'stmt-img fig-img', 'Figure');
    const left = (figs || []).slice();
    t = t.replace(/\u0000ASY\u0000/g, () => (left.length ? fig(left.shift()) : (figs && figs.length ? '' : note)));
    return t + left.map(fig).join('');
  };
  // macros: extra LaTeX commands for this text (the book has its own shorthands)
  App.renderMath = function (el, macros) {
    if (!el || !window.renderMathInElement) return;
    try {
      window.renderMathInElement(el, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '\\[', right: '\\]', display: true },
          { left: '\\begin{align*}', right: '\\end{align*}', display: true },
          { left: '\\begin{align}', right: '\\end{align}', display: true },
          { left: '\\begin{aligned}', right: '\\end{aligned}', display: true },
          { left: '\\begin{gather*}', right: '\\end{gather*}', display: true },
          { left: '\\(', right: '\\)', display: false },
          { left: '$', right: '$', display: false },
        ],
        throwOnError: false,
        macros: Object.assign({}, macros),
        strict: 'ignore',
        ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'input'],
      });
    } catch (e) { /* leave raw text */ }
  };
  // inline answer: wrap bare LaTeX in $..$ so it renders
  App.answerHTML = function (a) {
    if (a == null) return '';
    const s = String(a).trim();
    if (/^\$.*\$$/.test(s)) return App.esc(s);
    if (/[\\^_{}]/.test(s)) return '$' + App.esc(s) + '$';
    return App.esc(s);
  };

  // ------------------------------------------------------------ answer checking
  function normAns(s) {
    s = String(s == null ? '' : s).trim();
    s = s.replace(/^\$+|\$+$/g, '');
    s = s.replace(/\\boxed\{([^{}]*)\}/g, '$1');
    s = s.replace(/\\(left|right|displaystyle|quad|qquad|limits|bigg?|Bigg?)(?![A-Za-z])|\\[,;!:]/g, '');
    s = s.replace(/\{,\}/g, ',');
    s = s.replace(/\\[dt]frac/g, '\\frac');
    s = s.replace(/\\text(rm|bf)?\{([^{}]*)\}/g, '$2').replace(/\\mathrm\{([^{}]*)\}/g, '$1');
    s = s.replace(/[−–—]/g, '-').replace(/[·×]|\\cdot|\\times/g, '*');
    s = s.replace(/\\pi|π/g, 'pi').replace(/\\infty|∞/g, 'inf');
    s = s.replace(/\^\s*\\circ|°|\\circ|degrees?/g, '');
    for (let k = 0; k < 4; k++) {
      s = s.replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '(($1)/($2))');
      s = s.replace(/\\frac\s*(\d)\s*(\d)/g, '(($1)/($2))');
      s = s.replace(/\\sqrt\s*\[([^\]]*)\]\s*\{([^{}]*)\}/g, '(($2)^(1/($1)))');
      s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, 'sqrt($1)');
      s = s.replace(/\\sqrt\s*(\d+|[a-z])/g, 'sqrt($1)');
    }
    s = s.replace(/√\s*\(([^()]*)\)/g, 'sqrt($1)').replace(/√\s*(\d+|[a-z])/g, 'sqrt($1)');
    s = s.replace(/[{}]/g, (c) => (c === '{' ? '(' : ')'));
    s = s.replace(/\s+/g, '').toLowerCase();
    if (/^-?\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, ''); // 1,234 -> 1234, but (505,121) stays a pair
    return s;
  }
  App.normAns = normAns;

  // tiny safe evaluator: numbers, + - * / ^, parentheses, sqrt, pi, e, implicit multiplication
  function evalExpr(src) {
    let s = src;
    if (!/^[0-9a-z.+\-*/^()]+$/.test(s)) return null;
    if (/[a-z]/.test(s.replace(/sqrt|pi|e/g, ''))) return null;
    let i = 0;
    const peek = () => s[i];
    function parseExpr() {
      let v = parseTerm();
      while (peek() === '+' || peek() === '-') {
        const op = s[i++];
        const r = parseTerm();
        v = op === '+' ? v + r : v - r;
      }
      return v;
    }
    function parseTerm() {
      let v = parseFactor();
      for (;;) {
        const c = peek();
        if (c === '*' || c === '/') {
          i++;
          const r = parseFactor();
          v = c === '*' ? v * r : v / r;
        } else if (c && (/[0-9(.]/.test(c) || s.startsWith('sqrt', i) || s.startsWith('pi', i) || c === 'e')) {
          v = v * parseFactor(); // implicit multiplication
        } else break;
      }
      return v;
    }
    function parseFactor() {
      let v = parseUnary();
      if (peek() === '^') {
        i++;
        v = Math.pow(v, parseFactor());
      }
      return v;
    }
    function parseUnary() {
      if (peek() === '-') { i++; return -parseUnary(); }
      if (peek() === '+') { i++; return parseUnary(); }
      return parseAtom();
    }
    function parseAtom() {
      if (s.startsWith('sqrt', i)) { i += 4; return Math.sqrt(parseAtom()); }
      if (s.startsWith('pi', i)) { i += 2; return Math.PI; }
      if (peek() === 'e') { i++; return Math.E; }
      if (peek() === '(') {
        i++;
        const v = parseExpr();
        if (peek() !== ')') throw new Error('paren');
        i++;
        return v;
      }
      const m = /^\d*\.?\d+(e[+-]?\d+)?/.exec(s.slice(i));
      if (!m) throw new Error('num');
      i += m[0].length;
      return parseFloat(m[0]);
    }
    try {
      const v = parseExpr();
      if (i !== s.length || !isFinite(v)) return null;
      return v;
    } catch (e) {
      return null;
    }
  }
  App.evalExpr = evalExpr;

  // Returns {verdict: 'correct' | 'wrong' | 'unsure'}
  App.checkAnswer = function (p, input) {
    if (!p.a) return { verdict: 'unsure' };
    if (p.ax) {
      // the two sources disagree: accept either, never mark wrong automatically
      const a1 = App.checkAnswer(Object.assign({}, p, { ax: 0 }), input).verdict;
      const a2 = p.a2 ? App.checkAnswer(Object.assign({}, p, { ax: 0, a: p.a2 }), input).verdict : 'unsure';
      return { verdict: a1 === 'correct' || a2 === 'correct' ? 'correct' : 'unsure' };
    }
    // "A or B": either printed form is right
    const forms = String(p.a).replace(/\s*\([a-z ]{6,}\)\s*$/i, '').split(/\s*\\text\{\s*or\s*\}\s*|\s+or\s+/i).filter((t) => t.trim());
    if (forms.length > 1) {
      const vs = forms.map((a) => App.checkAnswer(Object.assign({}, p, { a: a, af: 0 }), input).verdict);
      if (vs.includes('correct')) return { verdict: 'correct' };
      if (normAns(p.a) === normAns(input)) return { verdict: 'correct' };
      return { verdict: 'unsure' };
    }
    const spaced = /\d\s+\d/.test(String(p.a));   // "1 512" is a list or a broken fraction, never the number 1512
    const want = normAns(p.a);
    const got = normAns(input);
    if (!got) return { verdict: 'unsure' };
    if (/^-?\d+$/.test(want) && !spaced) {
      // integer official answers are reliable: any other number is wrong
      const gi = evalExpr(got);
      if (gi === null) return { verdict: 'unsure' };
      return { verdict: Math.abs(gi - parseInt(want, 10)) < 1e-9 ? 'correct' : 'wrong' };
    }
    if (want === got) return { verdict: 'correct' };
    // compare as sets of comma-separated values (order-insensitive), e.g. "(505,1212)"
    const strip = (x) => x.replace(/^\((.*)\)$/, '$1');
    if (strip(want) === strip(got)) return { verdict: 'correct' };
    if (spaced) return { verdict: 'unsure' };
    const wv = evalExpr(want);
    const gv = evalExpr(got);
    if (wv !== null && gv !== null) {
      return { verdict: Math.abs(wv - gv) <= 1e-9 * Math.max(1, Math.abs(wv)) ? 'correct' : (p.x ? 'wrong' : 'unsure') };
    }
    const wl = strip(want).split(',').map((x) => evalExpr(x) ?? x).sort().join('|');
    const gl = strip(got).split(',').map((x) => evalExpr(x) ?? x).sort().join('|');
    if (wl === gl) return { verdict: 'correct' };
    return { verdict: 'unsure' };
  };

  // ------------------------------------------------------------ search & filters
  function searchText(p) {
    if (p._s) return p._s;
    const tags = (p.g || []).map((g) => D.tags[g].name).join(' ');
    p._s = (App.contestName(p.c) + ' ' + p.c + ' ' + p.y + ' ' + p.r + ' ' + tags + ' ' + D.topics[p.t] + ' ' + (p.x || p.p || '')).toLowerCase();
    return p._s;
  }
  App.defaultFilters = () => ({
    q: '', sol: '', c: [], t: [], g: [], d0: 1, d1: App.DMAX, y0: '', y1: '', st: 'all', ans: false, af: false,
    sort: 'default', page: 1,
  });
  App.filterProblems = function (f) {
    const terms = (f.q || '').toLowerCase().split(/\s+/).filter(Boolean);
    const matching = f.sol ? App.bookSearch.matching(f.sol) : null;
    const cs = new Set(f.c || []);
    const ts = new Set(f.t || []);
    const gs = (f.g || []).map(Number);
    const y0 = f.y0 ? +f.y0 : -1;
    const y1 = f.y1 ? +f.y1 : 9999;
    const hideProof = state.settings.hideProof;
    const hideEst = state.settings.hideEst;
    let out = P.filter((p) => {
      if (matching && !matching.has(p.i)) return false;
      if (cs.size && !cs.has(p.c)) return false;
      if (ts.size && !ts.has(p.t)) return false;
      if (p.d < f.d0 - 1e-9 || p.d > f.d1 + 1e-9) return false;
      if (p.y < y0 || p.y > y1) return false;
      if (gs.length && !gs.some((g) => (p.g || []).includes(g))) return false;
      if (hideProof && p.f && p.f.includes('p')) return false;
      if (hideEst && p.f && p.f.includes('e')) return false;
      if (f.ans && !p.a) return false;
      if (f.af && !p.af) return false;
      if (f.st && f.st !== 'all') {
        const a = state.attempts[p.i];
        const s = a && a.s;
        if (f.st === 'unsolved' && s === 'c') return false;
        if (f.st === 'new' && a && a.s && a.s !== 'v') return false;
        if (f.st === 'solved' && s !== 'c') return false;
        if (f.st === 'wrong' && s !== 'w' && s !== 'r') return false;
        if (f.st === 'starred' && !(a && a.star)) return false;
      }
      if (terms.length) {
        const s = searchText(p);
        for (const t of terms) if (!s.includes(t)) return false;
      }
      return true;
    });
    if (f.sort === 'easy') out.sort((a, b) => a.d - b.d || a._idx - b._idx);
    else if (f.sort === 'hard') out.sort((a, b) => b.d - a.d || a._idx - b._idx);
    else if (f.sort === 'new') out.sort((a, b) => b.y - a.y || a._idx - b._idx);
    else if (f.sort === 'old') out.sort((a, b) => a.y - b.y || a._idx - b._idx);
    else if (f.sort === 'random') out = App.shuffle(out, f.seed || 7);
    return out;
  };
  // filters <-> query string
  App.filtersToQS = function (f) {
    const d = App.defaultFilters();
    const parts = [];
    Object.keys(d).forEach((k) => {
      const v = f[k];
      if (v == null) return;
      if (Array.isArray(v)) { if (v.length) parts.push(k + '=' + encodeURIComponent(v.join(','))); }
      else if (v !== d[k] && v !== '') parts.push(k + '=' + encodeURIComponent(v));
    });
    if (f.seed && f.sort === 'random') parts.push('seed=' + f.seed);
    return parts.join('&');
  };
  App.qsToFilters = function (qs) {
    const f = App.defaultFilters();
    new URLSearchParams(qs || '').forEach((v, k) => {
      if (k === 'seed') { f.seed = +v; return; }
      if (!(k in f)) return;
      if (Array.isArray(f[k])) f[k] = v ? v.split(',') : [];
      else if (typeof f[k] === 'number') f[k] = +v;
      else if (typeof f[k] === 'boolean') f[k] = v === 'true' || v === '1';
      else f[k] = v;
    });
    return f;
  };

  // list context for prev/next on the problem page
  App.setListContext = function (ids, label, href) {
    try { sessionStorage.setItem('aimeprep.list', JSON.stringify({ ids: ids.slice(0, 5000), label, href })); } catch (e) { /* ignore */ }
  };
  App.getListContext = function () {
    try { return JSON.parse(sessionStorage.getItem('aimeprep.list') || 'null'); } catch (e) { return null; }
  };

  // lazily load worked solutions for a contest: a <script> locally (works from file://), fetch() when hosted
  const solLoads = {};
  App.loadSolutions = function (contest) {
    if (solLoads[contest]) return solLoads[contest];
    if (App.HOSTED) {
      solLoads[contest] = fetch('data/sol/' + contest.toLowerCase() + '.json')
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}));
      return solLoads[contest];
    }
    solLoads[contest] = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'data/sol/' + contest.toLowerCase() + '.js';
      s.onload = () => resolve(window.PREP_SOL || {});
      s.onerror = () => resolve(window.PREP_SOL || {});
      document.head.appendChild(s);
    });
    return solLoads[contest];
  };

  // sub-topic handouts (data/handouts.js locally, data/handouts.json hosted), loaded on first use
  let handoutLoad = null;
  App.loadHandouts = function () {
    if (handoutLoad) return handoutLoad;
    if (App.HOSTED) {
      handoutLoad = fetch('data/handouts.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    } else {
      handoutLoad = new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = 'data/handouts.js';
        s.onload = () => resolve(window.PREP_HANDOUTS || null);
        s.onerror = () => resolve(null);
        document.head.appendChild(s);
      });
    }
    handoutLoad.then((h) => { if (!h) handoutLoad = null; });   // allow a retry after a failed load
    return handoutLoad;
  };
  App.tagSlug = (name) => name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  // ------------------------------------------------------------ images
  // Locally an <img> points at site/img/... . Hosted, images live in JSON packs of base64 PNGs
  // (data/img/pN.json); the tag carries data-pimg and a MutationObserver fills in a data: URI.
  App.imgTag = function (path, cls, alt) {
    if (!path) return '';
    if (App.HOSTED) return '<img class="' + cls + '" data-pimg="' + App.esc(path) + '" alt="' + App.esc(alt || '') + '">';
    return '<img class="' + cls + '" loading="lazy" src="' + App.esc(path) + '" alt="' + App.esc(alt || '') + '">';
  };
  App.addImagePack = (map) => Object.keys(map).forEach((path) => imgPack.set(path, map[path]));
  const packLoads = {};
  function loadPack(k) {
    if (!packLoads[k]) {
      packLoads[k] = fetch('data/img/p' + k + '.json').then((r) => (r.ok ? r.json() : {})).catch(() => {
        delete packLoads[k]; // allow a retry on the next render
        return {};
      });
    }
    return packLoads[k];
  }
  App.hydrateImages = function (root) {
    (root || document).querySelectorAll('img[data-pimg]').forEach((img) => {
      const path = img.getAttribute('data-pimg');
      img.removeAttribute('data-pimg');
      const k = imgPack.get(path);
      if (k == null) { img.alt = 'Image unavailable'; return; }
      img.classList.add('img-loading');
      loadPack(k).then((pack) => {
        img.classList.remove('img-loading');
        if (pack[path]) img.src = 'data:image/' + (/\.svg$/i.test(path) ? 'svg+xml' : /\.jpe?g$/i.test(path) ? 'jpeg' : 'png') + ';base64,' + pack[path];
        else img.alt = 'Image unavailable';
      });
    });
  };
  if (App.HOSTED && window.MutationObserver) {
    new MutationObserver((muts) => {
      for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1) App.hydrateImages(n.matches && n.matches('img[data-pimg]') ? n.parentNode : n);
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  // statement HTML for a problem: LaTeX text, original image, or extracted text
  App.statementHTML = function (p, mode) {
    if (mode === 'text' && p.x) return '<div class="statement">' + App.prepLatex(p.x, p.w, p.fg) + '</div>';
    if (p.m && mode !== 'text') return App.imgTag(p.m, 'stmt-img', App.title(p));
    if (p.x) return '<div class="statement">' + App.prepLatex(p.x, p.w, p.fg) + '</div>';
    return '<div class="statement">' + App.esc(p.p || '(statement unavailable)') + '</div>';
  };
  App.previewText = function (p) {
    const t = (p.x || p.p || '').replace(ASY_RE, ' [diagram] ');
    if (t.length <= 420) return t;
    // cut at a word boundary outside of $...$ math so KaTeX still parses
    let cut = t.lastIndexOf(' ', 420);
    const dollars = (t.slice(0, cut).match(/\$/g) || []).length;
    if (dollars % 2) cut = t.lastIndexOf('$', cut);
    return t.slice(0, Math.max(0, cut)) + ' …';
  };
})();
