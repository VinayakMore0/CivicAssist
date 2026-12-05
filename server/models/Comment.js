const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema({
  text: { type: String, required: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  issue: { type: mongoose.Schema.Types.ObjectId, ref: 'Issue' },
  // 'public_comment'    - visible to everyone
  // 'investigation_note' - admin-only, never exposed to citizens
  // 'status_update'     - reserved for future use
  type: {
    type: String,
    enum: ['public_comment', 'investigation_note', 'status_update'],
    default: 'public_comment'
  },
  isOfficialUpdate: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Comment', commentSchema);
