const express = require('express');
const { Application, STATUSES, REPLIED_STATUSES } = require('../models/Application');
const { asyncHandler, startOfToday } = require('../utils/helpers');

const router = express.Router();
const ACTIVE = ['Applied', 'Replied', 'Interview'];

// GET /api/stats - everything the dashboard needs in one call
router.get('/', asyncHandler(async (req, res) => {
  const today = startOfToday();
  const tomorrow = new Date(today.getTime() + 86400000);
  const in7 = new Date(today.getTime() + 8 * 86400000);
  const weekAgo = new Date(today.getTime() - 6 * 86400000);
  const yearAgo = new Date(today.getFullYear(), today.getMonth() - 11, 1);

  const [total, byStatusRaw, bySourceRaw, byMonthRaw, thisWeek, overdue, upcoming, overdueCount] = await Promise.all([
    Application.countDocuments(),
    Application.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Application.aggregate([
      { $group: { _id: { $cond: [{ $eq: ['$source', ''] }, 'Unknown', '$source'] }, count: { $sum: 1 },
        replied: { $sum: { $cond: [{ $in: ['$status', REPLIED_STATUSES] }, 1, 0] } } } },
      { $sort: { count: -1 } }, { $limit: 8 },
    ]),
    Application.aggregate([
      { $match: { appliedDate: { $gte: yearAgo } } },
      { $group: { _id: { y: { $year: '$appliedDate' }, m: { $month: '$appliedDate' } }, count: { $sum: 1 } } },
    ]),
    Application.countDocuments({ appliedDate: { $gte: weekAgo } }),
    Application.find({ status: { $in: ACTIVE }, followUpDate: { $ne: null, $lt: today } })
      .sort({ followUpDate: 1 }).limit(10).lean(),
    Application.find({ status: { $in: ACTIVE }, followUpDate: { $gte: today, $lt: in7 } })
      .sort({ followUpDate: 1 }).limit(10).lean(),
    Application.countDocuments({ status: { $in: ACTIVE }, followUpDate: { $ne: null, $lt: today } }),
  ]);

  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  byStatusRaw.forEach((r) => { if (r._id in byStatus) byStatus[r._id] = r.count; });
  const replied = REPLIED_STATUSES.reduce((n, s) => n + byStatus[s], 0);
  const interviews = byStatus.Interview + byStatus.Offer;

  // last 12 months, oldest first, zero-filled
  const byMonth = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const hit = byMonthRaw.find((r) => r._id.y === d.getFullYear() && r._id.m === d.getMonth() + 1);
    byMonth.push({ month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, count: hit ? hit.count : 0 });
  }

  res.json({
    total,
    replied,
    noReply: total - replied,
    replyRate: total ? Math.round((replied / total) * 1000) / 10 : 0,
    interviews,
    interviewRate: total ? Math.round((interviews / total) * 1000) / 10 : 0,
    offers: byStatus.Offer,
    thisWeek,
    active: ACTIVE.reduce((n, s) => n + byStatus[s], 0),
    byStatus,
    bySource: bySourceRaw.map((r) => ({ source: r._id || 'Unknown', count: r.count, replied: r.replied })),
    byMonth,
    followUps: { overdueCount, overdue, upcoming, dueToday: upcoming.filter((a) => a.followUpDate < tomorrow).length },
    statuses: STATUSES,
    repliedStatuses: REPLIED_STATUSES,
  });
}));

module.exports = router;
