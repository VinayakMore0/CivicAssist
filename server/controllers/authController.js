const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const User = require("../models/User");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// FIX 7: one shared password rule (it used to be copy-pasted twice and it
// rejected valid special characters such as # _ -).
const PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d\s]).{8,72}$/;
const PASSWORD_MESSAGE =
  "Password must be 8-72 characters and include an uppercase letter, a lowercase letter, a number and a special character.";

// FIX 3: only accept real strings. Blocks objects like {"$ne": ""} (NoSQL
// injection) and stops bcrypt from crashing on non-string input.
const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;

// FIX 6: "A@x.com" and "a@x.com" must be the same account.
const normalizeEmail = (email) => email.trim().toLowerCase();

// FIX 4: only a hash of the reset token is stored in the database.
const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

// FIX 2: constant-time comparison for the admin key.
const safeEqual = (a, b) => {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

// FIX 11: compared against when the user does not exist, so login takes the
// same time whether or not the email is registered.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

const GENERIC_RESET_MESSAGE =
  "If an account with that email exists, a password reset link has been sent.";

const generateToken = (user) => {
  return jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });
};

// Real SMTP if configured. Otherwise an Ethereal test inbox, but NEVER in production.
const getTransporter = async () => {
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const port = Number(process.env.SMTP_PORT) || 587;
    return {
      isTest: false,
      transporter: nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: port === 465,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      }),
    };
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("SMTP is not configured");
  }

  const testAccount = await nodemailer.createTestAccount();
  return {
    isTest: true,
    transporter: nodemailer.createTransport({
      host: "smtp.ethereal.email",
      port: 587,
      auth: { user: testAccount.user, pass: testAccount.pass },
    }),
  };
};

// ---------------------------------------------------------------------------
// Controllers
// ---------------------------------------------------------------------------

exports.register = async (req, res, next) => {
  const { username, email, password, role, adminKey } = req.body;

  // FIX 3: type checks, not just "is it truthy"
  if (![username, email, password].every(isNonEmptyString)) {
    return res.status(400).json({ message: "Please enter all fields" });
  }

  if (!PASSWORD_REGEX.test(password)) {
    return res.status(400).json({ message: PASSWORD_MESSAGE });
  }

  // FIX 2: admin self-registration is disabled unless explicitly enabled.
  // Preferred way to create admins: `npm run create-admin`.
  let userRole = "Citizen";
  if (typeof role === "string" && role.toLowerCase() === "admin") {
    if (process.env.ALLOW_ADMIN_SIGNUP !== "true") {
      return res
        .status(403)
        .json({ message: "Admin registration is disabled" });
    }
    if (
      !process.env.ADMIN_SECRET_KEY ||
      !isNonEmptyString(adminKey) ||
      !safeEqual(adminKey, process.env.ADMIN_SECRET_KEY)
    ) {
      return res.status(403).json({ message: "Invalid admin key" });
    }
    userRole = "Admin";
  }

  try {
    const cleanEmail = normalizeEmail(email);
    const existing = await User.findOne({ email: cleanEmail });
    if (existing)
      return res.status(400).json({ message: "Email already in use" });

    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({
      username: username.trim(),
      email: cleanEmail,
      password: hashed,
      role: userRole,
    });

    const token = generateToken(user);
    // FIX 9: include role, same shape as login
    res.status(201).json({
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    // Two simultaneous sign-ups with the same email: unique index catches the second one
    if (err.code === 11000)
      return res.status(400).json({ message: "Email already in use" });
    next(err);
  }
};

exports.login = async (req, res, next) => {
  const { email, password } = req.body;

  // FIX 3
  if (!isNonEmptyString(email) || !isNonEmptyString(password)) {
    return res.status(400).json({ message: "Please enter email and password" });
  }

  try {
    const user = await User.findOne({ email: normalizeEmail(email) });

    // FIX 11: always run bcrypt, even for unknown emails
    const passwordOk = await bcrypt.compare(
      password,
      user ? user.password : DUMMY_HASH,
    );

    // Status kept at 400 on purpose; 401 would be more correct but check api.js first
    if (!user || !passwordOk)
      return res.status(400).json({ message: "Invalid credentials" });

    const token = generateToken(user);
    res.json({
      token,
      user: { id: user._id, username: user.username, role: user.role },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get current user data
// @route   GET /api/auth/user
// @access  Private
exports.getUser = async (req, res, next) => {
  try {
    // req.user is attached by the auth middleware
    const user = await User.findById(req.user.id).select("-password");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    res.json(user);
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/forgot
exports.forgotPassword = async (req, res, next) => {
  const { email } = req.body;

  if (!isNonEmptyString(email)) {
    return res.status(400).json({ message: "Please enter your email." });
  }

  try {
    const user = await User.findOne({ email: normalizeEmail(email) });

    // FIX 5: same answer whether or not the account exists
    if (!user) return res.json({ message: GENERIC_RESET_MESSAGE });

    // FIX 4: the raw token only goes in the email; the DB keeps its hash
    const token = crypto.randomBytes(32).toString("hex");
    user.resetPasswordToken = hashToken(token);
    user.resetPasswordExpires = Date.now() + 60 * 60 * 1000; // 1 hour
    await user.save();

    const { transporter, isTest } = await getTransporter();

    const resetLink = `${process.env.FRONTEND_URL || "http://localhost:5173"}/reset/${token}`;
    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM || "no-reply@civic-assist.local",
      to: user.email,
      subject: "Civic-Assist Password Reset",
      text: `You requested a password reset. Use this link (valid for 1 hour): ${resetLink}`,
      html: `<p>You requested a password reset. Click the link below to reset your password (valid for 1 hour).</p><p><a href="${resetLink}">${resetLink}</a></p>`,
    });

    const response = { message: GENERIC_RESET_MESSAGE };

    // FIX 1: DEV ONLY. The Ethereal preview page contains the reset link, so it
    // must never be returned in production. Set NODE_ENV=production when you deploy.
    if (isTest) response.previewUrl = nodemailer.getTestMessageUrl(info);

    return res.json(response);
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/reset/:token
exports.resetPassword = async (req, res, next) => {
  const { token } = req.params;
  const { password } = req.body;

  // FIX 3 + FIX 7: validate before touching the database
  if (!isNonEmptyString(password) || !PASSWORD_REGEX.test(password)) {
    return res.status(400).json({ message: PASSWORD_MESSAGE });
  }

  try {
    // FIX 4: look the token up by its hash
    const user = await User.findOne({
      resetPasswordToken: hashToken(token),
      resetPasswordExpires: { $gt: Date.now() },
    });
    if (!user) {
      return res
        .status(400)
        .json({ message: "Password reset token is invalid or has expired." });
    }

    user.password = await bcrypt.hash(password, 10);
    user.passwordChangedAt = new Date(); // FIX 8: invalidates tokens issued before now
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    res.json({ message: "Password has been reset." });
  } catch (err) {
    next(err);
  }
};
