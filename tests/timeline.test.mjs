import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atTime, fps, frames, duration } from '../src/film.mjs';
import { shots, formations } from '../src/paths.mjs';

test('the cut has 420 samples and ends on the closing title', () => {
  assert.equal(duration, 7);
  assert.equal(fps, 60);
  assert.equal(frames, 420);
  assert.equal(atTime(0).titles.landing, .43);
  assert.equal(atTime(419/fps).titles.finish, .5);
  assert.deepEqual(atTime(7).paths, shots.map(shot => shot.limit));
});

test('camera paths and blends advance monotonically without overlapping transitions', () => {
  let previous = atTime(0);
  for (let frame = 0; frame < frames; frame++) {
    const now = atTime(frame/fps);
    now.paths.forEach((p,i) => {
      assert.ok(p >= previous.paths[i] && p <= shots[i].limit);
    });
    now.blends.forEach((p,i) => assert.ok(p >= previous.blends[i] && p <= 1));
    assert.ok(now.blends.filter(p => p > 0 && p < 1).length <= 1);
    for (const value of [now.x, now.y, ...Object.values(now.titles)]) assert.ok(value >= 0 && value <= 1);
    previous = now;
  }
});

test('observed transition, caption and pointer cues are preserved', () => {
  for (const [second, key] of [[1.5,'intro'],[1.7,'project'],[2.8,'flyways'],[3.4,'capture'],
    [3.95,'ice'],[4.52,'formation'],[5,'finish']]) {
    assert.ok(Math.abs(atTime(second).titles[key] - .5) < .04);
  }
  assert.deepEqual(atTime(2).blends, [1,0,0]);
  assert.equal(atTime(3).blends[1], .4);
  assert.equal(atTime(3.9).blends[2], .41);
  assert.equal(atTime(4.4).x, 576/1440);
  assert.equal(atTime(4.4).y, 468/810);
  assert.deepEqual(Object.values(formations).map(group => group.rows.length), [11,48,56]);
});
