const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { startApp, stopApp, api } = require('./helpers');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const google = require('../lib/google');
const { User } = require('../models');

// Stand in for Google's signing keys so real verification runs offline.
const pair = () => crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});
const googleKey = pair();
const attackerKey = pair();
google.client.getFederatedSignonCertsAsync = async () => ({ certs: { key1: googleKey.publicKey }, format: 'PEM' });

const idToken = (claims = {}, key = googleKey.privateKey) => jwt.sign(
  { iss: 'https://accounts.google.com', aud: 'test-client-id', email: 'fan@example.com', email_verified: true, name: 'Fan', ...claims },
  key,
  { algorithm: 'RS256', keyid: 'key1', expiresIn: '5m' }
);
const googleLogin = (token) => api('POST', '/api/auth/google/callback', { body: { id_token: token } });

test.before(startApp);
test.after(stopApp);

test('nobody can register themselves as admin', async () => {
  const response = await api('POST', '/api/auth/register', {
    body: { email: 'boss@example.com', password: 'secret123', name: 'Boss', role: 'admin' }
  });
  assert.equal(response.status, 400);
  assert.equal(await User.countDocuments({ role: 'admin' }), 0);
});

test('Google sign-in rejects tokens Google did not issue to this app', async () => {
  await User.create({ user_id: 'admin1', email: 'admin@example.com', name: 'Admin', role: 'admin' });
  const claims = { email: 'admin@example.com' };
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

  const forged = {
    unsigned: `${encode({ alg: 'none' })}.${encode(claims)}.`,
    'signed by someone else': idToken(claims, attackerKey.privateKey),
    'issued for another app': idToken({ ...claims, aud: 'another-app' }),
    'unverified email': idToken({ ...claims, email_verified: false })
  };

  for (const [label, token] of Object.entries(forged)) {
    const response = await googleLogin(token);
    assert.equal(response.status, 401, label);
    assert.equal(response.data.access_token, undefined, label);
  }
});

test('Google sign-in accepts a genuine token', async () => {
  const response = await googleLogin(idToken());
  assert.equal(response.status, 200);
  assert.equal(response.data.user.email, 'fan@example.com');
  assert.equal(response.data.user.role, 'spectator');
});

test('Google sign-in is refused when no client id is configured', async () => {
  delete process.env.GOOGLE_CLIENT_ID;
  try {
    assert.equal((await googleLogin(idToken())).status, 503);
  } finally {
    process.env.GOOGLE_CLIENT_ID = 'test-client-id';
  }
});

test('Gmail addresses keep their dots, so Google sign-in finds the same account', async () => {
  const registered = await api('POST', '/api/auth/register', {
    body: { email: 'John.Doe@gmail.com', password: 'secret123', name: 'John' }
  });
  assert.equal(registered.data.user.email, 'john.doe@gmail.com');

  const viaGoogle = await googleLogin(idToken({ email: 'john.doe@gmail.com' }));
  assert.equal(viaGoogle.data.user.user_id, registered.data.user.user_id);
});

test('accounts saved without dots by the old code can still sign in', async () => {
  await User.create({
    user_id: 'legacy1', email: 'janedoe@gmail.com', name: 'Jane',
    password_hash: await bcrypt.hash('secret123', 4)
  });
  const login = await api('POST', '/api/auth/login', { body: { email: 'jane.doe@gmail.com', password: 'secret123' } });
  assert.equal(login.data.user.user_id, 'legacy1');
  assert.equal((await googleLogin(idToken({ email: 'jane.doe@gmail.com' }))).data.user.user_id, 'legacy1');

  const again = await api('POST', '/api/auth/register', {
    body: { email: 'jane.doe@gmail.com', password: 'secret123', name: 'Jane' }
  });
  assert.equal(again.status, 400);
});

test('bad input gets a JSON error, not a stack trace', async () => {
  const badJson = await api('POST', '/api/auth/login', { body: '{oops' });
  assert.equal(badJson.status, 400);
  assert.equal(badJson.data.detail, 'Request body is not valid JSON');

  const badOrigin = await api('GET', '/api/health', { headers: { Origin: 'https://evil.example' } });
  assert.equal(badOrigin.status, 403);
});

test('the server will not start without a JWT secret', () => {
  const env = { ...process.env };
  delete env.JWT_SECRET;
  assert.throws(
    () => execFileSync(process.execPath, ['-e', "require('./middleware')"], { cwd: path.join(__dirname, '..'), env, stdio: 'pipe' }),
    /JWT_SECRET is not set/
  );
});
