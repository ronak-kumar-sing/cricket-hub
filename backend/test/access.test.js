const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, stopApp, api, createUser, createLeague, generate } = require('./helpers');

test.before(startApp);
test.after(stopApp);

test("a manager cannot run another manager's tournament", async () => {
  const league = await createLeague(2);
  const outsider = await createUser('manager');
  const { matches } = await generate(league);
  const t = `/api/tournaments/${league.tournamentId}`;
  const m = `/api/tournament-matches/${matches[0].match_id}`;

  const attempts = [
    ['PUT', t, { name: 'Hijacked' }],
    ['POST', `${t}/teams`, { team_id: league.teams[0] }],
    ['DELETE', `${t}/teams/${league.teams[0]}`],
    ['POST', `${t}/generate-bracket`],
    ['POST', `${m}/start`, { toss_winner: matches[0].team1_id, toss_decision: 'bat' }],
    ['PUT', `${m}/score`, { innings: 1, runs: 100, wickets: 0, overs: 1 }],
    ['POST', `${m}/switch-innings`],
    ['POST', `${m}/end`, { winner_id: matches[0].team1_id }]
  ];
  for (const [method, url, body] of attempts) {
    const response = await api(method, url, { token: outsider.token, body });
    assert.equal(response.status, 403, `${method} ${url}`);
  }
});

test('an admin can run any tournament', async () => {
  const league = await createLeague(2);
  const admin = await createUser('admin');
  const response = await api('PUT', `/api/tournaments/${league.tournamentId}`, {
    token: admin.token, body: { name: 'Renamed' }
  });
  assert.equal(response.data.name, 'Renamed');
});

test('points, results and ownership cannot be set through the request body', async () => {
  const manager = await createUser('manager');
  const created = await api('POST', '/api/teams', {
    token: manager.token, body: { name: 'A', short_name: 'A', points: 50, team_id: 'mine', manager_id: 'x' }
  });
  assert.equal(created.data.points, 0);
  assert.notEqual(created.data.team_id, 'mine');
  assert.equal(created.data.manager_id, manager.user_id);

  const updated = await api('PUT', `/api/teams/${created.data.team_id}`, {
    token: manager.token, body: { home_ground: 'Oval', points: 999, matches_won: 99, manager_id: 'x' }
  });
  assert.equal(updated.data.home_ground, 'Oval');
  assert.equal(updated.data.points, 0);
  assert.equal(updated.data.matches_won, 0);
  assert.equal(updated.data.manager_id, manager.user_id);
});

test("player email is shown only to the team's manager", async () => {
  const league = await createLeague(2);
  const { token } = league.manager;
  const created = await api('POST', '/api/players', {
    token,
    body: {
      team_id: league.teams[0], name: 'Asha', email: 'asha@example.com',
      jersey_number: 7, role: 'batsman', batting_style: 'right-hand'
    }
  });
  const id = created.data.player_id;
  const outsider = await createUser('manager');

  for (const url of [`/api/players/${id}`, '/api/players', `/api/teams/${league.teams[0]}/players`]) {
    const read = async (who) => {
      const { data } = await api('GET', url, { token: who });
      return Array.isArray(data) ? data.find((p) => p.player_id === id) : data;
    };
    assert.equal((await read()).email, undefined, `public ${url}`);
    assert.equal((await read(outsider.token)).email, undefined, `outsider ${url}`);
    assert.equal((await read(token)).email, 'asha@example.com', `manager ${url}`);
  }

  const moved = await api('PUT', `/api/players/${id}`, { token, body: { team_id: 'elsewhere', runs: 40 } });
  assert.equal(moved.data.team_id, league.teams[0]);
  assert.equal(moved.data.runs, 40);
});

test('assigning a manager to a team lets them manage it', async () => {
  const league = await createLeague(2);
  const admin = await createUser('admin');
  const newcomer = await createUser('spectator');
  const [teamId] = league.teams;

  const assigned = await api('PUT', `/api/admin/users/${newcomer.user_id}/role?role=manager&team_id=${teamId}`, {
    token: admin.token
  });
  assert.equal(assigned.status, 200);
  const update = await api('PUT', `/api/teams/${teamId}`, { token: newcomer.token, body: { home_ground: 'Lords' } });
  assert.equal(update.status, 200);
});
