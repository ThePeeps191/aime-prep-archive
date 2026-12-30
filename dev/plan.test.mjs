// node --test dev/plan.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { clean, merge, parse, replaceWith } from '../site/lib/progress.js';
import { publicProfile, boardRow } from '../site/lib/people.js';

const { validate } = globalThis.PlanData;
function fixture() {
  return { id: 'upload', at: 10, toggle: 11, checks: {}, file: {
    version: 1, title: 'Private title', days: [{ date: '2026-12-30', title: 'Day one', tasks: [
      { id: 'a', title: 'Test', minutes: 180, type: 'mock', source: 'aime' },
      { id: 'b', title: 'Book', minutes: 20, type: 'read', sections: ['5.3'], optional: true },
    ] }],
  } };
}

test('plans are opt-in, bounded, ordered and contain only typed actions', () => {
  assert.equal(clean({}).plan, undefined);
  const plan = fixture();
  assert.deepEqual(parse(JSON.stringify({ plan })).plan, plan);
  for (const mutate of [
    d => { d.date = '2027-02-29'; },
    d => { d.tasks[0].url = 'unknown'; },
    d => { d.tasks[0].source = 'x'; },
    d => { d.tasks[1].sections = ['../5']; },
    d => { d.tasks[1].id = 'a'; },
    d => { d.tasks[0].minutes = -60; },
    d => { d.tasks[0].optional = true; },
  ]) {
    const p = fixture();
    mutate(p.file.days[0]);
    assert.throws(() => validate(p.file));
    assert.equal(clean({ plan: p }).plan, undefined);
  }
  plan.file.days.push(plan.file.days[0]);
  assert.throws(() => validate(plan.file));
});

test('an edit merges newer checks, undos and visibility changes by stable task ID', () => {
  const a = fixture(), b = fixture();
  a.checks = { 't-a': 20, 't-b': 21 };
  b.at = 22;
  b.file.days[0].tasks.reverse();
  b.toggle = -24;
  b.checks = { 't-b': -23 };
  const x = merge(clean({plan:a}), clean({plan:b}));
  assert.deepEqual(x.plan, merge(clean({plan:b}), clean({plan:a})).plan);
  assert.deepEqual(x.plan.checks, { 't-a': 20, 't-b': -23 });
  assert.equal(x.plan.toggle, -24);
  assert.equal(x.plan.file.days[0].tasks[0].id, 'b');
  assert.deepEqual(merge(x, clean({})).plan, x.plan);
});

test('stale devices cannot resurrect deleted plans or transfer completion on replacement', () => {
  const old = clean({ plan: { ...fixture(), checks: { 't-a': 500 } } });
  const removed = clean({ plan: { id: 'deleted', at: 100, toggle: -100, file: null } });
  const reset = replaceWith(old, removed);
  assert.equal(merge(old, reset).plan.file, null);
  const replaced = clean({ plan: { ...fixture(), id: 'new', at: 200 } });
  assert.deepEqual(merge(old, replaced).plan.checks, {});
});

test('plan test advances through both parts, stays in progress and never leaks plan metadata', () => {
  function state(part, edited, finished = null) {
    return clean({plan:fixture(),tests:[{id:'mock', ids:['aime-1983-1'], part, edited, finished,
      kind:'mock', title:'Mock AIME', meta:{planId:'upload', planTask:'t-a'}, results:{'aime-1983-1':'c'}}]});
  }
  const moved = merge(state(0, 20), state(1, 21));
  assert.equal(merge(moved, state(0, 30)).tests[0].part, 1);
  assert.equal(merge(moved, state(1, 35)).tests[0].edited, 35);
  const final = merge(state(1, 36, 37), state(1, 50));
  assert.equal(final.tests[0].finished, 37);
  const profile = publicProfile(final);
  assert.equal(profile.plan, undefined);
  assert.equal(profile.tests[0].meta, undefined);
  assert.equal(boardRow('student', final).best, 1);
});
