import {
  COVER_EXTENSIONS,
  COVER_MAX_BYTES,
  COVER_MAX_WIDTH,
  isCoverType,
  type CoverType,
} from "./shared";

// Browser-only: shrink big images with a <canvas> before upload, so phone photos fit the 2 MB limit.
// This is a convenience, NOT a security check: the server still verifies size and file bytes.
// Any failure returns the original file unchanged and lets the server limits decide.

const JPEG_QUALITY = 0.85;

function encode(canvas: HTMLCanvasElement, type: CoverType) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, JPEG_QUALITY));
}

export async function prepareCoverFile(file: File): Promise<File> {
  try {
    // Decodes the image (and applies the photo's EXIF rotation in modern browsers).
    const bitmap = await createImageBitmap(file);
    try {
      const tooWide = bitmap.width > COVER_MAX_WIDTH;
      const tooBig = file.size > COVER_MAX_BYTES;
      const wrongFormat = !isCoverType(file.type); // e.g. HEIC from an iPhone (decodable in Safari)
      if (!tooWide && !tooBig && !wrongFormat) return file; // already fine: upload as-is

      // Scale down to at most 800px wide, keeping the aspect ratio. Never scale up.
      const scale = Math.min(1, COVER_MAX_WIDTH / bitmap.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      // Keep PNG/WebP as they are (transparency); everything else becomes JPEG.
      const preferred: CoverType =
        file.type === "image/png" || file.type === "image/webp" ? file.type : "image/jpeg";
      let blob = await encode(canvas, preferred);

      // Still over 2 MB (e.g. a detailed PNG)? Try JPEG on a white background as a last resort.
      if (blob && blob.size > COVER_MAX_BYTES && preferred !== "image/jpeg") {
        ctx.globalCompositeOperation = "destination-over"; // paint white BEHIND the image
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        blob = await encode(canvas, "image/jpeg");
      }

      // Some browsers silently fall back to PNG for unsupported types; accept only our formats.
      if (!blob || !isCoverType(blob.type)) return file;
      // Don't swap in something bigger than an original that was already acceptable.
      if (!wrongFormat && !tooBig && blob.size >= file.size) return file;

      const baseName = file.name.replace(/\.[^.]+$/, "") || "cover";
      return new File([blob], `${baseName}.${COVER_EXTENSIONS[blob.type]}`, { type: blob.type });
    } finally {
      bitmap.close(); // free the decoded image memory
    }
  } catch {
    return file; // couldn't decode/draw: fall back to the original
  }
}
