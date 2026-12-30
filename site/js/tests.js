/* tests.js: mock AIME builder, timed test runner and results (drill tests saved before Practice replaced Drill still open here) */
(function () {
  'use strict';
  const App = window.App;
  const { esc, $, $$ } = App;
  const T = (App.tests = {});
  let tick = null;

  function solvedOrTried(id) {
    const a = App.att(id);
    return a && a.s && a.s !== 'v';
  }

  // The AIME format from 2027 on: two locked parts with a break between them. Part 1 is the odd-numbered
  // problems (8), Part 2 the even-numbered (7), each with half the time. t.parts[i] = { k: indexes into
  // t.ids, minutes, started, ended }; t.part is the current part, and a part without `started` has not begun
  // (the break). Tests without t.parts are one sitting.
  function makeParts(n, minutes) {
    const all = Array.from({ length: n }, (_, i) => i);
    return [0, 1].map((r) => ({ k: all.filter((i) => i % 2 === r), minutes: minutes / 2, started: r ? null : Date.now(), ended: null }));
  }
  const partOf = (t) => (t.parts ? t.parts[t.part] : null);
  const PART_NAMES = ['odd-numbered problems', 'even-numbered problems'];

  T.create = function ({ kind, title, ids, minutes, aimeFormat, meta, twoParts }) {
    const t = {
      id: 't' + Date.now().toString(36), kind, title, ids, minutes: minutes || 0, aimeFormat: !!aimeFormat,
      created: Date.now(), started: Date.now(), finished: null, answers: {}, flags: {}, results: {}, self: {}, meta: meta || {},
    };
    if (twoParts) { t.parts = makeParts(ids.length, t.minutes); t.part = 0; }
    App.state.tests.unshift(t);
    App.state.tests = App.state.tests.slice(0, 200);
    App.save();
    if (t.kind === 'mock' || t.meta.planId) App.saveLocal();
    App.navigate('/test/' + t.id);
  };
  T.get = (id) => App.state.tests.find((t) => t.id === id);

  // A link describes a paper, never an attempt. Use ordered archive IDs, not pool
  // indexes or a random seed (two accounts can have different eligible pools).
  const web = /^https?:$/.test(location.protocol) && !App.HOSTED;
  const eligible = p => p && p.af && !(p.f && /[pe]/.test(p.f));
  function mockCode({ ids, minutes, twoParts }) {
    const data = JSON.stringify([minutes, twoParts, ids]);
    return 'v1-' + btoa(data).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function readMock(code) {
    if (!/^v1-[A-Za-z0-9_-]{1,2048}$/.test(code)) return null;
    try {
      const data = JSON.parse(atob(code.slice(3).replace(/-/g, '+').replace(/_/g, '/')));
      if (!Array.isArray(data) || data.length !== 3) return null;
      const [minutes, twoParts, ids] = data;
      if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440 ||
          typeof twoParts !== 'boolean' || (twoParts && minutes % 2)) return null;
      if (!Array.isArray(ids) || ids.length !== 15 || new Set(ids).size !== 15 ||
          !ids.every(id => typeof id === 'string' && eligible(App.byId.get(id)))) return null;
      return { minutes, twoParts, ids };
    } catch { return null; }
  }

  function addCopyButton(parent, paper, size = 'sm') {
    const button = document.createElement('button');
    button.className = 'btn ' + size;
    button.type = 'button';
    button.textContent = web ? 'Copy mock link' : 'Copy mock code';
    button.title = 'Share these problems and time limit. Your answers, score and timer stay out of the link.';
    button.onclick = async () => {
      const hash = '#mock-' + mockCode(paper);
      // Never include query parameters, credentials, or local filesystem paths.
      const value = web ? location.origin + location.pathname + hash : hash;
      try {
        await navigator.clipboard.writeText(value);
        App.toast(web ? 'Mock link copied' : 'Code copied. Paste it in Mock AIME → Open code.');
      } catch {
        const input = document.createElement('input');
        input.type = 'text';
        input.readOnly = true;
        input.style.width = '100%';
        input.value = value;
        input.setAttribute('aria-label', button.textContent);
        input.onblur = () => input.remove();
        button.after(input);
        input.focus();
        input.select();
        App.toast('Copy the selected text to share this mock.');
      }
    };
    parent.appendChild(button);
  }
  T.offerShare = (parent, test) => {
    if (test?.kind === 'mock' && test.ids.length === 15) {
      addCopyButton(parent, { ids: test.ids, minutes: test.minutes, twoParts: !!test.parts });
    }
  };

  T.sharedView = function (el, code) {
    const paper = readMock(code);
    if (!paper) {
      el.innerHTML = '<div class="card empty">This mock link is incomplete or uses unavailable problems. Ask for a fresh link or <a href="#/mock">build a mock</a>.</div>';
      return;
    }
    const { ids, minutes, twoParts } = paper;
    const previous = App.state.tests.find(t => t.kind === 'mock' && !!t.parts === twoParts &&
      t.minutes === minutes && t.ids.length === ids.length && ids.every((id, i) => id === t.ids[i]));
    const problems = ids.map(id => App.byId.get(id));
    const aime = problems.filter(p => p.c === 'AIME').length;
    const seen = ids.filter(solvedOrTried).length;
    const reserved = problems.some(p => App.plan?.reserved(p));
    const time = minutes ? (twoParts ? minutes / 2 + ' min per part' : minutes + ' min') : 'Untimed';
    const format = twoParts ? 'Two parts' : 'One sitting';
    const label = previous ? (previous.finished ? 'View my results' : 'Resume my mock') : 'Start mock';
    el.innerHTML = `
      <section class="card test-break">
        <div class="hint">15 problems · ${aime === 15 ? 'AIME only' : aime ? 'Mixed contests' : 'Other contests'}</div>
        <h1>Shared Mock AIME</h1>
        <p><b>${format} · ${time}</b></p>
        ${twoParts ? '<p>Solve the eight odd-numbered problems first. After a break, take the seven even-numbered problems. You can’t return to Part 1.</p>' : ''}
        ${previous ? '<p>You already ' + (previous.finished ? 'completed' : 'started') + ' this mock.</p>' : `
          <p>${minutes ? 'Your timer starts when you select <b>Start mock</b>. ' : ''}Your score counts toward your best AIME-format test in Progress.</p>
          ${seen ? '<p class="hint">You’ve attempted ' + seen + ' of these problems before.</p>' : ''}
          ${reserved ? '<p><b>This mock includes problems from a paper reserved in your Plan.</b></p>' : ''}`}
        <div class="row" style="justify-content:center"><button class="btn primary lg" id="startShared">${label}</button></div>
      </section>
      ${previous ? '' : '<details class="mock-preview" id="preview"><summary class="btn">See the problems first</summary><div class="plist"></div></details>'}`;
    // A look at the paper before the clock starts. As in the test, no sources or difficulties. Once the mock has
    // begun there is no preview, so it can't show Part 2 early or reopen Part 1.
    if (!previous) $('#preview', el).ontoggle = (e) => {
      const list = $('.plist', e.target);
      if (!e.target.open || list.innerHTML) return;
      list.innerHTML = problems.map((p, i) => '<div class="card"><h2>Problem ' + (i + 1) + '</h2>' +
        App.statementHTML(p, p.x && !p.m ? 'text' : 'orig') + '</div>').join('');
      App.renderMath(list);
    };
    const button = $('#startShared', el);
    addCopyButton(button.parentElement, paper, 'lg');
    button.onclick = () => {
      button.disabled = true;
      if (previous) return App.navigate('/test/' + previous.id);
      T.create({ ...paper, kind: 'mock', aimeFormat: true, title: 'Shared Mock AIME · ' + format });
    };
  };

  // ---------------------------------------------------------------- mock builder
  T.mockView = function (el) {
    const s = App.state.settings.mock || { src: 'aime', curve: 0, y0: 1983, y1: 2026, fresh: true, balance: true, minutes: 180 };
    if (!s.format) s.format = 'two';
    const aimeYears = App.CONTESTS.AIME ? App.CONTESTS.AIME.years : [1983, 2026];
    el.innerHTML = `
      <div class="page-head"><div><h1>Mock AIME</h1><p>15 problems with integer answers 000–999, rising in difficulty like a real AIME. Sit it in two parts, as the AIME is from 2027, or in one 3-hour block.</p></div>
        <a class="btn" href="#/papers/AIME">Or sit a real past AIME →</a></div>
      <div class="grid grid-2">
        <div class="card builder">
          <div class="field"><span>Format</span>
            <div class="seg" id="format"><button data-v="two">Two parts (new)</button><button data-v="one">One sitting (classic)</button></div>
            <span class="hint" id="formatInfo" style="text-transform:none;letter-spacing:0;font-weight:400"></span>
          </div>
          <div class="field"><span>Problem source</span>
            <div class="seg" id="src">
              <button data-v="aime">Real AIME problems</button><button data-v="other">Other contests</button><button data-v="all">Everything</button>
            </div>
            <span class="hint" style="text-transform:none;letter-spacing:0;font-weight:400">"Other contests" uses HMMT/PUMaC/CMIMC/BMT/SMT/HK problems whose official answer is an integer from 0 to 999.</span>
          </div>
          <div class="field"><span>Difficulty</span>
            <div class="seg" id="curve"><button data-v="-2">Easier</button><button data-v="0">Real AIME curve</button><button data-v="1.5">Harder</button><button data-v="3">Brutal</button></div>
          </div>
          <div class="field" id="yearsBox"><span>AIME years to draw from</span>
            <div class="range-row"><input type="number" id="y0" min="${aimeYears[0]}" max="${aimeYears[1]}" value="${s.y0}"><input type="number" id="y1" min="${aimeYears[0]}" max="${aimeYears[1]}" value="${s.y1}"></div>
          </div>
          <div class="field"><span>Time limit</span>
            <div class="seg" id="mins"><button data-v="180">3 hours</button><button data-v="90">90 min</button><button data-v="0">Untimed</button></div>
          </div>
          <label class="check"><input type="checkbox" id="fresh" ${s.fresh ? 'checked' : ''}> Only problems I haven't attempted</label>
          <label class="check"><input type="checkbox" id="balance" ${s.balance ? 'checked' : ''}> Balance topics (≈4 algebra, 4 combinatorics, 4 geometry, 3 number theory)</label>
          <div class="row" style="margin-top:16px"><button class="btn primary lg" id="go">Generate &amp; start</button><button class="btn" id="generateLink">Generate ${web ? 'link' : 'code'}</button><span id="poolInfo" class="hint"></span></div>
        </div>
        <div class="card">
          <h2>How it's built</h2>
          <p>Slot <i>k</i> gets a problem rated about as hard as #<i>k</i> on the AIMEs from 2015 to 2026, shifted by your setting. Those average 2 for #1, 7 for #8 and 13 for #15.</p>
          <p>Answers are checked automatically. When time runs out the test submits itself. Results feed your progress stats, and you can review each problem afterwards.</p>
          <h3 style="margin-top:16px">Recent mocks</h3>
          ${recentTests('mock')}
          ${web ? '' : '<button class="btn sm" id="openCode">Open code</button>'}
        </div>
      </div>`;
    const segInit = (id, val) => {
      $$('#' + id + ' button', el).forEach((b) => {
        b.classList.toggle('on', String(b.dataset.v) === String(val));
        b.addEventListener('click', () => {
          $$('#' + id + ' button', el).forEach((x) => x.classList.toggle('on', x === b));
          s[id === 'mins' ? 'minutes' : id] = id === 'src' || id === 'format' ? b.dataset.v : +b.dataset.v;
          sync();
        });
      });
    };
    const sync = () => {
      const two = s.format === 'two';
      $('#formatInfo', el).textContent = two ? 'Part 1 is the 8 odd-numbered problems, Part 2 the 7 even-numbered ones. After Part 1 there is a break, and you can\'t go back to it.' : 'All 15 problems at once.';
      const names = two ? { 180: '90 min per part', 90: '45 min per part' } : { 180: '3 hours', 90: '90 min' };
      $$('#mins button', el).forEach((b) => { b.textContent = names[b.dataset.v] || 'Untimed'; });
      $('#yearsBox', el).classList.toggle('hide', s.src === 'other');
      const pool = mockPool(readOpts());
      $('#poolInfo', el).textContent = pool.length.toLocaleString() + ' eligible problems';
    };
    const readOpts = () => ({ format: s.format, src: s.src, curve: +s.curve, y0: +$('#y0', el).value, y1: +$('#y1', el).value, fresh: $('#fresh', el).checked, balance: $('#balance', el).checked, minutes: s.minutes });
    segInit('format', s.format); segInit('src', s.src); segInit('curve', s.curve); segInit('mins', s.minutes);
    ['#y0', '#y1', '#fresh', '#balance'].forEach((q) => $(q, el).addEventListener('change', sync));
    sync();
    $$('.recent-share', el).forEach(cell => T.offerShare(cell, T.get(cell.dataset.test)));
    if (!web) $('#openCode', el).onclick = () => {
      const value = prompt('Paste a shared mock code or link');
      if (value) App.navigate('/mock/' + value.trim().split('#mock-').pop());
    };
    function generate(share) {
      const o = readOpts();
      App.state.settings.mock = o;
      const ids = buildMock(o);
      if (!ids) return;
      if (share) {
        App.save();
        return App.navigate('/mock/' + mockCode({ ids, minutes: o.minutes, twoParts: o.format === 'two' }));
      }
      T.create({ kind: 'mock', title: 'Mock AIME (' + ({ aime: 'AIME', other: 'other contests', all: 'mixed' })[o.src] + (o.curve ? ', ' + (o.curve > 0 ? '+' : '') + o.curve : '') + ')', ids, minutes: o.minutes, aimeFormat: true, meta: o, twoParts: o.format === 'two' });
    }
    $('#go', el).onclick = () => generate(false);
    $('#generateLink', el).onclick = () => generate(true);
  };
  function mockPool(o) {
    return App.P.filter((p) => {
      if (o.exclude?.has(p.i) || (App.plan && App.plan.reserved(p))) return false;
      if (!eligible(p)) return false;
      if (o.src === 'aime' && p.c !== 'AIME') return false;
      if (o.src === 'other' && p.c === 'AIME') return false;
      if (p.c === 'AIME' && (p.y < o.y0 || p.y > o.y1)) return false;
      if (o.fresh && solvedOrTried(p.i)) return false;
      return true;
    });
  }
  function buildMock(o) {
    const pool = mockPool(o);
    const used = new Set();
    const usedPapers = {};
    const topicCount = { A: 0, C: 0, G: 0, N: 0, X: 0 };
    const quota = { A: 4, C: 4, G: 4, N: 3, X: 0 };
    const ids = [];
    for (let k = 0; k < 15; k++) {
      const target = App.AIME_CURVE[k] + o.curve;
      let cands = [];
      for (const w of [1, 1.5, 2.5, 4, 6]) {
        cands = pool.filter((p) => !used.has(p.i) && Math.abs(p.d - target) <= w && (usedPapers[p.q] || 0) < 2);
        if (o.balance) {
          const open = cands.filter((p) => topicCount[p.t] < quota[p.t]);
          if (open.length) cands = open;
        }
        if (cands.length >= 3) break;
      }
      if (!cands.length) { App.toast('Not enough eligible problems. Loosen the filters.'); return null; }
      const pick = cands[Math.floor(Math.random() * cands.length)];
      used.add(pick.i);
      usedPapers[pick.q] = (usedPapers[pick.q] || 0) + 1;
      topicCount[pick.t]++;
      ids.push(pick.i);
    }
    return ids;
  }

  T.buildMock = buildMock;

  function recentTests(kind) {
    const list = App.state.tests.filter((t) => t.kind === kind).slice(0, 6);
    if (!list.length) return '<p class="hint">None yet.</p>';
    return '<table class="tbl"><tbody>' + list.map(t => `
      <tr><td><a href="#/test/${esc(t.id)}">${esc(t.title)}</a>
        <div class="hint">${esc(new Date(t.created).toLocaleDateString())} · ${t.finished ? scoreOf(t).correct + '/' + t.ids.length : 'in progress'}</div>
      </td><td class="num recent-share" data-test="${esc(t.id)}"></td></tr>`).join('') + '</tbody></table>';
  }
  function scoreOf(t) {
    let correct = 0, wrong = 0, unsure = 0, blank = 0;
    t.ids.forEach((id) => {
      const r = t.self[id] || t.results[id];
      if (r === 'c') correct++;
      else if (r === 'w') wrong++;
      else if (r === 'u') unsure++;
      else blank++;
    });
    return { correct, wrong, unsure, blank };
  }
  T.scoreOf = scoreOf;

  // ---------------------------------------------------------------- runner
  function saveEdit(t) {
    if (t.kind === 'mock' || t.meta?.planId) t.edited = Date.now();
    App.save();
  }
  T.view = function (el, id, sub) {
    clearInterval(tick);
    const t = T.get(id);
    if (!t) { el.innerHTML = '<div class="card empty">Test not found.</div>'; return; }
    if (t.finished) return results(el, t);
    const part = partOf(t);
    if (part && !part.started) return breakView(el, t);
    const order = part ? part.k : t.ids.map((_, i) => i);      // the problems open now, as indexes into t.ids
    const left = () => order.filter((i) => !(t.answers[t.ids[i]] || '').trim()).length;
    let k = +(sub || t.cur || 0);
    if (!order.includes(k)) k = order[0];
    const step = (d) => { const to = order[order.indexOf(k) + d]; if (to != null) { k = to; render(); } };
    const isMock = t.kind !== 'paper' || !!t.meta?.planId;
    const render = () => {
      t.cur = k;
      App.save();
      const p = App.byId.get(t.ids[k]);
      const at = order.indexOf(k);
      el.innerHTML = `
        <div class="test-layout">
          <aside class="card test-nav">
            <div class="hint">${esc(t.title)}</div>
            ${part ? '<div class="test-part"><b>Part ' + (t.part + 1) + ' of 2</b> ' + PART_NAMES[t.part] + '</div>' : ''}
            <div class="clock" id="clock">--:--</div>
            <div class="hint" id="clockLbl">${t.minutes ? 'remaining' : 'elapsed'}</div>
            <div class="test-grid" style="margin-top:12px">${order.map((i) => { const x = t.ids[i]; return '<button data-k="' + i + '" class="' + ((t.answers[x] || '').trim() ? 'answered' : '') + (i === k ? ' cur' : '') + '" title="' + (t.flags[x] ? 'flagged' : '') + '">' + (i + 1) + (t.flags[x] ? '⚑' : '') + '</button>'; }).join('')}</div>
            <button class="btn primary" id="submit" style="width:100%;margin-top:14px">${part && !t.part ? 'End Part 1' : 'Submit test'}</button>
            <div id="confirm"></div>
            <p class="hint" style="margin-top:10px"><span id="unanswered">${left()}</span> unanswered. Leaving the page is fine: the clock keeps running and your answers are saved.</p>
          </aside>
          <section>
            <div class="card">
              <div class="row"><h2 style="margin:0">Problem ${k + 1} <span class="muted" style="font-weight:500;font-size:14px">${part ? (at + 1) + ' of ' + order.length + ' in Part ' + (t.part + 1) : 'of ' + t.ids.length}</span></h2>
                <span class="spacer"></span>${isMock ? '' : App.diffBadge(p)}<button class="btn sm ghost" id="flag">${t.flags[p.i] ? '⚑ Flagged' : '⚐ Flag'}</button></div>
              ${isMock ? '' : '<div class="hint" style="margin:4px 0 0">' + esc(App.title(p)) + '</div>'}
              <div style="margin-top:14px" id="stmt">${App.statementHTML(p, p.x && !p.m ? 'text' : 'orig')}</div>
            </div>
            <div class="card" style="margin-top:14px">
              <div class="answer-box">
                <input type="text" id="ans" class="${t.aimeFormat ? 'aime-input' : ''}" placeholder="${t.aimeFormat ? '000' : 'your answer'}" value="${esc(t.answers[p.i] || '')}" autocomplete="off" ${t.aimeFormat ? 'inputmode="numeric" maxlength="3"' : ''}>
                <span class="hint">${t.aimeFormat ? 'Integer 0–999. Saved automatically.' : 'Saved automatically.'} Press Enter for the next problem.</span>
              </div>
              <div class="row" style="margin-top:14px">
                <button class="btn" id="prev" ${at === 0 ? 'disabled' : ''}>← Previous</button><span class="spacer"></span>
                <button class="btn primary" id="next" ${at === order.length - 1 ? 'disabled' : ''}>Next →</button>
              </div>
            </div>
          </section>
        </div>`;
      T.offerShare($('.test-nav', el), t);
      App.renderMath($('#stmt', el));
      const inp = $('#ans', el);
      inp.focus();
      inp.addEventListener('input', () => {
        if (t.aimeFormat) inp.value = inp.value.replace(/[^0-9]/g, '').slice(0, 3);
        t.answers[p.i] = inp.value;
        saveEdit(t);
        const b = $('[data-k="' + k + '"]', el);
        if (b) b.classList.toggle('answered', !!inp.value.trim());
        $('#unanswered', el).textContent = left();
      });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') step(1); });
      $$('[data-k]', el).forEach((b) => b.addEventListener('click', () => { k = +b.dataset.k; render(); }));
      $('#prev', el).addEventListener('click', () => step(-1));
      $('#next', el).addEventListener('click', () => step(1));
      $('#flag', el).addEventListener('click', () => { t.flags[p.i] = t.flags[p.i] ? 0 : 1; saveEdit(t); render(); });
      $('#submit', el).addEventListener('click', () => {
        const first = part && !t.part, n = left();
        $('#confirm', el).innerHTML = '<div class="confirm-bar">' + (n ? n + ' unanswered. ' : '') + (first ? 'You can\'t come back to Part 1. End it?' : 'Submit now?') + '<button class="btn sm primary" id="yes">' + (first ? 'End Part 1' : 'Submit') + '</button><button class="btn sm" id="no">Keep working</button></div>';
        $('#yes', el).onclick = () => done(t, el);
        $('#no', el).onclick = () => { $('#confirm', el).innerHTML = ''; };
      });
      updateClock(t, el);
    };
    render();
    tick = setInterval(() => {
      if (!document.body.contains(el) || !$('#clock', el)) { clearInterval(tick); return; }
      if (updateClock(t, el)) { clearInterval(tick); App.toast(part && !t.part ? 'Time is up. Part 1 is closed.' : 'Time is up. Test submitted.'); done(t, el); }
    }, 500);
    App.keys = null;
  };
  // the current part (or the whole test) is over: go on to the break, or finish
  function done(t, el) {
    const part = partOf(t);
    if (part) {
      part.ended = Date.now();
      if (part.minutes) part.ended = Math.min(part.ended, part.started + part.minutes * 60e3);   // time ran out while away
      if (t.part < t.parts.length - 1) {
        clearInterval(tick);
        t.part++;
        delete t.cur;
        saveEdit(t);
        if (App.current !== '/test/' + t.id) App.navigate('/test/' + t.id); else T.view(el, t.id);
        window.scrollTo(0, 0);
        return;
      }
    }
    finish(t, el);
  }
  // between the parts: Part 1 is closed and its answers are not graded yet; the next clock starts on request
  function breakView(el, t) {
    const next = partOf(t), before = t.parts[t.part - 1];
    const given = before.k.filter((i) => (t.answers[t.ids[i]] || '').trim()).length;
    el.innerHTML = '<div class="card test-break"><div class="hint">' + esc(t.title) + '</div><h1>Break</h1>' +
      '<p>Part ' + t.part + ' is closed: ' + given + ' of ' + before.k.length + ' answered in ' + App.fmtTime((before.ended - before.started) / 1000) + '. You will see how you did after Part 2.</p>' +
      '<div class="clock" id="breakClock">0:00</div><div class="hint">since Part ' + t.part + ' ended</div>' +
      '<p style="margin-top:16px">Part ' + (t.part + 1) + ': ' + next.k.length + ' ' + PART_NAMES[t.part] + (next.minutes ? ', ' + next.minutes + ' minutes' : ', untimed') + '. The clock starts when you press the button.</p>' +
      '<div class="row" style="justify-content:center"><button class="btn primary lg" id="startPart">Start Part ' + (t.part + 1) + '</button></div></div>';
    T.offerShare($('#startPart', el).parentElement, t);
    const show = () => {
      const c = $('#breakClock', el);
      if (!c || !document.body.contains(c)) { clearInterval(tick); return; }
      c.textContent = App.fmtTime((Date.now() - before.ended) / 1000);
    };
    show();
    tick = setInterval(show, 500);
    App.keys = null;
    $('#startPart', el).addEventListener('click', () => { next.started = Date.now(); saveEdit(t); T.view(el, t.id); window.scrollTo(0, 0); });
  }
  function updateClock(t, el) {
    const c = $('#clock', el);
    if (!c) return false;
    const { started, minutes } = partOf(t) || t;
    const el_s = (Date.now() - started) / 1000;
    if (minutes) {
      const left = minutes * 60 - el_s;
      c.textContent = App.fmtTime(left);
      c.classList.toggle('low', left < 300);
      return left <= 0;
    }
    c.textContent = App.fmtTime(el_s);
    return false;
  }
  function finish(t, el) {
    clearInterval(tick);
    t.finished = Date.now();
    t.elapsed = Math.round((t.finished - t.started) / 1000);
    if (t.parts) t.elapsed = Math.round(t.parts.reduce((s, p) => s + (p.ended - p.started), 0) / 1000);   // without the break
    if (t.minutes) t.elapsed = Math.min(t.elapsed, t.minutes * 60);
    t.ids.forEach((id) => {
      const p = App.byId.get(id);
      const ans = (t.answers[id] || '').trim();
      if (!ans) { t.results[id] = ''; return; }
      const v = App.checkAnswer(p, t.aimeFormat ? String(parseInt(ans, 10)) : ans).verdict;
      t.results[id] = v === 'correct' ? 'c' : v === 'wrong' ? 'w' : 'u';
      if (v === 'correct') App.record(id, 'c', null, ans);
      else if (v === 'wrong') App.record(id, 'w', null, ans);
    });
    App.save();
    App.navigate('/test/' + t.id);
    results(el, t);
  }

  function results(el, t) {
    const planLink = App.plan && App.plan.finished(t);
    const sc = scoreOf(t);
    const rows = t.ids.map((id, i) => {
      const p = App.byId.get(id);
      const r = t.self[id] || t.results[id];
      const verdict = r === 'c' ? '<span class="status-pill st-c">Correct</span>' : r === 'w' ? '<span class="status-pill st-w">Wrong</span>' :
        r === 'u' ? '<span class="status-pill st-r">Check</span> <button class="btn sm" data-self="c" data-id="' + id + '">Mine was right</button> <button class="btn sm" data-self="w" data-id="' + id + '">Wrong</button>' :
          '<span class="status-pill st-v">' + (t.kind === 'practice' ? 'Skipped' : 'Blank') + '</span>';
      const off = p.ai && !p.af ? App.imgTag(p.ai, 'stmt-img ans', 'Official answer') : App.answerHTML(p.a || '');
      return '<tr><td class="num">' + (i + 1) + '</td><td><a href="#/p/' + id + '">' + esc(App.shortTitle(p)) + '</a></td><td>' + App.topicChip(p.t) + '</td><td>' + App.diffBadge(p) +
        '</td><td><code>' + esc(t.answers[id] || '') + '</code></td><td>' + off + '</td><td>' + verdict + '</td></tr>';
    }).join('');
    const byTopic = {};
    t.ids.forEach((id) => {
      const p = App.byId.get(id);
      const r = t.self[id] || t.results[id];
      byTopic[p.t] = byTopic[p.t] || [0, 0];
      byTopic[p.t][1]++;
      if (r === 'c') byTopic[p.t][0]++;
    });
    const partRows = (t.parts || []).map((p, i) => '<span><b>Part ' + (i + 1) + '</b> <span class="muted">' + PART_NAMES[i] + '</span> <b>' +
      p.k.filter((q) => (t.self[t.ids[q]] || t.results[t.ids[q]]) === 'c').length + '/' + p.k.length + '</b> <span class="muted">in ' + App.fmtTime((p.ended - p.started) / 1000) + '</span></span>').join('');
    App.setListContext(t.ids, t.title + ' review', '#/test/' + t.id);
    el.innerHTML = `
      <div class="page-head"><div><div class="crumbs"><a href="#/progress">Progress</a> › Test results</div><h1>${esc(t.title)}</h1>
        <p>${new Date(t.created).toLocaleString()} · time used ${App.fmtTime(t.elapsed || 0)}${t.minutes ? ' of ' + t.minutes + ' min' : ''}</p></div>
        <div class="row"><a class="btn" href="#/p/${t.ids[0]}">Review problems →</a>${t.kind === 'mock' ? '<a class="btn primary" href="#/mock">New mock</a>' : t.kind === 'practice' || t.kind === 'drill' ? '<a class="btn primary" href="#/practice">Practise again</a>' : ''}</div></div>
      <div class="grid grid-4">
        <div class="kpi"><div class="score-big">${sc.correct}<span class="muted" style="font-size:1.4rem">/${t.ids.length}</span></div><div class="k">Score</div></div>
        <div class="kpi"><div class="v">${sc.wrong}</div><div class="k">Wrong</div></div>
        <div class="kpi"><div class="v">${sc.blank}</div><div class="k">${t.kind === 'practice' ? 'Skipped' : 'Blank'}</div></div>
        <div class="kpi"><div class="v">${sc.unsure}</div><div class="k">Need your check</div></div>
      </div>
      ${partRows ? '<div class="card" style="margin-top:16px"><div class="row" style="gap:8px 28px" id="partRows">' + partRows + '</div></div>' : ''}
      <div class="card" style="margin-top:16px"><div class="row">${Object.keys(byTopic).map((k) => App.topicChip(k) + ' <b>' + byTopic[k][0] + '/' + byTopic[k][1] + '</b>').join(' &nbsp; ')}</div></div>
      <div class="card" style="margin-top:16px;overflow-x:auto">
        <table class="tbl"><thead><tr><th class="num">#</th><th>Problem</th><th>Topic</th><th>Difficulty</th><th>Your answer</th><th>Official</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table>
      </div>`;
    T.offerShare($('.page-head .row', el), t);
    if (planLink) el.insertAdjacentHTML('afterbegin', planLink);
    App.renderMath(el);
    $$('[data-self]', el).forEach((b) => b.addEventListener('click', () => {
      t.self[b.dataset.id] = b.dataset.self;
      App.record(b.dataset.id, b.dataset.self, null, t.answers[b.dataset.id]);
      App.save();
      results(el, t);
    }));
  }
})();
