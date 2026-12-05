const express = require('express');
const router = express.Router({ mergeParams: true });
const { protect, adminOnly, optionalAuth } = require('../middleware/auth');
const { addComment, addInvestigationNote, listComments, updateComment, deleteComment } = require('../controllers/commentController');

// POST /api/issues/:issueId/comments/investigation — Admin only
// IMPORTANT: must be defined before GET / to avoid route conflicts
router.post('/investigation', protect, adminOnly, addInvestigationNote);

// POST /api/issues/:issueId/comments — authenticated users (any role)
router.post('/', protect, addComment);

// GET /api/issues/:issueId/comments — public; optionalAuth lets controller hide investigation_notes from non-admins
router.get('/', optionalAuth, listComments);

// PATCH /api/issues/:issueId/comments/:commentId — edit comment (author only)
router.patch('/:commentId', protect, updateComment);

// DELETE /api/issues/:issueId/comments/:commentId — delete comment (author or Admin)
router.delete('/:commentId', protect, deleteComment);

module.exports = router;

