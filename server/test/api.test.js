// Integration tests. Needs a running MongoDB.
// Uses MONGODB_TEST_URI (default: mongodb://127.0.0.1:27017/job_tracker_test). The test DB is wiped.
process.env.NODE_ENV = 'test';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const request = require('supertest');
const { createApp } = require('../src/app');

const URI = process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017/job_tracker_test';
let app;

before(async () => {
  await mongoose.connect(URI, { serverSelectionTimeoutMS: 3000 });
  await mongoose.connection.db.dropDatabase();
  app = createApp();
});
after(async () => {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
});

const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

test('health', async () => {
  const r = await request(app).get('/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.body.db, 'connected');
});

let id;
test('create + validation', async () => {
  const bad = await request(app).post('/api/applications').send({ company: 'X' });
  assert.equal(bad.status, 400);
  const badStatus = await request(app).post('/api/applications')
    .send({ company: 'X', role: 'Y', appliedDate: day(0), status: 'Nope' });
  assert.equal(badStatus.status, 400);
  const r = await request(app).post('/api/applications').send({
    company: 'Acme', role: 'Frontend Developer', appliedDate: day(-10), status: 'Applied',
    followUpDate: day(-1), source: 'LinkedIn',
  });
  assert.equal(r.status, 201);
  id = r.body._id;
});

test('read, update, list, search', async () => {
  assert.equal((await request(app).get(`/api/applications/${id}`)).body.company, 'Acme');
  const u = await request(app).put(`/api/applications/${id}`).send({ status: 'Interview' });
  assert.equal(u.body.status, 'Interview');
  const l = await request(app).get('/api/applications?search=acm');
  assert.equal(l.body.total, 1);
  assert.equal((await request(app).get('/api/applications/doesnotexist')).status, 400);
});

test('bulk import skips duplicates', async () => {
  const rows = [
    { company: 'Beta', role: 'SDE', appliedDate: day(-3), status: 'Rejected', source: 'Naukri' },
    { company: 'Gamma', role: 'SDE', appliedDate: day(-2), followUpDate: day(2) },
    { company: '', role: 'SDE', appliedDate: day(-1) },
  ];
  const r1 = await request(app).post('/api/applications/bulk').send({ applications: rows });
  assert.equal(r1.status, 201);
  assert.equal(r1.body.inserted, 2);
  assert.equal(r1.body.failed, 1);
  const r2 = await request(app).post('/api/applications/bulk').send({ applications: rows });
  assert.equal(r2.body.inserted, 0);
  assert.equal(r2.body.updated, 2);
});

test('stats', async () => {
  const s = (await request(app).get('/api/stats')).body;
  assert.equal(s.total, 3);
  assert.equal(s.replied, 2); // Interview + Rejected
  assert.equal(s.byStatus.Applied, 1);
  assert.equal(s.followUps.overdueCount, 1);
  assert.equal(s.followUps.upcoming.length, 1);
  assert.equal(s.byMonth.length, 12);
});

test('export csv + delete', async () => {
  const c = await request(app).get('/api/applications/export.csv');
  assert.match(c.text, /^company,role/);
  assert.equal(c.text.trim().split('\n').length, 4);
  assert.equal((await request(app).delete(`/api/applications/${id}`)).status, 200);
  assert.equal((await request(app).get(`/api/applications/${id}`)).status, 404);
});
