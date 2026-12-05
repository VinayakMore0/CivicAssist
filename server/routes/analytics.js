const express = require("express");
const router = express.Router();
const { protect, adminOnly } = require("../middleware/auth");
const {
  getMyAnalytics,
  getOverview,
} = require("../controllers/analyticsController");

router.get("/me", protect, getMyAnalytics);

// NEW (feature A): system-wide insights, admins only
router.get("/overview", protect, adminOnly, getOverview);

module.exports = router;
