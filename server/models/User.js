const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    username: { type: String, trim: true, maxlength: 40 },

    // FIX 6: lowercase + trim so "A@x.com" and "a@x.com" are one account
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please enter a valid email address"],
    },

    password: { type: String, required: true },
    role: { type: String, enum: ["Citizen", "Admin"], default: "Citizen" },

    // FIX 4: select:false keeps these out of normal queries and API responses.
    // They can still be used in query filters (as resetPassword does).
    resetPasswordToken: { type: String, select: false }, // stores a SHA-256 hash, not the raw token
    resetPasswordExpires: { type: Date, select: false },

    // FIX 8: set when the password changes; older JWTs are rejected by the middleware
    passwordChangedAt: { type: Date },
  },
  { timestamps: true }, // createdAt + updatedAt (replaces the manual createdAt field)
);

module.exports = mongoose.model("User", userSchema);
