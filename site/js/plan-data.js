// Shared by file:// classic scripts and the server progress module. No DOM or storage.
(function () {
  'use strict';
  const LIMIT = 256 * 1024;
  const object = v => v && typeof v === 'object' && !Array.isArray(v);
  const stamp = t => Number.isSafeInteger(t) && Math.abs(t) < 8640000000000000;
  const validId = s => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(s);
  const kinds = {
    read: ['sections'], problem: ['problem', 'blind'], mock: ['paper', 'source'],
    review: ['paper'], practice: ['topic'], note: [],
  };

  // Imported strings are plain text. Destinations are typed archive references, never URLs.
  function validate(file) {
    let where = 'Plan';
    function check(ok, msg) { if (!ok) throw new Error(where + ' — ' + msg); }
    function shape(v, fields) {
      check(object(v), 'expected an object.');
      for (const k of Object.keys(v)) check(fields.includes(k), 'unexpected field “' + k.slice(0, 40) + '”.');
    }
    function label(s, n) {
      check(typeof s === 'string' && s.trim() && s.length <= n, 'expected text of 1–' + n + ' characters.');
    }
    shape(file, ['version', 'title', 'description', 'days']);
    check(file.version === 1, 'unsupported version.');
    label(file.title, 100);
    if (file.description !== undefined) label(file.description, 500);
    check(Array.isArray(file.days) && file.days.length && file.days.length <= 366, 'expected 1–366 days.');
    const ids = new Set();
    let previous = '', total = 0;
    for (const [i, d] of file.days.entries()) {
      where = 'Day ' + (i + 1);
      shape(d, ['date', 'title', 'focus', 'tasks']);
      const date = new Date(d.date + 'T00:00:00Z');
      check(typeof d.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(d.date) && Number.isFinite(+date)
        && date.toISOString().slice(0, 10) === d.date && d.date > previous, 'use unique dates in chronological order.');
      previous = d.date;
      label(d.title, 120);
      if (d.focus !== undefined) label(d.focus, 500);
      check(Array.isArray(d.tasks) && d.tasks.length && d.tasks.length <= 32, 'expected 1–32 tasks.');
      let minutes = 0;
      for (const [j, t] of d.tasks.entries()) {
        where = d.date + ', task ' + (j + 1);
        check(object(t) && typeof t.type === 'string' && Object.hasOwn(kinds, t.type), 'unknown activity.');
        shape(t, ['id', 'title', 'type', 'minutes', 'detail', 'optional', ...kinds[t.type]]);
        check(t.optional === undefined || typeof t.optional === 'boolean', 'invalid optional flag.');
        if (t.id !== undefined) {
          check(validId(t.id) && !ids.has(t.id), 'invalid or duplicate task ID.');
          ids.add(t.id);
        }
        label(t.title, 120);
        if (t.detail !== undefined) label(t.detail, 500);
        check(Number.isInteger(t.minutes) && t.minutes >= 0 && t.minutes <= 1440, 'invalid minutes.');
        minutes += t.minutes;
        if (t.type === 'read') check(Array.isArray(t.sections) && t.sections.length && t.sections.length <= 12
          && t.sections.every(s => typeof s === 'string' && /^\d{1,3}\.\d{1,3}$/.test(s)), 'invalid book sections.');
        if (t.type === 'problem') check(validId(t.problem) && (t.blind === undefined || typeof t.blind === 'boolean'), 'invalid problem.');
        if (t.paper !== undefined) check(validId(t.paper), 'invalid paper.');
        if (t.type === 'mock') {
          check(t.minutes > 0 && (t.paper || t.minutes % 2 === 0), 'specify a positive duration, even for split mocks.');
          check(t.paper ? !t.source : ['aime', 'other', 'all'].includes(t.source), 'choose one paper or a random source.');
        }
        if (t.topic !== undefined) check(['A', 'C', 'G', 'N', 'X'].includes(t.topic), 'unknown topic.');
      }
      check(d.tasks.some(t => !t.optional), 'keep at least one core task.');
      total += d.tasks.length;
      check(minutes <= 1440 && total <= 2000, 'too many minutes in one day or more than 2,000 tasks.');
    }
    check(new TextEncoder().encode(JSON.stringify(file)).length <= LIMIT, 'file exceeds 256 KB.');
    return file;
  }

  // A plan replacement/removal is a new generation. Checks from older generations
  // cannot mark a new schedule done. Negative timestamps encode explicit undo/off.
  function clean(p) {
    if (!object(p) || !stamp(p.toggle) || !stamp(p.at) || p.at < 0 || !validId(p.id)) return null;
    let file = null;
    if (p.file !== null) {
      try { file = validate(p.file); } catch { return null; }
    }
    const checks = {};
    if (file && file.days.some(d => d.tasks.some(t => !t.id))) return null;
    if (object(p.checks) && file) file.days.forEach(d => d.tasks.forEach(task => {
      const key = 't-' + task.id, t = p.checks[key];
      if (stamp(t) && t) checks[key] = t;
    }));
    return { id: p.id, at: p.at, toggle: p.toggle, file, checks };
  }
  function later(a, b) {
    return Math.abs(a) === Math.abs(b) ? Math.min(a, b) : Math.abs(a) > Math.abs(b) ? a : b;
  }
  function merge(a, b) {
    if (!a || !b) return a || b || null;
    // An edit preserves task IDs. A replacement changes the plan ID.
    const plan = a.at !== b.at ? (a.at > b.at ? a : b)
      : a.id !== b.id ? (a.id > b.id ? a : b)
      : JSON.stringify(a.file) > JSON.stringify(b.file) ? a : b;
    const checks = { ...plan.checks };
    if (a.id === b.id && plan.file) {
      for (const d of plan.file.days) for (const task of d.tasks) {
        const k = 't-' + task.id;
        const t = later(a.checks[k] || 0, b.checks[k] || 0);
        if (t) checks[k] = t;
      }
    }
    return { ...plan, toggle: later(a.toggle, b.toggle), checks };
  }
  // An unfinished mock or plan test can be resumed on another device. A stale
  // device can neither unsubmit a test nor reopen its closed first part.
  function newerTest(t, mine) {
    if (!mine || mine.finished) return false;
    if (t.meta?.planId !== mine.meta?.planId) return false;
    if (!t.meta?.planId && (t.kind !== 'mock' || mine.kind !== 'mock')) return false;
    if (t.part !== mine.part) return (t.part || 0) > (mine.part || 0);
    return (t.edited || 0) > (mine.edited || 0);
  }
  globalThis.PlanData = { LIMIT, validate, clean, merge, newerTest };
})();
