// Password login tests. No database needed: protected routes are blocked before they touch MongoDB.
process.env.NODE_ENV = 'test';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { createApp } = require('../src/app');

const PASSWORD = 'test-only-password';
let app;
before(() => { process.env.APP_PASSWORD = PASSWORD; app = createApp(); });
after(() => { delete process.env.APP_PASSWORD; });

test('API and pages are blocked without login', async () => {
  assert.equal((await request(app).get('/api/applications')).status, 401);
  assert.equal((await request(app).get('/api/stats')).status, 401);
  assert.equal((await request(app).delete('/api/applications?confirm=yes')).status, 401);
  assert.equal((await request(app).get('/api/applications/export.csv')).status, 401);
  const page = await request(app).get('/dashboard');
  assert.equal(page.status, 302);
  assert.equal(page.headers.location, '/login');
  assert.equal((await request(app).get('/api/health')).status, 200);
  assert.match((await request(app).get('/login')).text, /type="password"/);
});

test('wrong password is refused, forged cookies are refused', async () => {
  assert.equal((await request(app).post('/login').type('form').send({ password: 'nope' })).status, 401);
  assert.equal((await request(app).post('/api/auth/login').send({ password: 'nope' })).status, 401);
  const forged = await request(app).get('/api/auth/status').set('Cookie', `jt_session=${Date.now() + 1e9}.abc`);
  assert.equal(forged.body.authenticated, false);
  const badBearer = await request(app).get('/api/auth/status').set('Authorization', 'Bearer nope');
  assert.equal(badBearer.body.authenticated, false);
});

test('right password gives a session cookie that unlocks the app', async () => {
  const r = await request(app).post('/login').type('form').send({ password: PASSWORD });
  assert.equal(r.status, 302);
  const cookie = r.headers['set-cookie'][0];
  assert.match(cookie, /HttpOnly/);
  const s = await request(app).get('/api/auth/status').set('Cookie', cookie.split(';')[0]);
  assert.equal(s.body.authenticated, true);
  const bearer = await request(app).get('/api/auth/status').set('Authorization', `Bearer ${PASSWORD}`);
  assert.equal(bearer.body.authenticated, true);
  const out = await request(app).get('/logout');
  assert.match(out.headers['set-cookie'][0], /Max-Age=0/);
});

test('too many wrong tries are rate limited', async () => {
  const agent = request(app);
  let last;
  for (let i = 0; i < 12; i++) last = await agent.post('/api/auth/login').send({ password: 'wrong' });
  assert.equal(last.status, 429);
});

test('READ_ONLY demo: anyone can read, nobody without the password can write', async () => {
  process.env.READ_ONLY = 'true';
  try {
    assert.equal((await request(app).post('/api/applications').send({})).status, 403);
    assert.equal((await request(app).delete('/api/applications?confirm=yes')).status, 403);
    const s = await request(app).get('/api/auth/status');
    assert.equal(s.body.readOnly, true);
  } finally { delete process.env.READ_ONLY; }
});

test('APP_USERNAME: login needs the right username too', async () => {
  process.env.APP_USERNAME = 'test_user';
  try {
    assert.match((await request(app).get('/login')).text, /name="username"/);
    assert.equal((await request(app).post('/api/auth/login').set('X-Forwarded-For', '10.9.9.9').send({ username: 'other', password: PASSWORD })).status, 401);
    assert.equal((await request(app).post('/api/auth/login').set('X-Forwarded-For', '10.9.9.9').send({ username: 'Test_User', password: PASSWORD })).status, 200);
  } finally { delete process.env.APP_USERNAME; }
});
