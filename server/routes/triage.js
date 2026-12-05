const express = require("express");
const multer = require("multer");
const rateLimit = require("express-rate-limit");
const { protect } = require("../middleware/auth");
const { triagePhoto } = require("../controllers/triageController");

const router = express.Router();

// The photo is only analysed, never stored, so keep it in memory (no Cloudinary upload, no storage cost)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (["image/jpeg", "image/png"].includes(file.mimetype))
      return cb(null, true);
    const err = new Error("Only JPG or PNG images can be analysed.");
    err.statusCode = 400; // errorMiddleware uses this status
    return cb(err);
  },
});

// 5 analyses per user per 10 minutes. Runs after protect, so req.user always exists.
const triageLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 5,
  keyGenerator: (req) => req.user._id.toString(),
  message: {
    message:
      "You have used photo suggestions a lot recently. Please try again in a few minutes.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

router.post(
  "/photo",
  protect,
  triageLimiter,
  upload.single("image"),
  triagePhoto,
);

module.exports = router;
