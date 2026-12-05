const express = require("express");
const router = express.Router({ mergeParams: true });
const { protect, adminOnly, optionalAuth } = require("../middleware/auth");
const upload = require("../middleware/upload");
const {
  uploadEvidence,
  getEvidence,
  deleteEvidence,
  setEvidenceVisibility,
} = require("../controllers/evidenceController");

router.post("/", protect, upload.single("file"), uploadEvidence);
router.get("/", optionalAuth, getEvidence);
// NEW (feature D): admins can switch evidence between public and private
router.patch(
  "/:evidenceId/visibility",
  protect,
  adminOnly,
  setEvidenceVisibility,
);
router.delete("/:evidenceId", protect, deleteEvidence);

module.exports = router;
