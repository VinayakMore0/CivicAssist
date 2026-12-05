const mongoose = require("mongoose");

const activityLogSchema = new mongoose.Schema({
  issue: { type: mongoose.Schema.Types.ObjectId, ref: "Issue", required: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  action: {
    type: String,
    required: true,
    enum: [
      "ISSUE_CREATED",
      "COMMENT_ADDED",
      "COMMENT_DELETED", // NEW
      "INVESTIGATION_NOTE_ADDED",
      "EVIDENCE_UPLOADED",
      "EVIDENCE_DELETED",
      "EVIDENCE_VISIBILITY_CHANGED", // NEW
      "STATUS_CHANGED",
      "PRIORITY_CHANGED", // NEW
      "SEVERITY_CHANGED", // NEW
    ],
  },
  from: { type: String },
  to: { type: String },
  metadata: { type: mongoose.Schema.Types.Mixed },
  createdAt: { type: Date, default: Date.now },
});

// NEW: every activity query filters by issue and sorts by date, so index exactly that
activityLogSchema.index({ issue: 1, createdAt: -1 });

module.exports = mongoose.model("ActivityLog", activityLogSchema);
