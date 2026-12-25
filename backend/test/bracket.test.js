const test = require('node:test');
const assert = require('node:assert/strict');
const { knockoutFixtures, roundRobinFixtures } = require('../lib/bracket');

const teams = (n) => Array.from({ length: n }, (_, i) => `t${i + 1}`);

test('knockout: every team starts once and no match is empty', () => {
  for (let n = 2; n <= 33; n++) {
    const fixtures = knockoutFixtures(teams(n));
    const first = fixtures.filter((f) => f.round === 1);
    assert.deepEqual(first.flatMap((f) => [f.team1_id, f.team2_id]).filter(Boolean), teams(n), `${n} teams`);
    assert.ok(first.every((f) => f.team1_id), `${n} teams`);
    // n teams need n - 1 real matches to find a winner.
    assert.equal(fixtures.filter((f) => !f.bye).length, n - 1, `${n} teams`);
  }
});

test('round robin: each pair meets once and no team plays twice in a round', () => {
  for (let n = 2; n <= 12; n++) {
    const fixtures = roundRobinFixtures(teams(n));
    const pairs = new Set(fixtures.map((f) => [f.team1_id, f.team2_id].sort().join()));
    assert.equal(fixtures.length, (n * (n - 1)) / 2, `${n} teams`);
    assert.equal(pairs.size, fixtures.length, `${n} teams`);
    for (const round of new Set(fixtures.map((f) => f.round))) {
      const playing = fixtures.filter((f) => f.round === round).flatMap((f) => [f.team1_id, f.team2_id]);
      assert.equal(new Set(playing).size, playing.length, `${n} teams, round ${round}`);
    }
  }
});
