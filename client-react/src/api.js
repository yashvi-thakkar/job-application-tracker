// All calls go to /api. In dev Vite proxies /api to http://localhost:5000.
// For a separate deployment set VITE_API_URL (e.g. https://my-api.onrender.com/api).
const BASE = import.meta.env.VITE_API_URL || '/api';

async function request(path, options = {}) {
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (res.status === 401) {
    // Session expired or not signed in: go to the server's login page.
    window.location.href = '/login';
    throw new Error('Login required');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Request failed (${res.status})`);
  return data;
}

export const api = {
  list: (params = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null));
    return request(`/applications?${q}`);
  },
  get: (id) => request(`/applications/${id}`),
  create: (body) => request('/applications', { method: 'POST', body }),
  update: (id, body) => request(`/applications/${id}`, { method: 'PUT', body }),
  remove: (id) => request(`/applications/${id}`, { method: 'DELETE' }),
  stats: () => request('/stats'),
  exportUrl: (params = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null));
    return `${BASE}/applications/export.csv?${q}`;
  },
};

export const STATUSES = ['Applied', 'Replied', 'Interview', 'Offer', 'Rejected', 'Ghosted', 'Withdrawn'];

export const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';

export const toInputDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

export const todayStr = () => new Date().toISOString().slice(0, 10);

export const isOverdue = (a) =>
  a.followUpDate && ['Applied', 'Replied', 'Interview'].includes(a.status) &&
  toInputDate(a.followUpDate) < todayStr();
