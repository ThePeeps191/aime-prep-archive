/* serversync.js: keep progress on the site's own server when it runs on Vercel (api/progress.js).
 *
 * localStorage stays the working copy (fast, works offline). On load the server copy for the signed-in
 * user is merged in; afterwards the whole progress (attempts, tests, deletions, chapter ticks) is sent a few
 * seconds after each change, and the server merges it with what it has (per problem see App.mergeAttempt in
 * core.js; tests are unioned; deletions are remembered, see App.mergeDeleted), so two devices don't overwrite
 * each other. Settings and an unfinished Practice session
 * stay per browser.
 * Inactive on the claude.ai copy (js/sync.js handles that), from file://, and where there is no API
 * (e.g. a plain local http server): it then leaves "Saved in this browser only".
 */
(function () {
  'use strict';
  const App = window.App;
  if (App.HOSTED || !/^https?:$/.test(location.protocol)) return;

  const API = 'api/progress';
  const S = (App.sync = { status: 'local', detail: '', user: '' });
  let ready = false;
  let timer = null;
  let busy = Promise.resolve();
  let lastSent = '';

  function setStatus(s, detail) {
    S.status = s;
    S.detail = detail || '';
    const el = document.getElementById('syncStatus');
    if (el) el.textContent = S.text();
  }
  S.text = function () {
    return {
      local: 'Saved in this browser only.',
      connecting: 'Connecting to the server…',
      synced: 'Saved to the server for ' + S.user + ', so it follows you to other devices.',
      offline: 'Saved in this browser; the server is unreachable right now. It will retry.',
      error: 'Saved in this browser; server sync is off: ' + S.detail,
    }[S.status] || '';
  };

  function build() {
    const st = App.state;
    const attempts = {};
    for (const [id, v] of Object.entries(st.attempts || {})) {
      const c = { s: v.s, t: v.t || 0 };
      if (v.n) c.n = v.n;
      if (v.first) c.first = v.first;
      if (v.star) c.star = 1;
      if (v.starAt) c.starAt = v.starAt;
      if (v.note) c.note = String(v.note).slice(0, 2000);
      if (v.noteAt) c.noteAt = v.noteAt;
      if (v.solvedAt) c.solvedAt = v.solvedAt;
      if (v.rv) c.rv = v.rv;
      if (v.lastTime) c.lastTime = v.lastTime;
      if (v.h && v.h.length) c.h = v.h;
      attempts[id] = c;
    }
    return { attempts, plan: st.plan, tests: (st.tests || []).slice(0, 200), deleted: App.deletions(), chapters: st.chapters || {} };
  }

  // same rules as the server (lib/progress.js); returns true if local progress changed
  function mergeIn(prog) {
    const st = App.state;
    if (!prog) return false;
    let changed = App.mergeDeleted(prog.deleted);
    if (App.mergeChapters(prog.chapters)) changed = true;
    if (App.plan.merge(prog.plan)) changed = true;
    const gone = App.deletions();
    for (const [id, v] of Object.entries(prog.attempts || {})) {
      const mine = st.attempts[id];
      const m = App.mergeAttempt(mine, App.scrubAttempt(v, gone.attempts[id]));
      if (!mine || JSON.stringify(m) !== JSON.stringify(mine)) { st.attempts[id] = m; changed = true; }
    }
    const have = new Map(st.tests.map((t) => [t.id, t]));
    let testsChanged = false;
    for (const t of prog.tests || []) {
      if (gone.tests[t.id]) continue;
      const mine = have.get(t.id);
      if (!mine || (t.finished && !mine.finished) || PlanData.newerTest(t, mine)) {
        if (mine) st.tests.splice(st.tests.indexOf(mine), 1);
        st.tests.push(t);
        testsChanged = true;
      }
    }
    if (testsChanged) {
      st.tests.sort((x, y) => (y.created || 0) - (x.created || 0));
      st.tests = st.tests.slice(0, 200);
      changed = true;
    }
    return changed;
  }

  async function request(method, body, query) {
    const r = await fetch(API + (query || ''), {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await r.json(); } catch (e) { /* not JSON */ }
    return { status: r.status, data };
  }

  function handleFailure(res) {
    if (res.status === 503 && res.data && res.data.error === 'storage_not_configured') {
      ready = false;
      setStatus('error', 'storage is not set up on the server yet.');
    } else if (res.status === 409) {
      schedule(1000 + Math.random() * 2000);       // the server was busy with another device's save
    } else if (res.status === 401) {
      ready = false;
      setStatus('error', 'you are signed out.');
      location.replace('login.html' + (location.hash.startsWith('#mock-') ? location.hash : ''));
    } else {
      setStatus('offline');
    }
  }

  async function push(replace) {
    const progress = build();
    const json = JSON.stringify(progress);
    if (!replace && json === lastSent) return;
    let res;
    try {
      res = await request('PUT', { progress }, replace ? '?replace=1' : '');
    } catch (e) { setStatus('offline'); schedule(30000); return; }
    if (res.status !== 200 || !res.data) {
      handleFailure(res);
      if (res.status !== 409 && S.status === 'offline') schedule(30000);
      return;
    }
    lastSent = json;
    S.user = res.data.user || S.user;
    const beforeMerge = JSON.stringify(build());
    if (mergeIn(res.data.progress)) {           // another device added something meanwhile
      App.saveLocal();
      // Changes made while PUT was in flight must still reach the next save.
      if (beforeMerge !== json) schedule(500);
      else lastSent = JSON.stringify(build());
      if (/^\/(plan|progress|$)/.test(App.current)) App.route();
    }
    setStatus('synced');
  }

  function schedule(delay) {
    if (!ready) return;
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; busy = busy.then(() => push(false)); }, delay == null ? 3000 : delay);
  }
  S.schedule = () => schedule();
  // Progress -> Reset: make the server copy match the (now empty) local one instead of merging it back
  S.replace = function () {
    if (!ready) return Promise.resolve();
    clearTimeout(timer);
    busy = busy.then(() => push(true));
    return busy;
  };

  // fetch what other devices saved; re-render unless the student may be typing an answer
  let lastPull = 0;
  async function pull() {
    if (!ready || Date.now() - lastPull < 15000) return;
    lastPull = Date.now();
    let res;
    try { res = await request('GET'); } catch (e) { setStatus('offline'); return; }
    if (res.status !== 200 || !res.data) { handleFailure(res); return; }
    if (mergeIn(res.data.progress)) {
      App.saveLocal();
      if (!/^\/(p\/|practice|test\/)/.test(App.current || '')) App.route();
    }
    setStatus('synced');
  }

  // tab hidden or closed: send pending changes (best effort); tab shown again: pick up other devices' work
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && timer) {
      clearTimeout(timer);
      timer = null;
      busy = busy.then(() => push(false));
    } else if (document.visibilityState === 'visible') {
      busy = busy.then(pull);
    }
  });

  // local progress belongs to whoever signed in last on this browser; never mix two accounts
  const OWNER = 'aimeprep.syncUser';
  function clearLocalProgress() {
    delete App.state.plan;
    App.state.attempts = {}; App.state.tests = []; App.state.deleted = {}; App.state.chapters = {};
    App.saveLocal();
    try { localStorage.removeItem('aimeprep.practice'); } catch (e) { /* ignore */ }
  }
  function owner(v) {
    try { if (v === undefined) return localStorage.getItem(OWNER); if (v) localStorage.setItem(OWNER, v); else localStorage.removeItem(OWNER); } catch (e) { return null; }
    return null;
  }

  function addSignOut() {
    const tools = document.querySelector('.topbar-tools');
    if (!tools || document.getElementById('signOutBtn')) return;
    const b = document.createElement('button');
    b.className = 'icon-btn';
    b.id = 'signOutBtn';
    b.textContent = 'Sign out';
    b.title = 'Signed in as ' + S.user;
    b.addEventListener('click', async () => {
      b.disabled = true;
      clearTimeout(timer);
      timer = null;
      try { await (busy = busy.then(() => push(false))); } catch (e) { /* keep going */ }
      try { await fetch('api/auth', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: '{"action":"logout"}' }); } catch (e) { /* ignore */ }
      ready = false;
      clearLocalProgress();
      owner(null);
      location.replace('login.html');
    });
    tools.insertBefore(b, tools.firstChild);
  }

  S.start = async function () {
    setStatus('connecting');
    let res;
    try {
      res = await request('GET');
    } catch (e) { setStatus('offline'); return; }
    if (res.status === 404) { setStatus('local'); return; }   // no server API here: static hosting only
    if (res.status !== 200 || !res.data) { handleFailure(res); return; }
    S.user = res.data.user || '';
    const prev = owner();
    if (prev && prev !== S.user) clearLocalProgress();   // someone else's progress from an earlier sign-in
    owner(S.user);
    ready = true;
    addSignOut();
    const changed = mergeIn(res.data.progress) || (prev && prev !== S.user);
    if (changed) {
      App.saveLocal();
      App.route();                                // show progress merged from other devices
    }
    setStatus('synced');
    schedule(500);                                // upload anything only this browser had
  };
})();
