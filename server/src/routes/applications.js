const express = require('express');
const { Application, STATUSES } = require('../models/Application');
const { asyncHandler, escapeRegex, isValidId, startOfToday, pickWritable, csvCell } = require('../utils/helpers');

const router = express.Router();

const SORTABLE = ['appliedDate', 'company', 'role', 'status', 'followUpDate', 'createdAt', 'updatedAt'];

function buildFilter(q) {
  const filter = {};
  if (q.status && q.status !== 'All') {
    const list = String(q.status).split(',').filter((s) => STATUSES.includes(s));
    if (list.length) filter.status = { $in: list };
  }
  if (q.source) filter.source = new RegExp(`^${escapeRegex(String(q.source))}$`, 'i');
  if (q.search) {
    const rx = new RegExp(escapeRegex(String(q.search).trim()), 'i');
    filter.$or = [{ company: rx }, { role: rx }, { location: rx }, { notes: rx }, { source: rx }];
  }
  if (q.from || q.to) {
    filter.appliedDate = {};
    if (q.from) filter.appliedDate.$gte = new Date(q.from);
    if (q.to) filter.appliedDate.$lte = new Date(q.to);
  }
  if (q.followUp === 'due') {
    filter.followUpDate = { $ne: null, $lt: new Date(startOfToday().getTime() + 86400000) };
    filter.status = filter.status || { $in: ['Applied', 'Replied', 'Interview'] };
  }
  return filter;
}

// GET /api/applications?search=&status=&source=&sort=-appliedDate&page=1&limit=20
router.get('/', asyncHandler(async (req, res) => {
  const filter = buildFilter(req.query);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 500);
  let sortKey = String(req.query.sort || '-appliedDate');
  const dir = sortKey.startsWith('-') ? -1 : 1;
  sortKey = sortKey.replace(/^-/, '');
  if (!SORTABLE.includes(sortKey)) sortKey = 'appliedDate';

  const [items, total] = await Promise.all([
    Application.find(filter).sort({ [sortKey]: dir, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Application.countDocuments(filter),
  ]);
  res.json({ items, total, page, limit, pages: Math.max(Math.ceil(total / limit), 1) });
}));

// GET /api/applications/export.csv  (same filters as the list)
router.get('/export.csv', asyncHandler(async (req, res) => {
  const items = await Application.find(buildFilter(req.query)).sort({ appliedDate: -1 }).lean();
  const cols = ['company', 'role', 'location', 'source', 'jobLink', 'appliedDate', 'status',
    'followUpDate', 'contactName', 'contactEmail', 'salary', 'notes'];
  const lines = [cols.join(',')].concat(items.map((it) => cols.map((c) => csvCell(it[c])).join(',')));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="applications.csv"');
  res.send(lines.join('\n'));
}));

// POST /api/applications/bulk  { applications: [...], skipDuplicates: true }
// Used by the Python importer. Duplicate = same company + role + applied date.
router.post('/bulk', asyncHandler(async (req, res) => {
  const list = Array.isArray(req.body) ? req.body : req.body.applications;
  if (!Array.isArray(list) || list.length === 0) {
    return res.status(400).json({ message: 'Send a non-empty "applications" array' });
  }
  if (list.length > 2000) return res.status(400).json({ message: 'Max 2000 rows per request' });
  const skipDuplicates = req.body.skipDuplicates !== false;

  let inserted = 0, updated = 0;
  const errors = [];
  for (let i = 0; i < list.length; i++) {
    const data = pickWritable(list[i]);
    const doc = new Application(data);
    const err = doc.validateSync();
    if (err) {
      errors.push({ index: i, company: data.company, message: Object.values(err.errors).map((e) => e.message).join('; ') });
      continue;
    }
    if (skipDuplicates) {
      const key = { company: doc.company, role: doc.role, appliedDate: doc.appliedDate };
      const r = await Application.updateOne(key, { $set: data }, { upsert: true, runValidators: true });
      if (r.upsertedCount) inserted++; else updated++;
    } else {
      await doc.save();
      inserted++;
    }
  }
  res.status(201).json({ received: list.length, inserted, updated, failed: errors.length, errors });
}));

// DELETE /api/applications  (requires ?confirm=yes) - wipe all, handy before a fresh import
router.delete('/', asyncHandler(async (req, res) => {
  if (req.query.confirm !== 'yes') return res.status(400).json({ message: 'Add ?confirm=yes to delete all applications' });
  const r = await Application.deleteMany({});
  res.json({ deleted: r.deletedCount });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
  const item = await Application.findById(req.params.id).lean();
  if (!item) return res.status(404).json({ message: 'Application not found' });
  res.json(item);
}));

router.post('/', asyncHandler(async (req, res) => {
  const item = await Application.create(pickWritable(req.body));
  res.status(201).json(item);
}));

const update = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
  const item = await Application.findByIdAndUpdate(req.params.id, pickWritable(req.body), {
    new: true, runValidators: true,
  });
  if (!item) return res.status(404).json({ message: 'Application not found' });
  res.json(item);
});
router.put('/:id', update);
router.patch('/:id', update);

router.delete('/:id', asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
  const item = await Application.findByIdAndDelete(req.params.id);
  if (!item) return res.status(404).json({ message: 'Application not found' });
  res.json({ message: 'Deleted', id: req.params.id });
}));

module.exports = router;
