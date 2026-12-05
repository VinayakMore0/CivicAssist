const mongoose = require("mongoose");

const evidenceSchema = new mongoose.Schema({
  issue: { type: mongoose.Schema.Types.ObjectId, ref: "Issue", required: true },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  url: { type: String, required: true },
  publicId: { type: String, required: true },
  mimeType: { type: String },
  fileType: { type: String, enum: ["image", "document"], default: "image" },
  caption: { type: String, trim: true, maxlength: 300 }, // FIX: matches the limit in evidenceController
  isPublic: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
});

// FIX: every evidence query filters by issue, so index it
evidenceSchema.index({ issue: 1, createdAt: -1 });

module.exports = mongoose.model("Evidence", evidenceSchema);
