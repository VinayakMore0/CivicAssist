const ActivityLog = require('../models/ActivityLog');

const logActivity = async ({ issue, actor, action, from, to, metadata } = {}) => {
  try {
    await ActivityLog.create({ issue, actor, action, from, to, metadata });
  } catch (err) {
    console.error('[ActivityLog] Failed to write activity:', err.message);
  }
};

module.exports = logActivity;
