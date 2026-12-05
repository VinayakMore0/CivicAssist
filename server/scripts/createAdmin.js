#!/usr/bin/env node
// Creates an admin account, or promotes an existing account to Admin.
//
//   PowerShell:  $env:ADMIN_EMAIL="you@example.com"; $env:ADMIN_PASSWORD="Str0ng@Pass1"; npm run create-admin
//   (or put ADMIN_EMAIL / ADMIN_USERNAME / ADMIN_PASSWORD in server/.env, then remove the password again)

// FIX: load server/.env. The old script only worked if MONGO_URI was already set in the terminal,
// otherwise it stopped with "MONGO_URI environment variable is required".
require("dotenv").config({
  path: require("path").join(__dirname, "..", ".env"),
});

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User");

// Same password rule as the registration form
const PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d\s]).{8,72}$/;

async function main() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error("MONGO_URI is missing. Add it to server/.env");
    process.exit(1);
  }

  const email = (process.env.ADMIN_EMAIL || "admin@civic-assist.local")
    .trim()
    .toLowerCase();
  const username = process.env.ADMIN_USERNAME || "admin";
  const password = process.env.ADMIN_PASSWORD;

  // FIX: the two old options (useNewUrlParser / useUnifiedTopology) are not needed with Mongoose 7
  await mongoose.connect(uri);
  console.log("Connected to MongoDB");

  const existing = await User.findOne({ email });
  if (existing) {
    existing.role = "Admin";
    await existing.save();
    console.log(`${email} already existed and is now an Admin.`);
    await mongoose.disconnect();
    return;
  }

  // FIX: no built-in default password. The old default (Admin@1234) was public in the repository
  // and was printed to the terminal.
  if (!password) {
    console.error(
      "ADMIN_PASSWORD is required to create a new admin (see the usage line at the top of this file).",
    );
    process.exit(1);
  }
  if (!PASSWORD_REGEX.test(password)) {
    console.error(
      "ADMIN_PASSWORD must be 8-72 characters with an uppercase letter, a lowercase letter, a number and a special character.",
    );
    process.exit(1);
  }

  const hashed = await bcrypt.hash(password, 10);
  await User.create({ username, email, password: hashed, role: "Admin" });
  console.log(`Admin created: ${email} (username: ${username})`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
