const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, stopApp, api, createLeague, generate } = require('./helpers');

test.before(startApp);
test.after(stopApp);

const setup = async () => {
  const league = await createLeague(2, { overs: 10 });
  const { matches: [match] } = await generate(league);
  const { token } = league.manager;
  const url = `/api/tournament-matches/${match.match_id}`;
  const send = (method, action, body) => api(method, `${url}/${action}`, { token, body });
  const start = () => send('POST', 'start', { toss_winner: match.team1_id, toss_decision: 'bowl' });
  const score = (body) => send('PUT', 'score', { innings: 1, runs: 0, wickets: 0, overs: 0, ...body });
  return { league, match, send, start, score };
};
const team = async (id) => (await api('GET', `/api/teams/${id}`)).data;

test('a whole match updates both teams exactly once', async () => {
  const { match, send, start, score } = await setup();

  assert.equal((await start()).data.batting_first, match.team2_id);
  assert.equal((await score({ runs: 42, wickets: 3, overs: 9.5 })).status, 200);
  assert.equal((await send('POST', 'switch-innings')).data.batting_team, match.team1_id);
  assert.equal((await score({ innings: 2, runs: 43, overs: 7.1 })).status, 200);

  const [first, second] = await Promise.all([
    send('POST', 'end', { winner_id: match.team1_id }),
    send('POST', 'end', { winner_id: match.team1_id })
  ]);
  assert.deepEqual([first.status, second.status].sort(), [200, 400]);
  assert.equal((await send('POST', 'end', { winner_id: match.team1_id })).status, 400);

  const winner = await team(match.team1_id);
  assert.deepEqual([winner.matches_played, winner.matches_won, winner.points], [1, 1, 2]);
  const loser = await team(match.team2_id);
  assert.deepEqual([loser.matches_played, loser.matches_lost, loser.points], [1, 1, 0]);

  const { data: table } = await api('GET', '/api/stats/standings');
  const row = (id) => table.find((t) => t.team_id === id);
  // team1 chased 43 in 43 balls; team2 made 42 in 59 balls.
  assert.ok(Math.abs(row(match.team1_id).nrr - (6 - (42 * 6) / 59)) < 1e-9);
  assert.ok(row(match.team1_id).position < row(match.team2_id).position);
});

test('impossible scores are rejected', async () => {
  const { start, score } = await setup();
  await start();

  assert.equal((await score({ overs: 2.7 })).status, 400, 'seventh ball');
  assert.equal((await score({ overs: 10.1 })).status, 400, 'past the last over');
  assert.equal((await score({ wickets: 11 })).status, 400, 'eleven wickets');
  assert.equal((await score({ innings: 2 })).status, 400, 'innings not started');
  assert.equal((await score({ overs: 10 })).status, 200);
});

test('actions that do not fit the match state are rejected', async () => {
  const { send, start } = await setup();

  assert.equal((await send('POST', 'switch-innings')).status, 400, 'switch before start');
  assert.equal((await send('POST', 'end', { winner_id: 'tie' })).status, 400, 'end before start');
  assert.equal((await send('POST', 'start', { toss_winner: 'nobody', toss_decision: 'bat' })).status, 400);

  await start();
  assert.equal((await send('POST', 'end', { winner_id: 'nobody' })).status, 400, 'unknown winner');
  assert.equal((await send('POST', 'end', { winner_id: 'tie' })).status, 400, 'tied knockout');
});
