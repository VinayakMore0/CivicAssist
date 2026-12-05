const jwt = require("jsonwebtoken");
const User = require('../models/User');

// FIX 10: "Bearer " with the trailing space, and one place that reads the header
const getToken = (req) => {
  const header = req.headers.authorization;
  return header && header.startsWith("Bearer ") ? header.split(" ")[1] : null;
};

// Returns the user for a valid token, or null. Throws if the token is invalid/expired.
// (Previously this logic was copy-pasted in protect and optionalAuth.)
const resolveUser = async (token) => {
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const user = await User.findById(decoded.id).select("-password");
  if (!user) return null;

  // FIX 8: reject tokens issued before the password was last changed.
  // (JWT "iat" is in seconds, so compare in seconds.)
  if (
    user.passwordChangedAt &&
    decoded.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)
  ) {
    return null;
  }
  return user;
};

exports.protect = async (req, res, next) => {
  const token = getToken(req);
  if (!token)
    return res.status(401).json({ message: "Not authorized, token missing" });

  try {
    const user = await resolveUser(token);
    if (!user) return res.status(401).json({ message: "Not authorized" });
    req.user = user;
    next();
  } catch (err) {
    // Bad/expired token -> 401. Anything else (e.g. database down) -> real error handler.
    if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
      return res.status(401).json({ message: "Not authorized, token failed" });
    }
    next(err);
  }
};

exports.adminOnly = (req, res, next) => {
  if (req.user && req.user.role === "Admin") return next();
  return res.status(403).json({ message: "Admin only" });
};

// Attaches req.user if a valid token is present, but never blocks the request.
// Used on public routes that need to know the caller's role (e.g. hiding investigation notes).
exports.optionalAuth = async (req, res, next) => {
  const token = getToken(req);
  if (!token) return next(); // no token -> continue as anonymous

  try {
    const user = await resolveUser(token);
    if (user) req.user = user;
  } catch (_) {
    // invalid token -> treat as anonymous, do not block
  }
  next();
};
