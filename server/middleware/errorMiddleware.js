const errorHandler = (err, req, res, next) => {
  const isProd = process.env.NODE_ENV === "production";
  let statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  let message = err.message;

  // FIX: honour a status the error carries itself (our upload fileFilter, body-parser, ...)
  const ownStatus = err.statusCode || err.status;
  if (ownStatus >= 400 && ownStatus < 600) statusCode = ownStatus;

  // FIX: friendly messages for body-parser errors (malformed JSON, body too large)
  if (err.type === "entity.parse.failed")
    message = "Invalid JSON in request body";
  if (err.type === "entity.too.large") message = "Request body is too large";

  // Handle Mongoose bad ObjectId
  if (err.name === "CastError" && err.kind === "ObjectId") {
    statusCode = 404;
    message = "Resource not found or invalid ID";
  }

  // Handle Mongoose Validation Error
  if (err.name === "ValidationError") {
    statusCode = 400;
    message = Object.values(err.errors)
      .map((val) => val.message)
      .join(", ");
  }

  // Handle Mongoose Duplicate Key Error
  if (err.code === 11000) {
    statusCode = 400;
    // FIX: say which field clashed
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0];
    message = field
      ? `That ${field} is already in use`
      : "Duplicate field value entered";
  }

  // Handle Multer upload errors
  if (err.name === "MulterError") {
    statusCode = 400;
    // FIX: readable message for the most common case
    message =
      err.code === "LIMIT_FILE_SIZE"
        ? "File is too large (maximum 10 MB)"
        : "File upload error: " + err.message;
  }

  // FIX: Cloudinary SDK errors are plain objects carrying http_code (the old check missed them).
  // Details are hidden in production because they can reveal configuration problems.
  if (
    err.http_code ||
    (typeof err.message === "string" && err.message.includes("Cloudinary"))
  ) {
    statusCode = err.http_code && err.http_code < 500 ? 400 : 502;
    message = isProd
      ? "File upload failed. Please try again."
      : "File upload error: " + err.message;
  }

  // FIX: always log server errors so they are not invisible once messages are hidden
  if (statusCode >= 500) console.error(err);

  // Protect secrets in production
  if (isProd && statusCode === 500) {
    message = "Internal Server Error";
  }

  res.status(statusCode).json({
    message,
    stack: isProd ? null : err.stack,
  });
};

const notFound = (req, res, next) => {
  const error = new Error(`Not Found - ${req.originalUrl}`);
  res.status(404);
  next(error);
};

module.exports = { errorHandler, notFound };
