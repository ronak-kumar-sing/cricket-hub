const test = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { startApp, stopApp, api, createUser } = require('./helpers');

let url;
const clients = [];
const connect = async (token) => {
  const socket = io(url, { transports: ['websocket'], auth: { token }, forceNew: true });
  clients.push(socket);
  await new Promise((resolve) => socket.on('connect', resolve));
  return socket;
};
const next = (socket, event, ms = 2000) => new Promise((resolve) => {
  const timer = setTimeout(() => resolve(null), ms);
  socket.once(event, (data) => {
    clearTimeout(timer);
    resolve(data);
  });
});
const join = (socket, matchId) => {
  const joined = next(socket, 'recent_messages');
  socket.emit('join_match', { match_id: matchId });
  return joined;
};

test.before(async () => {
  url = await startApp();
});
test.after(async () => {
  clients.forEach((socket) => socket.close());
  await stopApp();
});

test('empty or odd payloads do not crash the server', async () => {
  const socket = await connect();
  for (const event of ['join_match', 'leave_match', 'join_tournament', 'leave_tournament', 'send_message']) {
    for (const payload of [[], [null], ['text'], [{}], [{ match_id: { $ne: null } }]]) {
      socket.emit(event, ...payload);
    }
  }
  assert.equal(await next(socket, 'recent_messages', 500), null);
  assert.equal((await api('GET', '/api/health')).status, 200);
});

test('chat needs a signed-in user and uses their real name', async () => {
  const user = await createUser('spectator', { name: 'Real Name' });
  const anonymous = await connect();
  const member = await connect(user.token);
  await join(anonymous, 'chat1');
  await join(member, 'chat1');

  const refused = next(anonymous, 'chat_error');
  anonymous.emit('send_message', { match_id: 'chat1', message: 'hi', user: { name: 'Admin' } });
  assert.equal((await refused).error, 'Sign in to chat');

  const delivered = next(anonymous, 'new_message');
  member.emit('send_message', { match_id: 'chat1', message: ' hello ', user: { name: 'Admin', user_id: 'x' } });
  const message = await delivered;
  assert.deepEqual([message.user_name, message.user_id, message.message], ['Real Name', user.user_id, 'hello']);

  const tooLong = next(member, 'chat_error');
  member.emit('send_message', { match_id: 'chat1', message: 'a'.repeat(501) });
  assert.match((await tooLong).error, /500/);
});

test('the viewer count counts connections, not names', async () => {
  const first = await connect();
  const second = await connect();
  let count;
  first.on('viewer_count', (value) => { count = value; });

  await join(first, 'views');
  await join(second, 'views');
  await join(second, 'views');
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(count, 2);

  second.close();
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(count, 1);
});
