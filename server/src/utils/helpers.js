const mongoose = require('mongoose');

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

// Fields a client is allowed to write. Everything else (_id, timestamps) is ignored.
const WRITABLE = [
  'company', 'role', 'location', 'source', 'jobLink', 'appliedDate', 'status',
  'followUpDate', 'contactName', 'contactEmail', 'salary', 'notes',
];
const pickWritable = (body = {}) => {
  const out = {};
  for (const k of WRITABLE) {
    if (body[k] !== undefined) out[k] = body[k] === '' && k === 'followUpDate' ? null : body[k];
  }
  return out;
};

const csvCell = (v) => {
  if (v === null || v === undefined) return '';
  const s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

module.exports = { asyncHandler, escapeRegex, isValidId, startOfToday, pickWritable, csvCell, WRITABLE };
