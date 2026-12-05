const Comment = require("../models/Comment");
const Issue = require("../models/Issue");
const logActivity = require("../utils/logActivity");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const COMMENT_MAX = 1000;
const NOTE_MAX = 2000;

// Read the allowed types from the schema when it defines an enum, otherwise use the two we know
const schemaTypes =
  Comment.schema.path("type") && Comment.schema.path("type").enumValues;
const COMMENT_TYPES =
  schemaTypes && schemaTypes.length
    ? schemaTypes
    : ["public_comment", "investigation_note"];

// FIX: text must be a real string. `{"text": 123}` used to crash with "text.trim is not a function",
// and there was no length limit at all.
const validateText = (text, max, label) => {
  if (typeof text !== "string" || !text.trim())
    return `${label} text is required.`;
  if (text.trim().length > max)
    return `${label} must be ${max} characters or fewer.`;
  return null;
};

const sameId = (a, b) => Boolean(a) && a.toString() === b.toString();

// ---------------------------------------------------------------------------
// Controllers
// ---------------------------------------------------------------------------

// POST /api/issues/:issueId/comments
// Authenticated users (any role) — creates a public comment
exports.addComment = async (req, res, next) => {
  const { text } = req.body;
  const textError = validateText(text, COMMENT_MAX, "Comment");
  if (textError) return res.status(400).json({ message: textError });

  try {
    const issue = await Issue.findById(req.params.issueId);
    if (!issue) return res.status(404).json({ message: "Issue not found" });

    const comment = await Comment.create({
      text: text.trim(),
      author: req.user._id,
      issue: issue._id,
      type: "public_comment",
      isOfficialUpdate: req.user.role === "Admin",
    });
    const populated = await comment.populate("author", "username role");
    await logActivity({
      issue: issue._id,
      actor: req.user._id,
      action: "COMMENT_ADDED",
      metadata: { commentId: comment._id },
    });
    res.status(201).json(populated);
  } catch (err) {
    next(err);
  }
};

// POST /api/issues/:issueId/comments/investigation
// Admin only — creates a private investigation note
exports.addInvestigationNote = async (req, res, next) => {
  const { text } = req.body;
  const textError = validateText(text, NOTE_MAX, "Note");
  if (textError) return res.status(400).json({ message: textError });

  try {
    const issue = await Issue.findById(req.params.issueId);
    if (!issue) return res.status(404).json({ message: "Issue not found" });

    const note = await Comment.create({
      text: text.trim(),
      author: req.user._id,
      issue: issue._id,
      type: "investigation_note",
      isOfficialUpdate: true,
    });
    const populated = await note.populate("author", "username role");
    await logActivity({
      issue: issue._id,
      actor: req.user._id,
      action: "INVESTIGATION_NOTE_ADDED",
      metadata: { noteId: note._id },
    });
    res.status(201).json(populated);
  } catch (err) {
    next(err);
  }
};

// GET /api/issues/:issueId/comments
// Public — returns comments; investigation_notes are stripped unless caller is Admin
// Optional ?type= query param to filter by a single type (Admin only for investigation_note)
exports.listComments = async (req, res, next) => {
  try {
    const callerIsAdmin = Boolean(req.user && req.user.role === "Admin");
    const { type } = req.query;

    // FIX: clamp pagination. Before, limit=100000 returned everything, and limit=abc or page=-1 gave a 500.
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 5, 1), 50);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

    // Build the query
    const query = { issue: req.params.issueId };

    if (type !== undefined && type !== "") {
      // FIX: type must be a plain string from the allowed list. An object such as ?type[$ne]=x used to
      // skip the investigation-note check below (only the sanitizer stopped it).
      if (typeof type !== "string" || !COMMENT_TYPES.includes(type)) {
        return res
          .status(400)
          .json({
            message: `Invalid type. Must be one of: ${COMMENT_TYPES.join(", ")}`,
          });
      }
      // Guard: non-admins cannot request investigation_notes directly
      if (type === "investigation_note" && !callerIsAdmin) {
        return res.status(403).json({ message: "Forbidden" });
      }
      if (type === "public_comment") {
        query.$or = [{ type: "public_comment" }, { type: { $exists: false } }];
      } else {
        query.type = type;
      }
    } else if (!callerIsAdmin) {
      // Without an explicit type filter, hide investigation_notes from non-admins
      query.type = { $ne: "investigation_note" };
    }

    const total = await Comment.countDocuments(query);

    const comments = await Comment.find(query)
      .populate("author", "username role")
      .sort({ createdAt: 1 })
      .skip((page - 1) * limit)
      .limit(limit);

    res.json({
      comments,
      total,
      page,
      pages: Math.ceil(total / limit),
    });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/issues/:issueId/comments/:commentId
// Update a comment (author only)
exports.updateComment = async (req, res, next) => {
  const { text } = req.body;
  // First check against the largest limit; the exact limit for this comment's type is checked below
  const textError = validateText(text, NOTE_MAX, "Comment");
  if (textError) return res.status(400).json({ message: textError });

  try {
    // FIX: the comment must belong to the issue named in the URL
    const comment = await Comment.findOne({
      _id: req.params.commentId,
      issue: req.params.issueId,
    });
    if (!comment) return res.status(404).json({ message: "Comment not found" });

    // Only the author can edit (FIX: safe if the author is missing)
    if (!sameId(comment.author, req.user._id)) {
      return res
        .status(403)
        .json({ message: "Not authorized to edit this comment" });
    }

    // Public comments keep the shorter limit; notes (admin-only) may use the longer one
    const limitForThis =
      comment.type === "investigation_note" ? NOTE_MAX : COMMENT_MAX;
    if (text.trim().length > limitForThis) {
      return res
        .status(400)
        .json({
          message: `Comment must be ${limitForThis} characters or fewer.`,
        });
    }

    comment.text = text.trim();
    comment.updatedAt = Date.now();
    await comment.save();

    const populated = await comment.populate("author", "username role");
    res.json(populated);
  } catch (err) {
    next(err);
  }
};

// DELETE /api/issues/:issueId/comments/:commentId
// Delete a comment (author or Admin)
exports.deleteComment = async (req, res, next) => {
  try {
    // FIX: the comment must belong to the issue named in the URL
    const comment = await Comment.findOne({
      _id: req.params.commentId,
      issue: req.params.issueId,
    });
    if (!comment) return res.status(404).json({ message: "Comment not found" });

    const isAdmin = req.user.role === "Admin";
    const isAuthor = sameId(comment.author, req.user._id); // FIX: safe if the author is missing

    if (!isAdmin && !isAuthor) {
      return res
        .status(403)
        .json({ message: "Not authorized to delete this comment" });
    }

    await Comment.findByIdAndDelete(comment._id);

    // NEW: log removed public comments, so an admin deleting a citizen's comment is visible.
    // Investigation notes are admin-only, so their deletion is deliberately not shown in the public timeline.
    if (comment.type !== "investigation_note") {
      await logActivity({
        issue: comment.issue,
        actor: req.user._id,
        action: "COMMENT_DELETED",
        metadata: { commentId: comment._id, byAdmin: isAdmin && !isAuthor },
      });
    }

    res.status(204).send();
  } catch (err) {
    next(err);
  }
};
