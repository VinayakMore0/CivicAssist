const Issue = require("../models/Issue");
const Comment = require("../models/Comment");
const Evidence = require("../models/Evidence");

const OPEN_STATUSES = ["Reported", "Acknowledged", "In Progress"];
const PRIORITY_ORDER = ["Critical", "High", "Medium", "Low"];
const OPEN_FIELDS = "title category status priority upvoteCount createdAt";
const WEEKS = 8;

// Monday 00:00 UTC of the week containing `date`
const startOfWeekUTC = (date) => {
  const d = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const day = d.getUTCDay() || 7; // Monday = 1 ... Sunday = 7
  d.setUTCDate(d.getUTCDate() - (day - 1));
  return d;
};
const dayKey = (date) => date.toISOString().slice(0, 10);
const toHours = (ms) =>
  typeof ms === "number" ? Math.round((ms / 3600000) * 10) / 10 : null;
const byCountDesc = (a, b) => b.count - a.count;

// GET /api/analytics/me  (any logged-in user: their own numbers)
exports.getMyAnalytics = async (req, res, next) => {
  try {
    const userId = req.user._id;

    // FIX: the counts are independent, so run them in parallel
    const [issuesReported, publicComments, evidenceUploaded] =
      await Promise.all([
        Issue.countDocuments({ reportedBy: userId }),
        Comment.countDocuments({ author: userId, type: "public_comment" }),
        Evidence.countDocuments({ uploadedBy: userId }),
      ]);

    const stats = { issuesReported, publicComments, evidenceUploaded };

    if (req.user.role === "Admin") {
      const [investigationNotes, issuesResolved] = await Promise.all([
        Comment.countDocuments({ author: userId, type: "investigation_note" }),
        Issue.countDocuments({ resolvedBy: userId }),
      ]);
      stats.investigationNotes = investigationNotes;
      stats.issuesResolved = issuesResolved;
    }

    res.json(stats);
  } catch (err) {
    next(err);
  }
};

// NEW (feature A): GET /api/analytics/overview  (admin only, see routes/analytics.js)
// System-wide numbers for the Insights page.
exports.getOverview = async (req, res, next) => {
  try {
    const firstWeek = startOfWeekUTC(new Date());
    firstWeek.setUTCDate(firstWeek.getUTCDate() - 7 * (WEEKS - 1));

    const resolvedMatch = { status: "Resolved", resolvedAt: { $ne: null } };
    const avgResolution = {
      $avg: { $subtract: ["$resolvedAt", "$createdAt"] },
    };

    const [
      byStatus,
      byCategory,
      openByPriority,
      createdRecent,
      resolvedRecent,
      resolutionOverall,
      resolutionByCategory,
      topUpvoted,
      oldestOpen,
    ] = await Promise.all([
      Issue.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      Issue.aggregate([{ $group: { _id: "$category", count: { $sum: 1 } } }]),
      Issue.aggregate([
        { $match: { status: { $in: OPEN_STATUSES } } },
        { $group: { _id: "$priority", count: { $sum: 1 } } },
      ]),
      Issue.find({ createdAt: { $gte: firstWeek } })
        .select("createdAt")
        .lean(),
      Issue.find({ resolvedAt: { $gte: firstWeek } })
        .select("resolvedAt")
        .lean(),
      Issue.aggregate([
        { $match: resolvedMatch },
        { $group: { _id: null, avgMs: avgResolution, count: { $sum: 1 } } },
      ]),
      Issue.aggregate([
        { $match: resolvedMatch },
        {
          $group: {
            _id: "$category",
            avgMs: avgResolution,
            count: { $sum: 1 },
          },
        },
      ]),
      Issue.find({ status: { $in: OPEN_STATUSES } })
        .sort({ upvoteCount: -1, createdAt: 1 })
        .limit(5)
        .select(OPEN_FIELDS)
        .lean(),
      Issue.find({ status: { $in: OPEN_STATUSES } })
        .sort({ createdAt: 1 })
        .limit(5)
        .select(OPEN_FIELDS)
        .lean(),
    ]);

    // Weekly buckets (last 8 weeks, empty weeks included so the chart has no gaps)
    const buckets = {};
    const weekly = [];
    for (let i = 0; i < WEEKS; i += 1) {
      const d = new Date(firstWeek);
      d.setUTCDate(d.getUTCDate() + 7 * i);
      const bucket = { weekStart: dayKey(d), reported: 0, resolved: 0 };
      buckets[bucket.weekStart] = bucket;
      weekly.push(bucket);
    }
    createdRecent.forEach((i) => {
      const b = buckets[dayKey(startOfWeekUTC(i.createdAt))];
      if (b) b.reported += 1;
    });
    resolvedRecent.forEach((i) => {
      const b = buckets[dayKey(startOfWeekUTC(i.resolvedAt))];
      if (b) b.resolved += 1;
    });

    // Headline numbers
    const countFor = (status) =>
      (byStatus.find((r) => r._id === status) || {}).count || 0;
    const total = byStatus.reduce((sum, r) => sum + r.count, 0);
    const resolved = countFor("Resolved");
    const rejected = countFor("Rejected");
    const open = OPEN_STATUSES.reduce((sum, s) => sum + countFor(s), 0);
    const handled = total - rejected; // rejected reports are not "unresolved work"

    res.json({
      totals: {
        total,
        open,
        resolved,
        rejected,
        resolutionRate:
          handled > 0 ? Math.round((resolved / handled) * 100) : 0,
      },
      byStatus: byStatus
        .map((r) => ({ label: r._id || "Unknown", count: r.count }))
        .sort(byCountDesc),
      byCategory: byCategory
        .map((r) => ({ label: r._id || "Unknown", count: r.count }))
        .sort(byCountDesc),
      openByPriority: PRIORITY_ORDER.map((label) => ({
        label,
        count: (openByPriority.find((r) => r._id === label) || {}).count || 0,
      })),
      weekly,
      resolution: {
        averageHours: resolutionOverall[0]
          ? toHours(resolutionOverall[0].avgMs)
          : null,
        byCategory: resolutionByCategory
          .map((r) => ({
            label: r._id || "Unknown",
            averageHours: toHours(r.avgMs),
            count: r.count,
          }))
          .sort((a, b) => b.count - a.count),
      },
      topUpvoted,
      oldestOpen,
    });
  } catch (err) {
    next(err);
  }
};
