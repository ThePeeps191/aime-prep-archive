/* practice.js: endless practice, one problem after another
 *
 * Pick a pool (topics, sub-topics, contests, difficulty range), then work problems one at a time:
 * check an answer, see the result, press Enter for the next one. With "adapt to me" on, the target
 * difficulty moves up after a first-try solve and down after a miss, within the chosen range.
 * The live session is kept in localStorage so a reload continues it. Ending a session saves it as a
 * finished test (kind "practice"), so it appears under Progress → Tests and syncs like other tests.
 */
(function () {
  'use strict';
  const App = window.App;
  const { esc, $, $$ } = App;
  const KEY = 'aimeprep.practice';
  const STEP = { c: 1, c2: 0.5, m: -1, s: 0 };   // level change per outcome
  let timer = null;
  let memSession = null;                                // fallback when localStorage is blocked

  // ---------------------------------------------------------------- session store
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) return App.upgradeScale(s); } catch (e) { /* blocked */ }
    return memSession;
  }
  function store(S) {
    memSession = S;
    try { if (S) localStorage.setItem(KEY, JSON.stringify(S)); else localStorage.removeItem(KEY); } catch (e) { /* blocked */ }
  }

  // ---------------------------------------------------------------- pool & picking
  const attempted = (id) => { const a = App.att(id); return !!(a && a.s && a.s !== 'v'); };
  function eligible(o) {
    return App.P.filter((p) => p.a && App.visible(p) && !(App.plan && App.plan.reserved(p)) &&
      (!o.t.length || o.t.includes(p.t)) && (!o.c.length || o.c.includes(p.c)) &&
      (!o.g.length || (p.g || []).some((g) => o.g.includes(String(g)))) &&
      p.d >= o.d0 - 1e-9 && p.d <= o.d1 + 1e-9 && !(o.af && !p.af) && !(o.fresh && attempted(p.i)));
  }
  const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
  function pickNext(S) {
    const seen = new Set(S.seen);
    const pool = eligible(S.opts).filter((p) => !seen.has(p.i));
    if (!pool.length) return null;
    if (!S.opts.adaptive) return rand(pool);
    for (const w of [1, 2, 3]) {
      const near = pool.filter((p) => Math.abs(p.d - S.level) <= w);
      if (near.length) return rand(near);
    }
    return rand(pool.sort((a, b) => Math.abs(a.d - S.level) - Math.abs(b.d - S.level)).slice(0, 10));
  }
  // small canvas confetti burst; skipped when the system asks for reduced motion
  function confetti() {
    try { if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) { /* ignore */ }
    const c = document.createElement('canvas');
    c.className = 'pr-confetti';
    c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    const dpr = window.devicePixelRatio || 1;
    const W = innerWidth, H = innerHeight;
    c.width = W * dpr; c.height = H * dpr;
    const ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);
    const colors = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#7fb0f0'];
    const parts = Array.from({ length: 140 }, () => ({
      x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35,
      vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 13 - 4,
      w: 6 + Math.random() * 6, h: 4 + Math.random() * 4,
      r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
      col: colors[Math.floor(Math.random() * colors.length)],
    }));
    const t0 = performance.now();
    const step = (t) => {
      const age = t - t0;
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, age - 1400) / 600);
      for (const p of parts) {
        p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.fillStyle = p.col; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (age < 2000) requestAnimationFrame(step); else c.remove();
    };
    requestAnimationFrame(step);
  }

  const clampLevel =(S, v) => Math.round(Math.min(S.opts.d1, Math.max(S.opts.d0, v)) * 100) / 100;

  function poolName(o) {
    if (o.g.length) return o.g.map((g) => App.TAGS[g].name).join(', ');
    if (o.t.length) return o.t.map((t) => App.TOPICS[t]).join(', ');
    return 'Mixed';
  }

  // ---------------------------------------------------------------- view entry
  // qs (optional) pre-selects the pool, e.g. "t=G" from the Topics page or "g=12" for one sub-topic
  App.views.practice = function (el, qs) {
    clearInterval(timer);
    const S = load();
    if (S && S.cur) return session(el, S);
    setup(el, qs);
  };

  // ---------------------------------------------------------------- setup screen
  function setup(el, qs) {
    const s = Object.assign({ t: [], g: [], c: [], d0: 1, d1: 15, adaptive: true, level: App.state.settings.level || 7, fresh: true, af: false },
      App.state.settings.practice || {});
    const init = new URLSearchParams(qs || '');
    if (init.get('t')) { s.t = init.get('t').split(',').filter((t) => App.TOPICS[t]); s.g = []; }
    if (init.get('g')) {
      s.g = init.get('g').split(',').filter((g) => App.TAGS[g]);
      s.t = [...new Set(s.g.map((g) => App.TAGS[g].topic))];
    }
    const recent = App.state.tests.filter((t) => t.kind === 'practice' && t.finished).slice(0, 6);
    el.innerHTML = `
      <div class="page-head"><div><h1>Practice</h1><p>One problem after another. Check your answer, see how you did, press Enter for the next. Keep going as long as you like.</p></div></div>
      <div class="grid grid-2">
        <div class="card builder">
          <div class="field"><span>Topics (none selected = all)</span><div class="filter-chips" id="pt">${Object.keys(App.TOPICS).map((t) => '<button class="chip" data-v="' + t + '"><span class="dot" style="background:var(--t' + t + ')"></span>' + esc(App.TOPICS[t]) + '</button>').join('')}</div></div>
          <div class="field"><span>Sub-topics (optional)</span><div class="filter-chips" id="pg"></div></div>
          <div class="field"><span>Contests (none selected = all)</span><div class="filter-chips" id="pc">${App.CONTEST_KEYS.map((k) => '<button class="chip" data-v="' + k + '">' + esc(App.contestName(k)) + '</button>').join('')}</div></div>
          <div class="field"><span>Difficulty range</span><div class="range-row"><input type="number" id="d0" min="1" max="18" step="1" value="${s.d0}" aria-label="Lowest difficulty"><input type="number" id="d1" min="1" max="18" step="1" value="${s.d1}" aria-label="Highest difficulty"></div></div>
          <label class="check"><input type="checkbox" id="adaptive" ${s.adaptive ? 'checked' : ''}> Adapt to me: harder after a solve, easier after a miss</label>
          <div class="field" id="lvlField" style="margin-top:10px"><span>Start at level</span><div class="row"><input type="number" id="lvl" min="1" max="18" step="1" value="${App.fmtLevel(s.level)}" style="max-width:110px"><span class="hint" id="lvlEq"></span></div></div>
          <label class="check"><input type="checkbox" id="fresh" ${s.fresh ? 'checked' : ''}> Only problems I haven't attempted</label>
          <label class="check"><input type="checkbox" id="af" ${s.af ? 'checked' : ''}> AIME-style answers only (integers 0–999)</label>
          <div class="row" style="margin-top:16px"><button class="btn primary lg" id="go">Start practising</button><span id="poolInfo" class="hint"></span></div>
        </div>
        <div class="card"><h2>How it works</h2>
          <p>You get one problem at a time. Type your answer and press <kbd>Enter</kbd> to check it. Wrong answers can be retried. When you solve it, give up, or skip, press <kbd>Enter</kbd> again for the next problem.</p>
          <p>With <b>Adapt to me</b> on, the target difficulty rises ${STEP.c} after a first-try solve and drops ${-STEP.m} after a miss, staying inside your range. Skips don't move it.</p>
          <p>Only problems with an official answer are used, so every answer can be checked. Results count toward your progress like anything else, and each session is saved under Progress when you end it.</p>
          <h3 style="margin-top:16px">Recent sessions</h3>
          ${recent.length ? '<table class="tbl"><tbody>' + recent.map((t) => '<tr><td><a href="#/test/' + t.id + '">' + esc(new Date(t.created).toLocaleDateString()) + '</a></td><td>' + esc(t.title) + '</td><td class="num">' + App.tests.scoreOf(t).correct + '/' + t.ids.length + '</td></tr>').join('') + '</tbody></table>' : '<p class="hint">None yet.</p>'}
        </div>
      </div>`;

    const sel = { t: new Set(s.t), g: new Set(s.g.map(String)), c: new Set(s.c) };
    const chipSet = (boxId, key) => $$('#' + boxId + ' [data-v]', el).forEach((b) => {
      b.classList.toggle('on', sel[key].has(b.dataset.v));
      b.onclick = () => {
        sel[key].has(b.dataset.v) ? sel[key].delete(b.dataset.v) : sel[key].add(b.dataset.v);
        b.classList.toggle('on', sel[key].has(b.dataset.v));
        if (key === 't') renderTags();
        refresh();
      };
    });
    const renderTags = () => {
      const tags = App.TAGS.map((g, i) => ({ g, i })).filter(({ g }) => !sel.t.size || sel.t.has(g.topic));
      [...sel.g].forEach((g) => { if (!tags.some((x) => String(x.i) === g)) sel.g.delete(g); });
      $('#pg', el).innerHTML = tags.map(({ g, i }) => '<button class="chip" data-v="' + i + '">' + esc(g.name) + '</button>').join('');
      chipSet('pg', 'g');
    };
    const opts = () => {
      let d0 = +$('#d0', el).value || 1, d1 = +$('#d1', el).value || App.DMAX;
      if (d0 > d1) [d0, d1] = [d1, d0];
      return { t: [...sel.t], g: [...sel.g], c: [...sel.c], d0, d1, adaptive: $('#adaptive', el).checked,
        level: +$('#lvl', el).value || 7, fresh: $('#fresh', el).checked, af: $('#af', el).checked };
    };
    const refresh = () => {
      const o = opts();
      $('#lvlField', el).classList.toggle('hide', !o.adaptive);
      $('#lvlEq', el).textContent = App.aimeEquiv(o.level);
      const n = eligible(o).length;
      $('#poolInfo', el).textContent = n.toLocaleString() + ' problems in this pool';
      $('#go', el).disabled = !n;
    };
    chipSet('pt', 't'); chipSet('pc', 'c'); renderTags();
    ['#d0', '#d1', '#adaptive', '#lvl', '#fresh', '#af'].forEach((q) => $(q, el).addEventListener('input', refresh));
    refresh();

    $('#go', el).addEventListener('click', () => {
      const o = opts();
      App.state.settings.practice = o;
      App.save();
      const S = { scale: 18, started: Date.now(), opts: o, level: 0, level0: 0, seen: [], log: [], streak: 0, best: 0, cur: null };
      S.level = S.level0 = clampLevel(S, o.level);
      const p = pickNext(S);
      if (!p) { App.toast('No problems match. Widen the range or clear some filters.'); return; }
      S.cur = { i: p.i, start: Date.now(), tries: 0 };
      S.seen.push(p.i);
      store(S);
      session(el, S);
    });
    App.keys = null;
  }

  // ---------------------------------------------------------------- session screen
  function stats(S) {
    const n = (r) => S.log.filter((x) => x.r === r).length;
    return { done: S.log.length, solved: n('c') + n('c2'), first: n('c'), missed: n('m'), skipped: n('s') };
  }

  function statsHTML(S) {
    const st = stats(S);
    const trail = S.log.slice(-12).map((x) => {
      const q = App.byId.get(x.i);
      const lab = { c: 'Solved first try', c2: 'Solved', m: 'Missed', s: 'Skipped' }[x.r];
      return '<a class="pr-dot pr-' + x.r + '" href="#/p/' + x.i + '" title="' + esc((q ? App.shortTitle(q) : x.i) + ': ' + lab) + '"></a>';
    }).join('');
    return '<div class="pr-stat"><b>' + st.done + '</b><span>done</span></div>' +
      '<div class="pr-stat good"><b>' + st.solved + '</b><span>solved</span></div>' +
      '<div class="pr-stat bad"><b>' + st.missed + '</b><span>missed</span></div>' +
      '<div class="pr-stat"><b>' + st.skipped + '</b><span>skipped</span></div>' +
      '<div class="pr-stat"><b>' + S.streak + '</b><span>streak' + (S.best > S.streak ? ' · best ' + S.best : '') + '</span></div>' +
      (S.opts.adaptive ? '<div class="pr-stat"><b>' + App.fmtLevel(S.level) + '</b><span>level</span></div>' : '') +
      '<div class="pr-trail" aria-label="Recent results">' + trail + '</div>';
  }

  function session(el, S) {
    clearInterval(timer);
    const p = App.byId.get(S.cur.i);
    if (!p) { S.cur = null; store(S); return App.views.practice(el); }
    App.record(p.i, 'v');
    const cur = S.cur;
    if (!cur.done) cur.pending = false;   // an unanswered "were you right?" prompt doesn't survive a reload
    const st = stats(S);
    const a = App.att(p.i) || {};
    const hasBoth = p.m && p.x;
    const inputHint = p.af ? 'Integer 0–999' : 'e.g. 3/4, 2\\sqrt{3}, (1,2)';
    const links = [];
    if (p.w) links.push('<a href="' + esc(p.w) + '" target="_blank" rel="noopener">AoPS Wiki page & solutions ↗</a>');
    if (p.u && App.LOCAL_PDFS) links.push('<a href="' + esc(p.u) + '" target="_blank" rel="noopener">Official solution (local PDF) ↗</a>');
    if (p.o) links.push('<a href="' + esc(p.o) + '" target="_blank" rel="noopener">Official solutions (online) ↗</a>');
    el.innerHTML = `
      <div class="practice">
        <div class="card pr-bar">
          <div class="pr-stats" id="prStats">${statsHTML(S)}</div>
          <button class="btn sm" id="endBtn">End session</button>
        </div>

        <div class="card" style="margin-top:14px">
          <div class="row">
            <h2 style="margin:0">Problem ${st.done + (cur.done ? 0 : 1)}</h2>${App.diffBadge(p, true)}${App.topicChip(p.t)}
            <span class="spacer"></span>
            <button class="btn sm ghost" id="starBtn" title="Star (s)">${a.star ? '★ Starred' : '☆ Star'}</button>
            <span class="timer" id="prTimer" title="Time on this problem">0:00</span>
          </div>
          <div class="hint" style="margin:4px 0 12px"><a href="#/p/${esc(p.i)}" class="muted">${esc(App.title(p))}</a></div>
          ${hasBoth ? '<div class="view-tabs"><button class="btn sm on" data-view="orig">Original</button><button class="btn sm" data-view="text">Text (LaTeX)</button></div>' : ''}
          <div id="stmt">${App.statementHTML(p, 'orig')}</div>
        </div>

        <div class="card" style="margin-top:14px">
          <div class="answer-box">
            <input type="text" id="ansIn" placeholder="${esc(inputHint)}" autocomplete="off" aria-label="Your answer" ${p.af ? 'inputmode="numeric"' : ''}>
            <button class="btn primary" id="checkBtn">Check</button>
            <button class="btn" id="giveBtn">Give up</button>
            <button class="btn ghost" id="skipBtn" title="Skip without counting it as a miss">Skip</button>
          </div>
          <div id="feedback"></div>
          <div id="reveal"></div>
          <div id="after" class="hide">
            <div class="row" style="margin-top:14px">
              <button class="btn primary lg" id="nextBtn">Next problem →</button>
              <span class="kbd-help"><kbd>Enter</kbd> or <kbd>n</kbd></span>
              <span class="spacer"></span>
              ${p.s ? '<button class="btn sm" id="solBtn">Worked solution</button>' : ''}
              <a class="btn sm ghost" href="#/p/${esc(p.i)}">Full problem page</a>
            </div>
            <div id="sols"></div>
            ${links.length ? '<div class="linklist" style="margin-top:10px">' + links.join('') + '</div>' : ''}
          </div>
        </div>

        ${p.db ? '<div id="bookCard" class="bk-quiet"></div>' : ''}

        <div class="card" style="margin-top:14px">
          <h3 style="margin:0 0 8px">Notes</h3>
          <textarea id="prNote" placeholder="Key idea, mistakes to avoid… (saved with this problem)">${esc(a.note || '')}</textarea>
        </div>
      </div>`;

    App.renderMath($('#stmt', el));
    if (hasBoth) {
      $$('[data-view]', el).forEach((b) => b.addEventListener('click', () => {
        $$('[data-view]', el).forEach((x) => x.classList.toggle('on', x === b));
        $('#stmt', el).innerHTML = App.statementHTML(p, b.dataset.view === 'text' ? 'text' : 'orig');
        App.renderMath($('#stmt', el));
      }));
    }

    // per-problem clock (stops once the problem is resolved)
    const tick = () => {
      const t = $('#prTimer', el);
      if (!t) { clearInterval(timer); return; }
      t.textContent = App.fmtTime(((cur.done ? cur.end : Date.now()) - cur.start) / 1000);
    };
    tick();
    timer = setInterval(tick, 1000);

    const inp = $('#ansIn', el);
    const fb = $('#feedback', el);
    const showAnswer = () => {
      const r = $('#reveal', el);
      let html = '<div class="answer-reveal"><div class="lab">Official answer</div><div class="val">';
      if (p.ai && !(p.af || /^-?\d+$/.test(p.a || ''))) html += App.imgTag(p.ai, 'stmt-img ans', 'Official answer') + (p.a ? '<div class="hint" style="margin-top:4px">Text: ' + App.answerHTML(p.a) + '</div>' : '');
      else html += App.answerHTML(p.a);
      html += '</div>';
      if (p.ax) html += '<div class="hint" style="margin-top:6px">Sources disagree: the official solutions PDF reads <b>' + App.answerHTML(p.a2 || '?') + '</b>. Check the official solution.</div>';
      html += '</div>';
      r.innerHTML = html;
      App.renderMath(r);
    };
    const lockInputs = () => {
      inp.disabled = true;
      ['#checkBtn', '#giveBtn', '#skipBtn'].forEach((q) => $(q, el).classList.add('hide'));
      $('#after', el).classList.remove('hide');
      $('#nextBtn', el).focus({ preventScroll: true });
      if ($('#bookCard', el)) $('#bookCard', el).classList.remove('bk-quiet');
    };
    // finalize the current problem with outcome r: c (first try), c2 (after retries), m (missed), s (skipped)
    const resolve = (r) => {
      if (cur.done) return;
      cur.done = true;
      cur.end = Date.now();
      cur.r = r;
      const secs = Math.round((cur.end - cur.start) / 1000);
      S.log.push({ i: p.i, r, tries: cur.tries, secs, ans: cur.ans || '' });
      if (r === 'c' || r === 'c2') { S.streak++; S.best = Math.max(S.best, S.streak); } else if (r === 'm') S.streak = 0;
      if (S.opts.adaptive) S.level = clampLevel(S, S.level + STEP[r]);
      store(S);
      $('#prStats', el).innerHTML = statsHTML(S);
    };
    const next = () => {
      if (!cur.done) resolve('s');
      const q = pickNext(S);
      if (!q) {
        S.cur = Object.assign(cur, { done: true });
        store(S);
        fb.innerHTML = '<div class="feedback info">That was the last problem in this pool. <button class="btn sm primary" id="endNow">See your results</button></div>';
        $('#endNow', el).addEventListener('click', () => end(el));
        return;
      }
      S.cur = { i: q.i, start: Date.now(), tries: 0 };
      S.seen.push(q.i);
      store(S);
      session(el, S);
      window.scrollTo(0, 0);
    };

    const check = () => {
      if (cur.done || cur.pending) return;
      const v = inp.value;
      if (!v.trim()) return;
      cur.ans = v.trim();
      const res = App.checkAnswer(p, v);
      if (res.verdict === 'correct') {
        App.record(p.i, 'c', { lastTime: Math.round((Date.now() - cur.start) / 1000) }, v);
        resolve(cur.tries ? 'c2' : 'c');
        confetti();
        fb.innerHTML = '<div class="feedback ok"><b>Correct!</b> ' + (cur.tries ? 'Got it on try ' + (cur.tries + 1) + '.' : 'First try.') + ' ' + App.fmtTime((cur.end - cur.start) / 1000) + '.</div>';
        showAnswer();
        lockInputs();
      } else if (res.verdict === 'wrong') {
        cur.tries++;
        store(S);
        App.record(p.i, 'w', null, v);
        fb.innerHTML = '<div class="feedback no"><b>Not quite.</b> Try again, give up to see the answer, or skip.' + (cur.tries > 1 ? ' (' + cur.tries + ' wrong tries)' : '') + '</div>';
        inp.select();
      } else {
        // formats differ: show the official answer and let the student judge
        cur.pending = true;
        fb.innerHTML = '<div class="feedback info">Couldn\'t verify that automatically (the answer formats differ). Compare with the official answer: ' +
          '<button class="btn sm good" id="selfC">I was right</button> <button class="btn sm bad" id="selfW">I was wrong</button></div>';
        showAnswer();
        $('#selfC', el).addEventListener('click', () => {
          App.record(p.i, 'c', null, v);
          cur.pending = false;
          resolve(cur.tries ? 'c2' : 'c');
          confetti();
          fb.innerHTML = '<div class="feedback ok"><b>Marked correct.</b></div>';
          lockInputs();
        });
        $('#selfW', el).addEventListener('click', () => {
          App.record(p.i, 'w', null, v);
          cur.pending = false;
          resolve('m');
          fb.innerHTML = '<div class="feedback no"><b>Marked as missed.</b> It will show up in your review queue.</div>';
          lockInputs();
        });
      }
    };

    let noteTimer;
    $('#prNote', el).addEventListener('input', (e) => { clearTimeout(noteTimer); noteTimer = setTimeout(() => App.setNote(p.i, e.target.value), 400); });
    $('#checkBtn', el).addEventListener('click', check);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); check(); } });
    const giveUp = () => {
      if (cur.done) return;
      const now = App.att(p.i);
      if (!now || now.s !== 'c') App.record(p.i, 'r');
      cur.pending = false;
      resolve('m');
      fb.innerHTML = '<div class="feedback no"><b>Missed.</b> Here\'s the answer. It will show up in your review queue.</div>';
      showAnswer();
      lockInputs();
    };
    $('#giveBtn', el).addEventListener('click', giveUp);
    // the book's hints and solution; its chapter, which names the technique, shows once you are done
    if ($('#bookCard', el)) App.bookCard($('#bookCard', el), p, () => { if (!cur.pending) giveUp(); });
    $('#skipBtn', el).addEventListener('click', next);
    $('#nextBtn', el).addEventListener('click', next);
    $('#endBtn', el).addEventListener('click', () => end(el));
    $('#starBtn', el).addEventListener('click', () => {
      const on = !(App.att(p.i) && App.att(p.i).star);
      App.setStar(p.i, on);
      $('#starBtn', el).textContent = on ? '★ Starred' : '☆ Star';
    });
    if (p.s) {
      $('#solBtn', el).addEventListener('click', async () => {
        const box = $('#sols', el);
        box.innerHTML = '<p class="hint" style="margin-top:10px">Loading…</p>';
        const sols = await App.loadSolutions(p.c);
        const s = sols && sols[p.i];
        if (!s) { box.innerHTML = '<p class="hint" style="margin-top:10px">Solution file not found.</p>'; return; }
        box.innerHTML = '<div class="card tight" style="margin-top:12px"><p class="hint" style="margin-top:0">Source: ' + esc(s.src) + '</p>' + s.list.map((t, k) =>
          '<div class="solution">' + (s.list.length > 1 ? '<b style="font-family:var(--sans)">Solution ' + (k + 1) + '</b>\n' : '') + App.prepLatex(t, p.w) + '</div>').join('') + '</div>';
        App.renderMath(box);
      });
    }

    // coming back to a problem that was already resolved (e.g. after visiting its full page)
    if (cur.done) {
      const msg = { c: ['ok', 'Solved first try.'], c2: ['ok', 'Solved.'], m: ['no', 'Missed.'], s: ['info', 'Skipped.'] }[cur.r] || ['info', ''];
      fb.innerHTML = '<div class="feedback ' + msg[0] + '"><b>' + msg[1] + '</b></div>';
      if (cur.r !== 's') showAnswer();
      lockInputs();
    } else {
      inp.focus();
    }

    App.keys = (e) => {
      if (e.target.matches('input, textarea, select')) return;
      const onControl = e.target.matches('button, a');   // Enter on a focused button already clicks it
      if (cur.done && ((e.key === 'Enter' && !onControl) || e.key === 'n')) { e.preventDefault(); next(); }
      else if (e.key === 'a' && !cur.done) { e.preventDefault(); inp.focus(); }
      else if (e.key === 's') $('#starBtn', el).click();
    };
  }

  // ---------------------------------------------------------------- end: save as a finished test
  function end(el) {
    clearInterval(timer);
    const S = load();
    store(null);
    if (!S || !S.log.length) { App.toast('Session ended.'); App.views.practice(el); return; }
    const o = S.opts;
    App.state.settings.practice = Object.assign({}, App.state.settings.practice || o, o.adaptive ? { level: S.level } : {});
    const ids = S.log.map((x) => x.i);
    const answers = {}, results = {};
    S.log.forEach((x) => {
      answers[x.i] = x.ans || '';
      results[x.i] = x.r === 'c' || x.r === 'c2' ? 'c' : x.r === 'm' ? 'w' : '';
    });
    const elapsed = S.log.reduce((m, x) => m + (x.secs || 0), 0);
    const range = o.adaptive ? 'level ' + App.fmtLevel(S.level0) + ' → ' + App.fmtLevel(S.level) : o.d0 + '–' + o.d1;
    const t = {
      id: 't' + Date.now().toString(36), kind: 'practice', title: 'Practice: ' + poolName(o) + ' (' + range + ')', ids, minutes: 0, aimeFormat: false,
      created: S.started, started: S.started, finished: Date.now(), elapsed, answers, flags: {}, results, self: {},
      meta: { opts: o, level0: S.level0, level1: S.level, best: S.best, log: S.log.map((x) => [x.i, x.r, x.tries, x.secs]) },
    };
    App.state.tests.unshift(t);
    App.state.tests = App.state.tests.slice(0, 200);
    App.save();
    App.navigate('/test/' + t.id);
  }
})();
