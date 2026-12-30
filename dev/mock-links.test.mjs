// node --test dev/mock-links.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { clean, merge } from '../site/lib/progress.js';
import { boardRow } from '../site/lib/people.js';

const runner = readFileSync(new URL('../site/js/tests.js', import.meta.url), 'utf8');
const ids = Array.from({ length: 15 }, (_, i) => i % 2 ? 'hmmt-2023-a_b-' + i : 'aime-2001-i-' + i);
const encode = data => 'v1-' + Buffer.from(JSON.stringify(data)).toString('base64url');

// One isolated app per student. Exercise both ends of the link and the real test constructor.
function student() {
  const view = { appendChild(button) { this.copy = button; } };
  const start = { parentElement: view };
  const App = {
    state: { tests: [] }, byId: new Map(ids.map(i => [i, { i, af: true, c: i.split('-')[0].toUpperCase() }])),
    att: id => id === ids[0] ? { s: 'c' } : null,
    plan: { reserved: p => p.i === ids[2] },
    $: () => start, navigate(path) { this.current = path; }, save() {}, saveLocal() {}, toast() {},
  };
  runInNewContext(runner, {
    window: { App }, document: { createElement: () => ({}) }, btoa, atob,
    location: new URL('https://archive.example/site/?private=1#test-private'),
    navigator: { clipboard: { writeText: text => { view.link = text; } } },
  });
  return { App, view, start, open: code => App.tests.sharedView(view, code) };
}

test('only an ordered mock, its time and its format travel with the link', async () => {
  const sender = student();
  const paper = { ids, minutes: 124, parts: [{ started: 1 }, {}], kind: 'paper' };
  sender.App.tests.offerShare(sender.view, paper);
  assert.equal(sender.view.copy, undefined);
  sender.App.tests.offerShare(sender.view, {
    ...paper, kind: 'mock', meta: { planId: 'private', planTask: 'task' },
    answers: { [ids[0]]: '123' }, results: { [ids[0]]: 'c' }, flags: { [ids[1]]: 1 }, finished: 10,
  });
  await sender.view.copy.onclick();
  const code = encode([124, true, ids]);
  assert.equal(sender.view.link, 'https://archive.example/site/#mock-' + code);

  const { App, view, open, start } = student();
  open(code);
  assert.equal(App.state.tests.length, 0);
  assert.match(view.innerHTML, /62 min per part/);
  assert.match(view.innerHTML, /reserved/);
  assert.match(view.innerHTML, /attempted 1/);
  // looking at the problems first shows all 15 in order and starts nothing
  Object.assign(App, { statementHTML: p => '[' + p.i + ']', renderMath() {} });
  start.ontoggle({ target: { open: true } });
  assert.deepEqual(start.innerHTML.match(/(?<=\[).*?(?=\])/g), ids);
  assert.equal(App.state.tests.length, 0);
  start.onclick();
  const t = App.state.tests[0];
  assert.deepEqual([...t.ids], ids);
  assert.equal(t.kind, 'mock');
  assert.equal(t.aimeFormat, true);
  assert.equal(t.parts[0].minutes, 62);
  assert.equal(t.parts[1].started, null);
  assert.deepEqual([...t.parts[0].k], [0, 2, 4, 6, 8, 10, 12, 14]);
  for (const field of ['meta', 'answers', 'flags', 'results']) assert.deepEqual(Object.keys(t[field]), []);
  open(code);
  assert.match(view.innerHTML, /Resume/);
  assert.doesNotMatch(view.innerHTML, /See the problems first/);
  start.onclick();
  assert.equal(App.current, '/test/' + t.id);
  t.results[ids[3]] = 'c';
  t.finished = Date.now();
  open(code);
  assert.match(view.innerHTML, /View my results/);
  start.onclick();
  assert.equal(App.state.tests.length, 1);
  assert.equal(boardRow('friend', clean(App.state)).best, 1);
});

test('a classic untimed mock stays untimed and order differentiates attempts', async () => {
  const { App, view, open, start } = student();
  App.tests.offerShare(view, { kind: 'mock', ids, minutes: 0 });
  await view.copy.onclick();
  open(view.link.split('#mock-')[1]);
  assert.match(view.innerHTML, /One sitting · Untimed/);
  start.onclick();
  assert.equal(App.state.tests[0].minutes, 0);
  assert.equal(App.state.tests[0].parts, undefined);
  open(encode([0, false, [...ids].reverse()]));
  assert.match(view.innerHTML, /Start mock/);
});

test('reject damaged, incomplete, duplicate and ineligible papers before starting', () => {
  const { App, view, start, open } = student();
  App.byId.set('proof', { af: true, f: 'p' });
  App.byId.set('essay', { af: false });
  const invalid = [
    [-1, true, ids], [1441, false, ids], [91, true, ids], [90, 1, ids], [180, true, ids, 'extra'],
    [90, true, ids.slice(1)], ...['unknown', 'proof', 'essay', ids[1]].map(id => [90, true, [id, ...ids.slice(1)]]),
  ];
  for (const code of ['v1-%', 'v2-abc', 'v1-' + 'a'.repeat(2049), ...invalid.map(encode)]) {
    open(code);
    assert.match(view.innerHTML, /incomplete/);
    assert.equal(start.onclick, undefined);
    assert.equal(App.state.tests.length, 0);
  }
});

test('newer shared answers and part transitions survive server merges', () => {
  const state = (part, edited, finished) => clean({ tests: [{ id: 'a', kind: 'mock', ids, part, edited, finished }] });
  const next = merge(state(0, 3), state(1, 4));
  assert.equal(merge(next, state(0, 5)).tests[0].part, 1);
  assert.equal(merge(next, state(1, 6)).tests[0].edited, 6);
  assert.equal(merge(state(1, 6, 9), state(1, 11)).tests[0].finished, 9);
});
