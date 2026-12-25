const test = require('node:test');
const assert = require('node:assert/strict');
const { netRunRates } = require('../lib/nrr');

const match = (first, second) => ({
  team1_id: 'a', team2_id: 'b', overs: 20,
  innings1: { batting_team_id: 'a', ...first },
  innings2: { batting_team_id: 'b', ...second }
});

test('net run rate compares runs per over, with overs read as overs.balls', () => {
  const rates = netRunRates([match({ runs: 160, wickets: 4, overs: 20 }, { runs: 161, wickets: 2, overs: 17.3 })]);
  const expected = 160 / 20 - (161 * 6) / 105; // a's rate minus b's, 17.3 overs = 105 balls
  assert.ok(Math.abs(rates.a - expected) < 1e-9);
  assert.equal(rates.b, -rates.a);
});

test('a side bowled out is charged all of its overs', () => {
  const rates = netRunRates([match({ runs: 100, wickets: 10, overs: 12 }, { runs: 101, wickets: 0, overs: 10 })]);
  assert.ok(Math.abs(rates.a - (100 / 20 - 101 / 10)) < 1e-9);
});

test('matches where only one side batted are ignored', () => {
  assert.deepEqual(netRunRates([{ ...match({ runs: 50, wickets: 1, overs: 5 }, {}), innings2: {} }]), {});
});
