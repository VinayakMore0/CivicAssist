require('dotenv').config();
const mongoose = require('mongoose');
const crypto = require('crypto');
const Issue = require('../models/Issue');

mongoose.connect(process.env.MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(async () => {
    console.log('Connected to DB');
    const issues = await Issue.find({ publicId: { $exists: false } });
    for (const issue of issues) {
      issue.publicId = crypto.randomBytes(4).toString('hex');
      await issue.save();
    }
    console.log(`Migrated ${issues.length} issues`);
    process.exit(0);
  })
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
