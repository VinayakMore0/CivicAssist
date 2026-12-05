// Shrinks a photo to at most `maxSide` pixels and re-encodes it as JPEG before it is sent to the AI.
// A phone photo is often 3-8 MB; the AI does not need that detail, and a small upload is faster
// and uses less of the free quota.

const loadBitmap = async (file) => {
  if (typeof createImageBitmap === "function") {
    try {
      // 'from-image' applies the phone's rotation, so portrait photos are not sent sideways
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch (err) {
      // older browsers do not accept the options: try without them
    }
    try {
      return await createImageBitmap(file);
    } catch (err) {
      // fall through to the <img> approach
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read the image."));
    };
    img.src = url;
  });
};

export const resizeImageToJpeg = async (
  file,
  maxSide = 1024,
  quality = 0.8,
) => {
  const source = await loadBitmap(file);
  const width = source.naturalWidth || source.width;
  const height = source.naturalHeight || source.height;
  const scale = Math.min(1, maxSide / Math.max(width, height));

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));

  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff"; // a PNG with transparency would otherwise turn black as a JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  if (typeof source.close === "function") source.close();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("Could not process the image.")),
      "image/jpeg",
      quality,
    );
  });
};
