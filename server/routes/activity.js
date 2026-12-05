const express = require('express');
const router = express.Router({ mergeParams: true });
const { optionalAuth } = require('../middleware/auth');
const { getActivity } = require('../controllers/activityController');

router.get('/', optionalAuth, getActivity);

module.exports = router;
