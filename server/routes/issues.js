const express = require("express");
const router = express.Router();
const { protect, adminOnly, optionalAuth } = require("../middleware/auth");
const {
  createIssue,
  listIssues,
  getIssue,
  getPublicIssue,
  getNearbyIssues,
  updateStatus,
  updatePrioritySeverity,
  toggleUpvote,
  deleteIssue,
} = require("../controllers/issueController");

router.post("/", protect, createIssue);
router.get("/", optionalAuth, listIssues);
router.get("/public/:publicId", getPublicIssue);
// NEW (feature C): must be defined BEFORE '/:issueId', otherwise "nearby" is treated as an issue id
router.get("/nearby", optionalAuth, getNearbyIssues);
router.get("/:issueId", optionalAuth, getIssue);
router.patch("/:issueId/status", protect, adminOnly, updateStatus);
router.patch(
  "/:issueId/priority-severity",
  protect,
  adminOnly,
  updatePrioritySeverity,
);
router.post("/:issueId/upvote", protect, toggleUpvote);
router.delete("/:issueId", protect, deleteIssue);

module.exports = router;
