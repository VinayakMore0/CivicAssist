const Evidence = require("../models/Evidence");
const Issue = require("../models/Issue");
const logActivity = require("../utils/logActivity");
const { destroyFile } = require("../utils/cloudinaryHelpers");

const isAdmin = (req) => Boolean(req.user && req.user.role === "Admin");

exports.uploadEvidence = async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({ message: "No file uploaded." });
  }

  // FIX: the multer middleware has ALREADY sent the file to Cloudinary by the time we get here.
  // If we refuse the request, delete that file so it is not orphaned.
  const reject = async (status, message) => {
    await destroyFile(req.file.filename);
    return res.status(status).json({ message });
  };

  try {
    const issue = await Issue.findById(req.params.issueId);
    if (!issue) return reject(404, "Issue not found");

    // FIX: only the person who reported the issue, or an admin, may attach evidence
    const isReporter =
      Boolean(issue.reportedBy) &&
      issue.reportedBy.toString() === req.user._id.toString();
    if (!isReporter && !isAdmin(req)) {
      return reject(
        403,
        "Only the reporter or an admin can add evidence to this issue.",
      );
    }

    // FIX: validate the caption
    const { caption } = req.body;
    if (caption !== undefined && typeof caption !== "string") {
      return reject(400, "Caption must be text.");
    }
    if (caption && caption.length > 300) {
      return reject(400, "Caption must be 300 characters or fewer.");
    }

    // NEW (feature D): only admins can upload private evidence (form field isPublic="false")
    const isPublic = !(isAdmin(req) && req.body.isPublic === "false");

    const isPdf = req.file.mimetype === "application/pdf";

    const evidence = await Evidence.create({
      issue: issue._id,
      uploadedBy: req.user._id,
      url: req.file.path,
      publicId: req.file.filename,
      mimeType: req.file.mimetype,
      fileType: isPdf ? "document" : "image",
      caption: (caption || "").trim(),
      isPublic,
    });

    const populated = await evidence.populate("uploadedBy", "username role");
    await logActivity({
      issue: issue._id,
      actor: req.user._id,
      action: "EVIDENCE_UPLOADED",
      // The caption is deliberately NOT stored here: this log is readable by everyone.
      metadata: {
        evidenceId: evidence._id,
        fileType: evidence.fileType,
        isPublic: evidence.isPublic,
      },
    });
    res.status(201).json(populated);
  } catch (err) {
    // Unexpected failure: do not leave the uploaded file behind
    await destroyFile(req.file.filename);
    next(err);
  }
};

// NOTE: routes/evidence.js must use optionalAuth on this route so req.user is available.
exports.getEvidence = async (req, res, next) => {
  try {
    const filter = { issue: req.params.issueId };

    // FIX: private evidence was returned to everyone. Now:
    //   admin            -> everything
    //   logged-in user   -> public evidence + their own uploads
    //   anonymous        -> public evidence only
    if (!isAdmin(req)) {
      if (req.user) {
        filter.$or = [
          { isPublic: { $ne: false } },
          { uploadedBy: req.user._id },
        ];
      } else {
        filter.isPublic = { $ne: false }; // also matches older records without the field
      }
    }

    const evidence = await Evidence.find(filter)
      .populate("uploadedBy", "username role")
      .sort({ createdAt: -1 });
    res.json(evidence);
  } catch (err) {
    next(err);
  }
};

exports.deleteEvidence = async (req, res, next) => {
  try {
    // FIX: the evidence must belong to the issue named in the URL
    const evidence = await Evidence.findOne({
      _id: req.params.evidenceId,
      issue: req.params.issueId,
    });
    if (!evidence)
      return res.status(404).json({ message: "Evidence not found" });

    // FIX: safe even if uploadedBy is missing
    const isUploader =
      Boolean(evidence.uploadedBy) &&
      evidence.uploadedBy.toString() === req.user._id.toString();
    if (!isUploader && !isAdmin(req)) {
      return res
        .status(403)
        .json({ message: "Not authorized to delete this evidence" });
    }

    // FIX: tries image/raw/video, so PDFs are really deleted (the old code only tried 'raw')
    await destroyFile(evidence.publicId);

    await Evidence.findByIdAndDelete(evidence._id);

    // NEW: record the deletion. Only the file type is stored, never the caption.
    await logActivity({
      issue: evidence.issue,
      actor: req.user._id,
      action: "EVIDENCE_DELETED",
      metadata: { fileType: evidence.fileType, isPublic: evidence.isPublic },
    });

    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

// NEW (feature D): PATCH /api/issues/:issueId/evidence/:evidenceId/visibility  (admin only, see routes/evidence.js)
// Body: { "isPublic": true | false }. Private evidence is hidden from everyone except admins and the uploader.
exports.setEvidenceVisibility = async (req, res, next) => {
  const { isPublic } = req.body;
  if (typeof isPublic !== "boolean") {
    return res.status(400).json({ message: "isPublic must be true or false." });
  }

  try {
    const evidence = await Evidence.findOne({
      _id: req.params.evidenceId,
      issue: req.params.issueId,
    });
    if (!evidence)
      return res.status(404).json({ message: "Evidence not found" });

    const wasPublic = evidence.isPublic !== false; // older records without the field count as public
    if (wasPublic !== isPublic) {
      evidence.isPublic = isPublic;
      await evidence.save();
      // Not shown to non-admins (see activityController), so the existence of private evidence stays hidden
      await logActivity({
        issue: evidence.issue,
        actor: req.user._id,
        action: "EVIDENCE_VISIBILITY_CHANGED",
        from: wasPublic ? "public" : "private",
        to: isPublic ? "public" : "private",
        metadata: { evidenceId: evidence._id, fileType: evidence.fileType },
      });
    }

    res.json({ _id: evidence._id, isPublic: evidence.isPublic });
  } catch (err) {
    next(err);
  }
};
