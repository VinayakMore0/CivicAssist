const crypto = require("crypto");
const { destroyFile } = require("../utils/cloudinaryHelpers");
const Issue = require("../models/Issue");
const Comment = require("../models/Comment");
const Evidence = require("../models/Evidence");
const ActivityLog = require("../models/ActivityLog");
const logActivity = require("../utils/logActivity");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const VALID_LEVELS = ["Low", "Medium", "High", "Critical"];
// Read the allowed values from the schema so they are defined in only one place
const CATEGORIES = Issue.schema.path("category").enumValues;
const STATUSES = Issue.schema.path("status").enumValues;

const isAdmin = (req) => Boolean(req.user && req.user.role === "Admin");
const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;

// FIX 5: only http(s) links, so "javascript:..." can never be stored as an image URL
const isHttpUrl = (value) => {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch (_) {
    return false;
  }
};

// FIX 4: Number(null) and Number('') are 0, which silently became a pin at 0,0
const toNumber = (value) =>
  typeof value === "number" ||
  (typeof value === "string" && value.trim() !== "")
    ? Number(value)
    : NaN;

// FIX 1: reporter emails are visible to admins only
const reporterFields = (req) => (isAdmin(req) ? "username email" : "username");

// ---------------------------------------------------------------------------
// Controllers
// ---------------------------------------------------------------------------

exports.createIssue = async (req, res, next) => {
  const {
    title,
    description,
    category,
    address,
    imageUrl,
    coordinates,
    priority,
    severity,
  } = req.body;
  const admin = isAdmin(req);

  // FIX 5: type and length checks
  if (!isNonEmptyString(title) || !isNonEmptyString(description)) {
    return res
      .status(400)
      .json({ message: "Title and description are required." });
  }
  if (title.trim().length > 120) {
    return res
      .status(400)
      .json({ message: "Title must be 120 characters or fewer." });
  }
  if (description.trim().length > 2000) {
    return res
      .status(400)
      .json({ message: "Description must be 2000 characters or fewer." });
  }
  if (!CATEGORIES.includes(category)) {
    return res
      .status(400)
      .json({ message: `Category must be one of: ${CATEGORIES.join(", ")}` });
  }
  if (
    address !== undefined &&
    address !== null &&
    typeof address !== "string"
  ) {
    return res.status(400).json({ message: "Address must be text." });
  }
  if (imageUrl && (typeof imageUrl !== "string" || !isHttpUrl(imageUrl))) {
    return res
      .status(400)
      .json({ message: "imageUrl must be a valid http(s) link." });
  }

  try {
    const payload = {
      title: title.trim(),
      description: description.trim(),
      category,
      address: typeof address === "string" ? address.trim() : undefined,
      imageUrl: imageUrl || undefined,
      publicId: crypto.randomBytes(4).toString("hex"),
      reportedBy: req.user._id,
    };

    // Citizens may set priority/severity but cannot self-assign Critical
    if (priority && VALID_LEVELS.includes(priority)) {
      if (priority === "Critical" && !admin) {
        return res
          .status(403)
          .json({ message: "Only Admins can set Critical priority." });
      }
      payload.priority = priority;
    }
    if (severity && VALID_LEVELS.includes(severity)) {
      if (severity === "Critical" && !admin) {
        return res
          .status(403)
          .json({ message: "Only Admins can set Critical severity." });
      }
      payload.severity = severity;
    }

    // Optional coordinates [longitude, latitude].
    // FIX 4: must be real numbers inside the valid range, otherwise they are ignored.
    if (Array.isArray(coordinates) && coordinates.length === 2) {
      const lon = toNumber(coordinates[0]);
      const lat = toNumber(coordinates[1]);
      if (
        Number.isFinite(lon) &&
        Number.isFinite(lat) &&
        Math.abs(lon) <= 180 &&
        Math.abs(lat) <= 90
      ) {
        payload.location = { type: "Point", coordinates: [lon, lat] };
      }
    }

    const issue = await Issue.create(payload);
    await logActivity({
      issue: issue._id,
      actor: req.user._id,
      action: "ISSUE_CREATED",
      metadata: { title: issue.title },
    });
    res.status(201).json(issue);
  } catch (err) {
    next(err);
  }
};

exports.listIssues = async (req, res, next) => {
  const { status, category } = req.query;
  const filter = {};

  // FIX 7: filters must be plain strings from the allowed values
  if (status) {
    if (typeof status !== "string" || !STATUSES.includes(status)) {
      return res
        .status(400)
        .json({
          message: `Invalid status. Must be one of: ${STATUSES.join(", ")}`,
        });
    }
    filter.status = status;
  }
  if (category) {
    if (typeof category !== "string" || !CATEGORIES.includes(category)) {
      return res
        .status(400)
        .json({
          message: `Invalid category. Must be one of: ${CATEGORIES.join(", ")}`,
        });
    }
    filter.category = category;
  }

  // FIX 7: pagination (?page=1&limit=50). Default 100, max 200. Response is still a plain array.
  const limit = Math.min(
    Math.max(parseInt(req.query.limit, 10) || 100, 1),
    200,
  );
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

  try {
    const issues = await Issue.find(filter)
      .populate("reportedBy", reporterFields(req)) // FIX 1
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit);
    res.json(issues);
  } catch (err) {
    next(err);
  }
};

