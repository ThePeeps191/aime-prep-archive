import test from 'node:test';
import assert from 'node:assert/strict';
import { recentSolves, dayRows, boardRow } from '../site/lib/people.js';
import { clean } from '../site/lib/progress.js';

const now = Date.UTC(2027, 0, 10, 18), hour = 36e5;
const progress = (attempts) => clean({ attempts });

test('recent solves are first solves of the last two days', () => {
  const p = progress({
    'aime-2023-i-5': { s: 'c', solvedAt: now - hour, h: [[now - hour, 'c', '42']] },
    'aime-2023-i-6': { s: 'c', solvedAt: now - 90 * hour, h: [[now - 90 * hour, 'c'], [now - hour, 'c']] },   // solved again
    'hmmt-x-1': { s: 'c', h: [[now - 2 * hour, 'w'], [now - 30 * hour, 'c']] },
    'hmmt-x-2': { s: 'w', h: [[now - hour, 'w']] },
    'hmmt-x-3': { s: 'r', solvedAt: now - hour, rv: now, h: [[now - hour, 'c'], [now, 'r']] },
  });
  assert.deepEqual(recentSolves(p, now), [[now - hour, 1], [now - 30 * hour, 0]]);
  assert.equal(boardRow('a', p, now).week, 3);
});

test('the daily board counts from the reader’s midnight and leaves out everyone without a solve', () => {
  const all = { bo: [[now - hour, 1], [now - 20 * hour, 0]], al: [[now - hour, 0]], cy: [[now - 20 * hour, 1]], di: [], bad: 'x' };
  assert.deepEqual(dayRows(all, now - 10 * hour), [{ user: 'bo', solved: 1, aime: 1 }, { user: 'al', solved: 1, aime: 0 }]);
  assert.deepEqual(dayRows(all, now - 22 * hour).map((r) => [r.user, r.solved]), [['bo', 2], ['cy', 1], ['al', 1]]);
});
