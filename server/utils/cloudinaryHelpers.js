const cloudinary = require("cloudinary").v2;

// Deletes a file from Cloudinary whatever its resource type is.
//
// FIX: PDFs uploaded with resource_type 'auto' are normally stored as 'image', not 'raw'.
// The old code only tried 'raw' for PDFs, failed, and swallowed the error, so PDFs were never
// deleted. Here each resource type is tried in turn until Cloudinary reports { result: 'ok' }.
//
// Never throws: a Cloudinary hiccup must not stop the database record from being deleted.
// Returns true if a file was deleted.
const destroyFile = async (publicId) => {
  if (!publicId) return false;

  for (const resource_type of ["image", "raw", "video"]) {
    try {
      const result = await cloudinary.uploader.destroy(publicId, {
        resource_type,
      });
      if (result && result.result === "ok") return true;
    } catch (err) {
      console.warn(
        `[cloudinary] could not delete ${publicId} as ${resource_type}: ${err.message}`,
      );
    }
  }
  return false;
};

module.exports = { destroyFile };
