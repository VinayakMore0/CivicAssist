const crypto = require("crypto");
const multer = require("multer");
const cloudinary = require("cloudinary").v2;
const { CloudinaryStorage } = require("multer-storage-cloudinary");

// FIX: warn at startup. A missing/wrong value otherwise shows up later as a confusing
// Cloudinary error such as "Invalid cloud_name".
[
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
].forEach((name) => {
  if (!process.env[name]) {
    console.warn(
      `[upload] ${name} is not set in .env, so file uploads will fail.`,
    );
  }
});

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// One storage per set of allowed formats (Cloudinary enforces allowed_formats server-side)
const makeStorage = (allowedFormats) =>
  new CloudinaryStorage({
    cloudinary: cloudinary,
    params: async (req, file) => ({
      folder: "civic-assist",
      resource_type: "auto",
      allowed_formats: allowedFormats,
      // FIX: Math.random()*1000 has only 1000 possible values; use real randomness
      public_id:
        "file-" + Date.now() + "-" + crypto.randomBytes(4).toString("hex"),
    }),
  });

// FIX: reject wrong file types BEFORE anything is sent to Cloudinary.
// (The browser-supplied MIME type can be faked; allowed_formats above is the server-side backstop.)
const makeFileFilter = (allowedMimeTypes, errorMessage) => (req, file, cb) => {
  if (allowedMimeTypes.includes(file.mimetype)) return cb(null, true);
  const err = new Error(errorMessage);
  err.statusCode = 400; // errorMiddleware uses this status
  cb(err);
};

const limits = { fileSize: 10 * 1024 * 1024 }; // 10MB limit

// Evidence uploads: JPG, PNG or PDF
const upload = multer({
  storage: makeStorage(["jpg", "jpeg", "png", "pdf"]),
  fileFilter: makeFileFilter(
    ["image/jpeg", "image/png", "application/pdf"],
    "Only JPG, PNG or PDF files are allowed.",
  ),
  limits,
});

// FIX: the main issue photo is shown in an <img>, so a PDF makes no sense there.
// Use as: upload.imageOnly.single('image')
upload.imageOnly = multer({
  storage: makeStorage(["jpg", "jpeg", "png"]),
  fileFilter: makeFileFilter(
    ["image/jpeg", "image/png"],
    "Only JPG or PNG images are allowed.",
  ),
  limits,
});

module.exports = upload;
