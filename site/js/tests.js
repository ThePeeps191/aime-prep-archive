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

  T.create = function ({ kind, title, ids, minutes, aimeFormat, meta }) {
    const t = {
      id: 't' + Date.now().toString(36), kind, title, ids, minutes: minutes || 0, aimeFormat: !!aimeFormat,
      created: Date.now(), started: Date.now(), finished: null, answers: {}, flags: {}, results: {}, self: {}, meta: meta || {},
    };
    App.state.tests.unshift(t);
    App.state.tests = App.state.tests.slice(0, 200);
    App.save();
    App.navigate('/test/' + t.id);
  };
  T.get = (id) => App.state.tests.find((t) => t.id === id);

  // ---------------------------------------------------------------- mock builder
  T.mockView = function (el) {
    const s = App.state.settings.mock || { src: 'aime', curve: 0, y0: 1983, y1: 2026, fresh: true, balance: true, minutes: 180 };
    const aimeYears = App.CONTESTS.AIME ? App.CONTESTS.AIME.years : [1983, 2026];
    el.innerHTML = `
      <div class="page-head"><div><h1>Mock AIME</h1><p>15 problems with integer answers 000–999, rising in difficulty like a real AIME, under a 3-hour clock.</p></div>
        <a class="btn" href="#/papers/AIME">Or sit a real past AIME →</a></div>
      <div class="grid grid-2">
        <div class="card builder">
          <div class="field"><span>Problem source</span>
            <div class="seg" id="src">
              <button data-v="aime">Real AIME problems</button><button data-v="other">Other contests</button><button data-v="all">Everything</button>
            </div>
            <span class="hint" style="text-transform:none;letter-spacing:0;font-weight:400">"Other contests" uses HMMT/PUMaC/CMIMC/BMT/SMT/HK problems whose official answer is an integer from 0 to 999.</span>
          </div>
          <div class="field"><span>Difficulty</span>
            <div class="seg" id="curve"><button data-v="-0.75">Easier</button><button data-v="0">Real AIME curve</button><button data-v="0.5">Harder</button><button data-v="1">Brutal</button></div>
          </div>
          <div class="field" id="yearsBox"><span>AIME years to draw from</span>
            <div class="range-row"><input type="number" id="y0" min="${aimeYears[0]}" max="${aimeYears[1]}" value="${s.y0}"><input type="number" id="y1" min="${aimeYears[0]}" max="${aimeYears[1]}" value="${s.y1}"></div>
          </div>
          <div class="field"><span>Time limit</span>
            <div class="seg" id="mins"><button data-v="180">3 hours</button><button data-v="90">90 min</button><button data-v="0">Untimed</button></div>
          </div>
          <label class="check"><input type="checkbox" id="fresh" ${s.fresh ? 'checked' : ''}> Only problems I haven't attempted</label>
          <label class="check"><input type="checkbox" id="balance" ${s.balance ? 'checked' : ''}> Balance topics (≈4 algebra, 4 combinatorics, 4 geometry, 3 number theory)</label>
          <div class="row" style="margin-top:16px"><button class="btn primary lg" id="go">Generate &amp; start</button><span id="poolInfo" class="hint"></span></div>
        </div>
        <div class="card">
          <h2>How it's built</h2>
          <p>Slot <i>k</i> gets a problem whose rated difficulty is close to that of AIME problem <i>k</i>, shifted by your setting. The scale runs from about 3.0 for #1 to 6.5 for #15.</p>
          <p>Answers are checked automatically. When time runs out the test submits itself. Results feed your progress stats, and you can review each problem afterwards.</p>
          <h3 style="margin-top:16px">Recent mocks</h3>
          ${recentTests('mock')}
        </div>
      </div>`;
    const segInit = (id, val) => {
      $$('#' + id + ' button', el).forEach((b) => {
        b.classList.toggle('on', String(b.dataset.v) === String(val));
        b.addEventListener('click', () => {
          $$('#' + id + ' button', el).forEach((x) => x.classList.toggle('on', x === b));
          s[id === 'mins' ? 'minutes' : id] = id === 'src' ? b.dataset.v : +b.dataset.v;
          sync();
        });
      });
    };
    const sync = () => {
      $('#yearsBox', el).classList.toggle('hide', s.src === 'other');
      const pool = mockPool(readOpts());
      $('#poolInfo', el).textContent = pool.length.toLocaleString() + ' eligible problems';
    };
    const readOpts = () => ({ src: s.src, curve: +s.curve, y0: +$('#y0', el).value, y1: +$('#y1', el).value, fresh: $('#fresh', el).checked, balance: $('#balance', el).checked, minutes: s.minutes });
    segInit('src', s.src); segInit('curve', s.curve); segInit('mins', s.minutes);
    ['#y0', '#y1', '#fresh', '#balance'].forEach((q) => $(q, el).addEventListener('change', sync));
    sync();
    $('#go', el).addEventListener('click', () => {
      const o = readOpts();
      App.state.settings.mock = o;
      const ids = buildMock(o);
      if (!ids) return;
      T.create({ kind: 'mock', title: 'Mock AIME (' + ({ aime: 'AIME', other: 'other contests', all: 'mixed' })[o.src] + (o.curve ? ', ' + (o.curve > 0 ? '+' : '') + o.curve : '') + ')', ids, minutes: o.minutes, aimeFormat: true, meta: o });
    });
  };
  function mockPool(o) {
    return App.P.filter((p) => {
      if (!p.af || (p.f && /[pe]/.test(p.f))) return false;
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
      for (const w of [0.3, 0.5, 0.8, 1.2, 2]) {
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

  function recentTests(kind) {
    const list = App.state.tests.filter((t) => t.kind === kind).slice(0, 6);
    if (!list.length) return '<p class="hint">None yet.</p>';
    return '<table class="tbl"><tbody>' + list.map((t) => '<tr><td><a href="#/test/' + t.id + '">' + esc(new Date(t.created).toLocaleDateString()) + '</a></td><td>' + esc(t.title) +
      '</td><td class="num">' + (t.finished ? scoreOf(t).correct + '/' + t.ids.length : '<span class="muted">in progress</span>') + '</td></tr>').join('') + '</tbody></table>';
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
  T.view = function (el, id, sub) {
    clearInterval(tick);
    const t = T.get(id);
    if (!t) { el.innerHTML = '<div class="card empty">Test not found.</div>'; return; }
    if (t.finished) return results(el, t);
    let k = Math.min(t.ids.length - 1, Math.max(0, +(sub || t.cur || 0)));
    const isMock = t.kind !== 'paper';
    const render = () => {
      t.cur = k;
      App.save();
      const p = App.byId.get(t.ids[k]);
      const unanswered = t.ids.filter((x) => !(t.answers[x] || '').trim()).length;
      el.innerHTML = `
        <div class="test-layout">
          <aside class="card test-nav">
            <div class="hint">${esc(t.title)}</div>
            <div class="clock" id="clock">--:--</div>
            <div class="hint" id="clockLbl">${t.minutes ? 'remaining' : 'elapsed'}</div>
            <div class="test-grid" style="margin-top:12px">${t.ids.map((x, i) => '<button data-k="' + i + '" class="' + ((t.answers[x] || '').trim() ? 'answered' : '') + (i === k ? ' cur' : '') + '" title="' + (t.flags[x] ? 'flagged' : '') + '">' + (i + 1) + (t.flags[x] ? '⚑' : '') + '</button>').join('')}</div>
            <button class="btn primary" id="submit" style="width:100%;margin-top:14px">Submit test</button>
            <div id="confirm"></div>
            <p class="hint" style="margin-top:10px">${unanswered} unanswered. Leaving the page is fine: the clock keeps running and your answers are saved.</p>
          </aside>
          <section>
            <div class="card">
              <div class="row"><h2 style="margin:0">Problem ${k + 1} <span class="muted" style="font-weight:500;font-size:14px">of ${t.ids.length}</span></h2>
                <span class="spacer"></span>${isMock ? '' : App.diffBadge(p.d)}<button class="btn sm ghost" id="flag">${t.flags[p.i] ? '⚑ Flagged' : '⚐ Flag'}</button></div>
              ${isMock ? '' : '<div class="hint" style="margin:4px 0 0">' + esc(App.title(p)) + '</div>'}
              <div style="margin-top:14px" id="stmt">${App.statementHTML(p, p.x && !p.m ? 'text' : 'orig')}</div>
            </div>
            <div class="card" style="margin-top:14px">
              <div class="answer-box">
                <input type="text" id="ans" class="${t.aimeFormat ? 'aime-input' : ''}" placeholder="${t.aimeFormat ? '000' : 'your answer'}" value="${esc(t.answers[p.i] || '')}" autocomplete="off" ${t.aimeFormat ? 'inputmode="numeric" maxlength="3"' : ''}>
                <span class="hint">${t.aimeFormat ? 'Integer 0–999. Saved automatically.' : 'Saved automatically.'} Press Enter for the next problem.</span>
              </div>
              <div class="row" style="margin-top:14px">
                <button class="btn" id="prev" ${k === 0 ? 'disabled' : ''}>← Previous</button><span class="spacer"></span>
                <button class="btn primary" id="next" ${k === t.ids.length - 1 ? 'disabled' : ''}>Next →</button>
              </div>
            </div>
          </section>
        </div>`;
      App.renderMath($('#stmt', el));
      const inp = $('#ans', el);
      inp.focus();
      inp.addEventListener('input', () => {
        if (t.aimeFormat) inp.value = inp.value.replace(/[^0-9]/g, '').slice(0, 3);
        t.answers[p.i] = inp.value;
        App.save();
        const b = $('[data-k="' + k + '"]', el);
        if (b) b.classList.toggle('answered', !!inp.value.trim());
      });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && k < t.ids.length - 1) { k++; render(); } });
      $$('[data-k]', el).forEach((b) => b.addEventListener('click', () => { k = +b.dataset.k; render(); }));
      $('#prev', el).addEventListener('click', () => { if (k > 0) { k--; render(); } });
      $('#next', el).addEventListener('click', () => { if (k < t.ids.length - 1) { k++; render(); } });
      $('#flag', el).addEventListener('click', () => { t.flags[p.i] = t.flags[p.i] ? 0 : 1; App.save(); render(); });
      $('#submit', el).addEventListener('click', () => {
        const left = t.ids.filter((x) => !(t.answers[x] || '').trim()).length;
        $('#confirm', el).innerHTML = '<div class="confirm-bar">' + (left ? left + ' unanswered. ' : '') + 'Submit now?<button class="btn sm primary" id="yes">Submit</button><button class="btn sm" id="no">Keep working</button></div>';
        $('#yes', el).onclick = () => finish(t, el);
        $('#no', el).onclick = () => { $('#confirm', el).innerHTML = ''; };
      });
      updateClock(t, el);
    };
    render();
    tick = setInterval(() => {
      if (!document.body.contains(el) || !$('#clock', el)) { clearInterval(tick); return; }
      if (updateClock(t, el)) { clearInterval(tick); finish(t, el); App.toast('Time is up. Test submitted.'); }
    }, 500);
    App.keys = null;
  };
  function updateClock(t, el) {
    const c = $('#clock', el);
    if (!c) return false;
    const el_s = (Date.now() - t.started) / 1000;
    if (t.minutes) {
      const left = t.minutes * 60 - el_s;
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
    if (t.minutes) t.elapsed = Math.min(t.elapsed, t.minutes * 60);
    t.ids.forEach((id) => {
      const p = App.byId.get(id);
      const ans = (t.answers[id] || '').trim();
      if (!ans) { t.results[id] = ''; return; }
      const v = App.checkAnswer(p, t.aimeFormat ? String(parseInt(ans, 10)) : ans).verdict;
      t.results[id] = v === 'correct' ? 'c' : v === 'wrong' ? 'w' : 'u';
      if (v === 'correct') App.record(id, 'c');
      else if (v === 'wrong') App.record(id, 'w');
    });
    App.save();
    App.navigate('/test/' + t.id);
    results(el, t);
  }

  function results(el, t) {
    const sc = scoreOf(t);
    const rows = t.ids.map((id, i) => {
      const p = App.byId.get(id);
      const r = t.self[id] || t.results[id];
      const verdict = r === 'c' ? '<span class="status-pill st-c">Correct</span>' : r === 'w' ? '<span class="status-pill st-w">Wrong</span>' :
        r === 'u' ? '<span class="status-pill st-r">Check</span> <button class="btn sm" data-self="c" data-id="' + id + '">Mine was right</button> <button class="btn sm" data-self="w" data-id="' + id + '">Wrong</button>' :
          '<span class="status-pill st-v">' + (t.kind === 'practice' ? 'Skipped' : 'Blank') + '</span>';
      const off = p.ai && !p.af ? App.imgTag(p.ai, 'stmt-img ans', 'Official answer') : App.answerHTML(p.a || '');
      return '<tr><td class="num">' + (i + 1) + '</td><td><a href="#/p/' + id + '">' + esc(App.shortTitle(p)) + '</a></td><td>' + App.topicChip(p.t) + '</td><td>' + App.diffBadge(p.d) +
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
      <div class="card" style="margin-top:16px"><div class="row">${Object.keys(byTopic).map((k) => App.topicChip(k) + ' <b>' + byTopic[k][0] + '/' + byTopic[k][1] + '</b>').join(' &nbsp; ')}</div></div>
      <div class="card" style="margin-top:16px;overflow-x:auto">
        <table class="tbl"><thead><tr><th class="num">#</th><th>Problem</th><th>Topic</th><th>Difficulty</th><th>Your answer</th><th>Official</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table>
      </div>`;
    App.renderMath(el);
    $$('[data-self]', el).forEach((b) => b.addEventListener('click', () => {
      t.self[b.dataset.id] = b.dataset.self;
      App.record(b.dataset.id, b.dataset.self);
      App.save();
      results(el, t);
    }));
  }
})();
