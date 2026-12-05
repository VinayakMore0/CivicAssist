const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();
const { protect } = require("../middleware/auth");
const {
  analyzeIssue,
  improveReport,
  summarizeCase,
  explainNote,
} = require("../controllers/aiController");

// FIX: every AI call costs Gemini quota. Limit each logged-in user (not each IP) to 20 calls per 10 minutes.
// This runs AFTER protect, so req.user always exists here.
const aiLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  keyGenerator: (req) => req.user._id.toString(),
  message: {
    message:
      "You have used the AI assistant a lot recently. Please try again in a few minutes.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// All AI routes require authentication to prevent abuse
router.post("/analyze-issue", protect, aiLimiter, analyzeIssue);
router.post("/improve-report", protect, aiLimiter, improveReport);
router.post("/summarize-case", protect, aiLimiter, summarizeCase);
router.post("/explain-note", protect, aiLimiter, explainNote);

module.exports = router;
