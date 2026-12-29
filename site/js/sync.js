/* sync.js: keep progress in the viewer's private claude.ai storage when the page is hosted.
 *
 * localStorage stays the working copy (fast, offline). When the `db` capability is available,
 * progress is mirrored to documents under data/users/<viewer id>/, which only that viewer can read:
 *   meta            what was deleted (App.mergeDeleted) and the book chapters ticked off (App.mergeChapters)
 *   tests           the 60 most recent tests
 *   att-<C>-<dec>   attempts for contest C, years dec..dec+9 (keeps every document far below 256 KiB)
 * On load each document is read once and merged (App.mergeAttempt per problem, tests are unioned);
 * afterwards only changed documents are written, one write at a time, a few seconds after a change.
 */
(function () {
  'use strict';
  const App = window.App;
  const S = (App.sync = { status: 'local', detail: '' });
  let db = null;
  let base = '';
  let ready = false;
  const written = {};     // shard -> JSON last known to be stored
  const readAt = {};      // shard -> time of last confirmed read
  let timer = null;
  let busy = Promise.resolve();

  function setStatus(s, detail) {
    S.status = s;
    S.detail = detail || '';
    const el = document.getElementById('syncStatus');
    if (el) el.textContent = S.text();
  }
  S.text = function () {
    return {
      local: 'Saved in this browser only.',
      connecting: 'Connecting to your claude.ai storage…',
      synced: 'Synced to your claude.ai account. It follows you to other devices.',
      offline: 'Saved in this browser; your claude.ai storage is unreachable right now.',
      error: 'Saved in this browser; syncing stopped: ' + S.detail,
    }[S.status] || '';
  };

  function shardOf(id) {
    const p = App.byId.get(id);
    if (!p) return 'att-other';
    return 'att-' + p.c + '-' + Math.floor(p.y / 10) * 10;
  }
  function shardNames() {
    const names = new Set(['meta', 'tests', 'att-other']);
    App.P.forEach((p) => names.add('att-' + p.c + '-' + Math.floor(p.y / 10) * 10));
    return [...names];
  }
  function build(name) {
    const st = App.state;
    if (name === 'meta') return { deleted: App.deletions(), chapters: st.chapters || {} };
    if (name === 'tests') return { tests: (st.tests || []).slice(0, 60) };
    const a = {};
    for (const [id, v] of Object.entries(st.attempts || {})) {
      if (shardOf(id) !== name) continue;
      const c = { s: v.s, t: v.t || 0 };
      if (v.n) c.n = v.n;
      if (v.star) c.star = 1;
      if (v.starAt) c.starAt = v.starAt;
      if (v.note) c.note = String(v.note).slice(0, 2000);
      if (v.noteAt) c.noteAt = v.noteAt;
      if (v.solvedAt) c.solvedAt = v.solvedAt;
      if (v.rv) c.rv = v.rv;
      if (v.first) c.first = v.first;
      if (v.h && v.h.length) c.h = v.h;
      a[id] = c;
    }
    return { a };
  }
  function merge(name, body) {
    const st = App.state;
    let changed = false;
    if (!body) return false;
    const gone = App.deletions();
    if (name === 'meta') {
      changed = App.mergeDeleted(body.deleted);
      if (App.mergeChapters(body.chapters)) changed = true;
    } else if (name === 'tests') {
      const have = new Map(st.tests.map((t) => [t.id, t]));
      for (const t of body.tests || []) {
        if (gone.tests[t.id]) continue;
        const mine = have.get(t.id);
        if (!mine || (t.finished && !mine.finished)) {
          if (mine) st.tests.splice(st.tests.indexOf(mine), 1);
          st.tests.push(JSON.parse(JSON.stringify(t)));
          changed = true;
        }
      }
      if (changed) st.tests.sort((x, y) => y.created - x.created);
    } else {
      for (const [id, v] of Object.entries(body.a || {})) {
        const mine = st.attempts[id];
        const m = App.mergeAttempt(mine, App.scrubAttempt(v, gone.attempts[id]));
        if (!mine || JSON.stringify(m) !== JSON.stringify(mine)) {
          st.attempts[id] = m;
          changed = true;
        }
      }
    }
    return changed;
  }

  async function readShard(name) {
    const snap = await db.doc(base + name).get();
    if (snap.exists) merge(name, snap.data());
    // a missing document only counts as "nothing stored" when the store confirmed it
    if (snap.exists || !snap.metadata.fromCache) {
      readAt[name] = Date.now();
      if (snap.exists) written[name] = JSON.stringify(snap.data());
    }
    return snap;
  }

  async function flush() {
    if (!ready) return;
    for (const name of shardNames()) {
      const body = build(name);
      const json = JSON.stringify(body);
      if (json === written[name]) continue;
      if (json === '{"a":{}}' && written[name] === undefined) continue;  // nothing to store yet
      try {
        // re-read before overwriting if another device may have written meanwhile
        if (!readAt[name] || Date.now() - readAt[name] > 60000) {
          await readShard(name);
          if (!readAt[name]) continue;               // store not confirmed: don't risk overwriting
        }
        const fresh = build(name);
        const freshJson = JSON.stringify(fresh);
        if (freshJson === written[name]) continue;
        await db.doc(base + name).set(fresh);
        written[name] = freshJson;
        readAt[name] = Date.now();
        setStatus('synced');
      } catch (e) {
        const code = e && e.code;
        if (code === 'not_granted' || code === 'invalid_argument' || code === 'revoked' || code === 'capability_disabled' || code === 'capability_removed') {
          ready = false;
          setStatus('local');
        } else if (code === 'quota_exceeded') {
          ready = false;
          setStatus('error', 'storage is full. Export a backup from this page.');
        } else {
          setStatus('offline');
        }
        return;
      }
    }
  }
  S.schedule = function () {
    if (!ready) return;
    clearTimeout(timer);
    timer = setTimeout(() => { busy = busy.then(flush, flush); }, 3000);
  };

  S.start = async function () {
    if (!App.HOSTED || !window.claude || typeof window.claude.use !== 'function') return;
    setStatus('connecting');
    try {
      const [d, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!d || !user) { setStatus('local'); return; }
      const uid = await user.id();
      if (!uid) { setStatus('local'); return; }
      db = d;
      base = 'data/users/' + uid + '/';
      const names = shardNames();
      const timeout = new Promise((_, rej) => setTimeout(() => rej({ code: 'timeout' }), 12000));
      const before = JSON.stringify([App.state.attempts, App.state.tests.length, App.state.chapters]);
      await Promise.race([Promise.all(names.map((n) => readShard(n))), timeout]);
      ready = true;
      setStatus('synced');
      const after = JSON.stringify([App.state.attempts, App.state.tests.length, App.state.chapters]);
      if (after !== before) {
        App.saveLocal();
        App.route();               // show progress merged from other devices
      }
      S.schedule();
    } catch (e) {
      // unreachable or refused: keep working from this browser, try writing later
      ready = Object.keys(readAt).length > 0;
      setStatus(e && e.code === 'timeout' ? 'offline' : 'local');
    }
  };
})();