exports.getIssue = async (req, res, next) => {
  try {
    const issue = await Issue.findById(req.params.issueId)
      .populate("reportedBy", reporterFields(req)) // FIX 1
      .populate("resolvedBy", "username role");
    if (!issue) return res.status(404).json({ message: "Issue not found" });

    res.json(issue.toObject());
  } catch (err) {
    next(err);
  }
};

exports.getPublicIssue = async (req, res, next) => {
  try {
    const issue = await Issue.findOne({ publicId: req.params.publicId })
      .populate("reportedBy", "username")
      .populate("resolvedBy", "username role");

    if (!issue) return res.status(404).json({ message: "Issue not found" });

    // Fetch only public comments and evidence
    const publicComments = await Comment.find({
      issue: issue._id,
      $or: [{ type: "public_comment" }, { type: { $exists: false } }],
    })
      .populate("author", "username role")
      .sort({ createdAt: -1 });
    const publicEvidence = await Evidence.find({
      issue: issue._id,
      isPublic: { $ne: false },
    })
      .populate("uploadedBy", "username role")
      .sort({ createdAt: -1 });

    res.json({
      ...issue.toObject(),
      comments: publicComments,
      evidence: publicEvidence,
    });
  } catch (err) {
    next(err);
  }
};

exports.updateStatus = async (req, res, next) => {
  const { status, resolutionSummary } = req.body;

  // FIX 3: validate before touching the issue
  if (!STATUSES.includes(status)) {
    return res
      .status(400)
      .json({
        message: `Invalid status. Must be one of: ${STATUSES.join(", ")}`,
      });
  }
  if (resolutionSummary !== undefined && resolutionSummary !== null) {
    if (typeof resolutionSummary !== "string") {
      return res
        .status(400)
        .json({ message: "resolutionSummary must be text." });
    }
    if (resolutionSummary.trim().length > 1000) {
      return res
        .status(400)
        .json({
          message: "resolutionSummary must be 1000 characters or fewer.",
        });
    }
  }

  try {
    const issue = await Issue.findById(req.params.issueId);
    if (!issue) return res.status(404).json({ message: "Issue not found" });

    const previousStatus = issue.status;
    issue.status = status;
    issue.updatedAt = Date.now();

    // Handle resolution data
    if (status === "Resolved") {
      issue.resolvedAt = Date.now();
      issue.resolvedBy = req.user._id;
      if (resolutionSummary && resolutionSummary.trim()) {
        issue.resolutionSummary = resolutionSummary.trim();
      }
    } else if (previousStatus === "Resolved") {
      // Moving away from Resolved: clear resolution fields
      issue.resolvedAt = null;
      issue.resolvedBy = null;
      issue.resolutionSummary = null;
    }

    await issue.save();
    const populated = await issue.populate("resolvedBy", "username role");
    await logActivity({
      issue: issue._id,
      actor: req.user._id,
      action: "STATUS_CHANGED",
      from: previousStatus,
      to: status,
      metadata:
        status === "Resolved"
          ? { resolutionSummary: issue.resolutionSummary }
          : undefined,
    });
    res.json(populated);
  } catch (err) {
    next(err);
  }
};

exports.updatePrioritySeverity = async (req, res, next) => {
  const { priority, severity } = req.body;

  if (priority && !VALID_LEVELS.includes(priority)) {
    return res
      .status(400)
      .json({
        message: `Invalid priority. Must be one of: ${VALID_LEVELS.join(", ")}`,
      });
  }
  if (severity && !VALID_LEVELS.includes(severity)) {
    return res
      .status(400)
      .json({
        message: `Invalid severity. Must be one of: ${VALID_LEVELS.join(", ")}`,
      });
  }
  if (!priority && !severity) {
    return res
      .status(400)
      .json({ message: "Provide at least one of: priority, severity." });
  }

  try {
    const issue = await Issue.findById(req.params.issueId);
    if (!issue) return res.status(404).json({ message: "Issue not found" });

    const previousPriority = issue.priority;
    const previousSeverity = issue.severity;

    if (priority) issue.priority = priority;
    if (severity) issue.severity = severity;
    issue.updatedAt = Date.now();
    await issue.save();

    // NEW: record real changes in the activity timeline (nothing is logged if the value did not change)
    if (priority && priority !== previousPriority) {
      await logActivity({
        issue: issue._id,
        actor: req.user._id,
        action: "PRIORITY_CHANGED",
        from: previousPriority,
        to: priority,
      });
    }
    if (severity && severity !== previousSeverity) {
      await logActivity({
        issue: issue._id,
        actor: req.user._id,
        action: "SEVERITY_CHANGED",
        from: previousSeverity,
        to: severity,
      });
    }

    res.json({
      _id: issue._id,
      priority: issue.priority,
      severity: issue.severity,
    });
  } catch (err) {
    next(err);
  }
};

