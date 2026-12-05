const mongoose = require("mongoose");

const issueSchema = new mongoose.Schema({
  // FIX: trim + maxlength (the controller checks the same limits for clean error messages)
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, required: true, trim: true, maxlength: 2000 },
  category: {
    type: String,
    enum: ["Pothole", "Streetlight", "Garbage", "Water Leakage", "Other"],
    required: true,
  },
  publicId: { type: String, unique: true, sparse: true },
  location: {
    type: { type: String, enum: ["Point"], default: "Point" },
    coordinates: { type: [Number], index: "2dsphere" }, // [longitude, latitude]
  },
  address: { type: String, trim: true, maxlength: 300 },
  imageUrl: { type: String, maxlength: 500 },
  // FIX: 'Rejected' was offered by the admin dropdown but missing here, so choosing it always failed
  status: {
    type: String,
    enum: ["Reported", "Acknowledged", "In Progress", "Resolved", "Rejected"],
    default: "Reported",
  },
  priority: {
    type: String,
    enum: ["Low", "Medium", "High", "Critical"],
    default: "Medium",
  },
  severity: {
    type: String,
    enum: ["Low", "Medium", "High", "Critical"],
    default: "Medium",
  },
  reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  upvotes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  upvoteCount: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
  resolvedAt: { type: Date, default: null },
  resolvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
  },
  resolutionSummary: { type: String, default: null, maxlength: 1000 },
});

// FIX: indexes for the queries the app actually runs (list by status/category, "my issues", upvote lookups)
issueSchema.index({ status: 1, createdAt: -1 });
issueSchema.index({ category: 1, createdAt: -1 });
issueSchema.index({ reportedBy: 1 });

module.exports = mongoose.model("Issue", issueSchema);
