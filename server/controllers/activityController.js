const ActivityLog = require("../models/ActivityLog");

// GET /api/issues/:issueId/activity
// Admins see everything. Everyone else does not see investigation notes, evidence visibility
// changes, or anything about private evidence.
exports.getActivity = async (req, res, next) => {
  try {
    const callerIsAdmin = Boolean(req.user && req.user.role === "Admin");

    const query = { issue: req.params.issueId };
    if (!callerIsAdmin) {
      query.action = {
        $nin: ["INVESTIGATION_NOTE_ADDED", "EVIDENCE_VISIBILITY_CHANGED"],
      };
      // Entries about evidence record metadata.isPublic; hide the ones about private evidence
      query["metadata.isPublic"] = { $ne: false };
    }

    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 50, 1),
      100,
    );

    const logs = await ActivityLog.find(query)
      .populate("actor", "username role")
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    // Older evidence entries stored the caption in metadata; never show that to non-admins
    if (!callerIsAdmin) {
      logs.forEach((log) => {
        if (log.metadata) delete log.metadata.caption;
      });
    }

    res.json(logs);
  } catch (err) {
    next(err);
  }
};