exports.toggleUpvote = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const userId = req.user._id;

    // FIX 2: atomic database operations instead of read -> splice -> save.
    // $addToSet / $pull cannot lose another user's vote or add the same user twice.
    const alreadyUpvoted = await Issue.exists({
      _id: issueId,
      upvotes: userId,
    });
    const update = alreadyUpvoted
      ? { $pull: { upvotes: userId } }
      : { $addToSet: { upvotes: userId } };

    const issue = await Issue.findByIdAndUpdate(issueId, update, { new: true });
    if (!issue) return res.status(404).json({ message: "Issue not found" });

    // Keep the cached counter in sync with the array (self-heals on every toggle)
    if (issue.upvoteCount !== issue.upvotes.length) {
      await Issue.updateOne(
        { _id: issue._id },
        { $set: { upvoteCount: issue.upvotes.length } },
      );
    }

    res.json({ upvoteCount: issue.upvotes.length });
  } catch (err) {
    next(err);
  }
};

exports.deleteIssue = async (req, res, next) => {
  try {
    const issue = await Issue.findById(req.params.issueId);
    if (!issue) return res.status(404).json({ message: "Issue not found" });

    // FIX 6: safe even if reportedBy is missing (deleted user / legacy data)
    const admin = isAdmin(req);
    const isOwner =
      Boolean(issue.reportedBy) &&
      issue.reportedBy.toString() === req.user._id.toString();

    if (!admin && !isOwner) {
      return res.status(403).json({ message: "Forbidden" });
    }
    // FIX 6: citizens can only withdraw a report before anyone has started on it
    if (!admin && issue.status !== "Reported") {
      return res.status(403).json({
        message:
          "You can only delete an issue before it has been acknowledged. Please contact an admin.",
      });
    }

    // Clean up Evidence files on Cloudinary (in parallel; one failure must not stop the rest)
    const evidenceList = await Evidence.find({ issue: issue._id });
    // FIX: destroyFile tries image/raw/video, so PDFs are really deleted too
    await Promise.allSettled(
      evidenceList.map((ev) => destroyFile(ev.publicId)),
    );
    await Evidence.deleteMany({ issue: issue._id });

    // Clean up Comments and ActivityLogs
    // NOTE: the main issue image is not deleted from Cloudinary because its public_id is not stored.
    await Comment.deleteMany({ issue: issue._id });
    await ActivityLog.deleteMany({ issue: issue._id });

    await Issue.findByIdAndDelete(req.params.issueId);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

// ---------------------------------------------------------------------------
// NEW (feature C, duplicate detection)
// GET /api/issues/nearby?lat=19.07&lng=72.87[&radius=200][&category=Pothole]
// Returns up to 5 OPEN issues within `radius` metres, closest first. The report form uses it to
// suggest upvoting an existing report instead of creating a duplicate.
// Distance is computed here (haversine) instead of with a $near query, so it works whatever geo
// index the database has. For a very large database, switch to a 2dsphere $near query.
// ---------------------------------------------------------------------------
const EARTH_RADIUS_M = 6371000;
const toRad = (deg) => (deg * Math.PI) / 180;
const haversineMeters = (lat1, lon1, lat2, lon2) => {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
};

exports.getNearbyIssues = async (req, res, next) => {
  const lat = toNumber(req.query.lat);
  const lng = toNumber(req.query.lng);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    return res.status(400).json({ message: "Valid lat and lng are required." });
  }

  const radius = Math.min(
    Math.max(parseInt(req.query.radius, 10) || 200, 50),
    1000,
  );

  const { category } = req.query;
  if (
    category !== undefined &&
    category !== "" &&
    (typeof category !== "string" || !CATEGORIES.includes(category))
  ) {
    return res
      .status(400)
      .json({
        message: `Invalid category. Must be one of: ${CATEGORIES.join(", ")}`,
      });
  }

  try {
    const filter = {
      status: { $in: ["Reported", "Acknowledged", "In Progress"] },
      "location.coordinates": { $size: 2 }, // only issues that have a pin
    };
    if (category) filter.category = category;

    const candidates = await Issue.find(filter)
      .select(
        "title category status address upvoteCount upvotes location createdAt",
      )
      .sort({ createdAt: -1 })
      .limit(1000)
      .lean();

    const me = req.user ? String(req.user._id) : null;

    const results = candidates
      .filter((i) => i.location.coordinates.every(Number.isFinite))
      .map((i) => ({
        i,
        distance: haversineMeters(
          lat,
          lng,
          i.location.coordinates[1],
          i.location.coordinates[0],
        ),
      }))
      .filter(({ distance }) => distance <= radius)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5)
      .map(({ i, distance }) => ({
        _id: i._id,
        title: i.title,
        category: i.category,
        status: i.status,
        address: i.address,
        upvoteCount: i.upvoteCount || 0,
        createdAt: i.createdAt,
        distanceMeters: Math.round(distance),
        upvoted:
          Boolean(me) && (i.upvotes || []).some((id) => String(id) === me),
      }));

    res.json(results);
  } catch (err) {
    next(err);
  }
};
