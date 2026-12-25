// Starts the real app against a throwaway MongoDB database.
// Set MONGO_TEST_URL if MongoDB is not on localhost.
const crypto = require('node:crypto');

process.env.JWT_SECRET = 'test-secret';
process.env.GOOGLE_CLIENT_ID = 'test-client-id';

const mongoose = require('mongoose');
const { server, io } = require('../server');
const { User } = require('../models');

const MONGO_TEST_URL = process.env.MONGO_TEST_URL || 'mongodb://127.0.0.1:27017';

let base;

const startApp = async () => {
  await mongoose.connect(MONGO_TEST_URL, { dbName: `cricket_test_${crypto.randomBytes(6).toString('hex')}` });
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  return base;
};

const stopApp = async () => {
  await new Promise((resolve) => io.close(resolve));
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
};

const api = async (method, path, { token, body, headers } = {}) => {
  const response = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers
    },
    body: typeof body === 'string' ? body : body && JSON.stringify(body)
  });
  return { status: response.status, data: await response.json().catch(() => null) };
};

let counter = 0;
const createUser = async (role = 'manager', overrides = {}) => {
  const email = overrides.email || `user${++counter}@example.com`;
  const { data } = await api('POST', '/api/auth/register', {
    body: { email, password: 'secret123', name: overrides.name || `User ${counter}`, role: role === 'admin' ? 'spectator' : role }
  });
  if (role === 'admin') await User.updateOne({ user_id: data.user.user_id }, { role: 'admin' });
  return { token: data.access_token, ...data.user, role };
};

// A manager with `teamCount` teams and a tournament holding all of them.
const createLeague = async (teamCount, tournament = {}) => {
  const manager = await createUser('manager');
  const teams = [];
  for (let i = 1; i <= teamCount; i++) {
    const { data } = await api('POST', '/api/teams', { token: manager.token, body: { name: `Team ${i}`, short_name: `T${i}` } });
    teams.push(data.team_id);
  }
  const { data } = await api('POST', '/api/tournaments', { token: manager.token, body: { name: 'Cup', teams, ...tournament } });
  return { manager, teams, tournamentId: data.tournament_id };
};

const generate = async ({ manager, tournamentId }) => {
  const response = await api('POST', `/api/tournaments/${tournamentId}/generate-bracket`, { token: manager.token });
  const { data: matches } = await api('GET', `/api/tournaments/${tournamentId}/matches`);
  return { ...response, matches };
};

// Start a match and end it with the given winner ('team1', 'team2' or 'tie').
const playMatch = async (token, match, winner) => {
  const id = match.match_id;
  const started = await api('POST', `/api/tournament-matches/${id}/start`, {
    token, body: { toss_winner: match.team1_id, toss_decision: 'bat' }
  });
  if (started.status !== 200) throw new Error(`start failed: ${JSON.stringify(started.data)}`);
  const winner_id = winner === 'tie' ? 'tie' : match[`${winner}_id`];
  return api('POST', `/api/tournament-matches/${id}/end`, { token, body: { winner_id } });
};

module.exports = { startApp, stopApp, api, createUser, createLeague, generate, playMatch };
