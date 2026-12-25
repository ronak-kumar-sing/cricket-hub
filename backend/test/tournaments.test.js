const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, stopApp, api, createLeague, generate, playMatch } = require('./helpers');

test.before(startApp);
test.after(stopApp);

const tournament = async (id) => (await api('GET', `/api/tournaments/${id}`)).data;

test('with three teams the bye advances and the cup can be won', async () => {
  const league = await createLeague(3);
  const { matches } = await generate(league);

  const bye = matches.find((m) => m.result_summary === 'Bye');
  const semi = matches.find((m) => m.status === 'scheduled');
  const final = matches.find((m) => m.round === 2);
  assert.equal(final.team1_id, bye.team1_id);
  assert.ok(matches.every((m) => m.match_date), 'every match has a date');

  await playMatch(league.manager.token, semi, 'team2');
  const readyFinal = (await tournament(league.tournamentId)).matches.find((m) => m.round === 2);
  assert.equal(readyFinal.status, 'scheduled');
  assert.equal(readyFinal.team2_id, semi.team2_id);

  await playMatch(league.manager.token, readyFinal, 'team2');
  const done = await tournament(league.tournamentId);
  assert.equal(done.status, 'completed');
  assert.equal(done.winner_id, semi.team2_id);
});

test('a round robin plays every pair once and crowns the points leader', async () => {
  const league = await createLeague(4, { format: 'round-robin' });
  const { data, matches } = await generate(league);
  assert.equal(data.matches_created, 6);
  const pairs = new Set(matches.map((m) => [m.team1_id, m.team2_id].sort().join()));
  assert.equal(pairs.size, 6);

  // league.teams[0] wins all its games; every other game is tied.
  for (const match of matches) {
    const winner = match.team1_id === league.teams[0] ? 'team1'
      : match.team2_id === league.teams[0] ? 'team2' : 'tie';
    assert.equal((await playMatch(league.manager.token, match, winner)).status, 200);
  }

  const done = await tournament(league.tournamentId);
  assert.equal(done.status, 'completed');
  assert.equal(done.winner_id, league.teams[0]);
  const other = (await api('GET', `/api/teams/${league.teams[1]}`)).data;
  assert.deepEqual([other.matches_played, other.matches_drawn, other.matches_lost, other.points], [3, 2, 1, 2]);
});

test('fixtures are generated once, even by two requests at the same moment', async () => {
  const league = await createLeague(4);
  const url = `/api/tournaments/${league.tournamentId}/generate-bracket`;
  const { token } = league.manager;

  const responses = await Promise.all([api('POST', url, { token }), api('POST', url, { token })]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 400]);
  assert.equal((await api('POST', url, { token })).status, 400);
  assert.equal((await tournament(league.tournamentId)).matches.length, 3);
});

test('group + knockout is refused instead of silently making a knockout', async () => {
  const league = await createLeague(4, { format: 'group-knockout' });
  const { status, matches } = await generate(league);
  assert.equal(status, 400);
  assert.equal(matches.length, 0);
});
