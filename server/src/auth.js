// Single-owner password login.
// Set APP_PASSWORD to turn it on. Then every page and every /api route (except /api/health and
// the login routes) needs a signed session cookie, so nobody without the password can see or
// change the data. With APP_PASSWORD unset (local dev) the app stays open, as before.
const crypto = require('crypto');
const express = require('express');

const COOKIE = 'jt_session';
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const password = () => process.env.APP_PASSWORD || '';
const username = () => process.env.APP_USERNAME || ''; // optional: when set, login also needs it
const enabled = () => password().length > 0;

// Changing APP_PASSWORD (or SESSION_SECRET) logs everyone out.
const secret = () =>
  crypto.createHash('sha256').update(`${process.env.SESSION_SECRET || ''}|${password()}`).digest();

const sign = (payload) => crypto.createHmac('sha256', secret()).update(payload).digest('base64url');

function makeToken() {
  const payload = String(Date.now() + MAX_AGE_MS);
  return `${payload}.${sign(payload)}`;
}

function validToken(token) {
  if (!token || typeof token !== 'string') return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return false;
  return Number(payload) > Date.now();
}

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}

function isAuthed(req) {
  if (!enabled()) return true;
  if (validToken(readCookie(req, COOKIE))) return true;
  // Scripts (the Python importer) may send the password as a bearer token instead of a cookie.
  const auth = req.headers.authorization || '';
  return auth.startsWith('Bearer ') && safeEqual(auth.slice(7), password());
}

function setCookie(req, res, value, maxAgeMs) {
  const secure = req.secure ? '; Secure' : '';
  res.setHeader('Set-Cookie',
    `${COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAgeMs / 1000)}${secure}`);
}

// Simple in-memory brute-force guard: 10 failed tries per IP per 15 minutes.
const failures = new Map();
const WINDOW_MS = 15 * 60 * 1000;
function tooManyFailures(ip) {
  const f = failures.get(ip);
  if (!f || f.until < Date.now()) return false;
  return f.count >= 10;
}
function recordFailure(ip) {
  const f = failures.get(ip);
  if (!f || f.until < Date.now()) failures.set(ip, { count: 1, until: Date.now() + WINDOW_MS });
  else f.count += 1;
}

const loginPage = (error = '') => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sign in - Job Tracker</title>
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f6fb;color:#1f2937}
  form{background:#fff;padding:32px;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.08);width:min(340px,90vw)}
  h1{font-size:20px;margin:0 0 6px} p{margin:0 0 18px;color:#6b7280;font-size:14px}
  input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #d1d5db;border-radius:8px;font-size:15px}
  button{margin-top:14px;width:100%;padding:10px;border:0;border-radius:8px;background:#4f46e5;color:#fff;font-size:15px;cursor:pointer}
  .err{color:#b91c1c;font-size:14px;margin:10px 0 0}
</style></head><body>
<form method="post" action="/login">
  <h1>Job Tracker</h1><p>This tracker is private. Sign in to continue.</p>
  ${username() ? '<input name="username" placeholder="Username" autocomplete="username" autofocus required style="margin-bottom:10px">' : ''}
  <input type="password" name="password" placeholder="Password" autocomplete="current-password" ${username() ? '' : 'autofocus'} required>
  <button type="submit">Sign in</button>
  ${error ? `<p class="err">${error}</p>` : ''}
</form></body></html>`;

function authRoutes() {
  const router = express.Router();
  router.use(express.urlencoded({ extended: false }));

  router.get('/login', (req, res) => {
    if (!enabled() || isAuthed(req)) return res.redirect('/');
    res.type('html').send(loginPage());
  });

  const login = (req, res) => {
    const json = req.path.startsWith('/api');
    if (!enabled()) return json ? res.json({ ok: true }) : res.redirect('/');
    if (tooManyFailures(req.ip)) {
      const msg = 'Too many wrong tries. Wait 15 minutes and try again.';
      return json ? res.status(429).json({ message: msg }) : res.status(429).type('html').send(loginPage(msg));
    }
    const body = req.body || {};
    const userOk = !username() || safeEqual(String(body.username || '').trim().toLowerCase(), username().toLowerCase());
    if (!safeEqual(body.password || '', password()) || !userOk) {
      recordFailure(req.ip);
      return json ? res.status(401).json({ message: 'Wrong username or password' })
        : res.status(401).type('html').send(loginPage('Wrong username or password.'));
    }
    failures.delete(req.ip);
    setCookie(req, res, makeToken(), MAX_AGE_MS);
    return json ? res.json({ ok: true }) : res.redirect('/');
  };
  router.post('/login', login);
  router.post('/api/auth/login', login);

  const logout = (req, res) => {
    setCookie(req, res, '', 0);
    return req.path.startsWith('/api') ? res.json({ ok: true }) : res.redirect('/login');
  };
  router.get('/logout', logout);
  router.post('/api/auth/logout', logout);

  router.get('/api/auth/status', (req, res) => res.json({
    enabled: enabled(), readOnly: readOnly(), authenticated: enabled() ? isAuthed(req) : !readOnly(),
  }));
  return router;
}

// Blocks everything else until signed in: API calls get 401, page loads go to /login.
// READ_ONLY=true (public demo): anyone may look, only the password holder may change data.
const readOnly = () => process.env.READ_ONLY === 'true';
const isRead = (req) => req.method === 'GET' || req.method === 'HEAD';

function requireAuth(req, res, next) {
  if (readOnly()) {
    if (isRead(req)) return next();
    if (enabled() && isAuthed(req)) return next();
    return res.status(403).json({ message: 'This is a read-only demo. Changes are turned off.' });
  }
  if (isAuthed(req) || req.path === '/api/health') return next();
  if (req.path.startsWith('/api')) return res.status(401).json({ message: 'Login required' });
  return res.redirect('/login');
}

module.exports = { authRoutes, requireAuth, enabled, readOnly };
