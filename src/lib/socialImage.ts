/**
 * Prepares a photo for the networks: TikTok refuses images above 1080p and accepts only JPEG or WebP,
 * and a full-size phone photo (4032 × 3024, HEIC or PNG) is far beyond what any network displays.
 * The image is scaled down to fit 1080 × 1920 (or 1920 × 1080 in landscape) and saved as JPEG.
 */

/** Longest and shortest side allowed (1080p). */
const MAX_LONG = 1920;
const MAX_SHORT = 1080;
const JPEG_QUALITY = 0.9;

const READY_TYPES = /^image\/(jpeg|webp)$/;

/** Animated or vector formats are left alone (resizing would drop the animation or the vector). */
const SKIP_TYPES = /^image\/(gif|svg\+xml)$/;

function fitSize(w: number, h: number): { width: number; height: number } {
  const long = Math.max(w, h);
  const short = Math.min(w, h);
  const scale = Math.min(1, MAX_LONG / long, MAX_SHORT / short);
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

function jpegName(name: string): string {
  const base = name.replace(/\.[^./]+$/, '') || 'photo';
  return `${base}.jpg`;
}

/**
 * Returns a scaled-down JPEG of `blob`, or null when it can be used as it is
 * (already JPEG or WebP and within 1080p) or cannot be read by the browser.
 */
export async function prepareSocialImage(blob: Blob, name: string): Promise<File | null> {
  if (!blob.type.startsWith('image/') || SKIP_TYPES.test(blob.type)) return null;

  let bitmap: ImageBitmap;
  try {
    // from-image applies the EXIF rotation of phone photos
    bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    return null;
  }

  try {
    const { width, height } = fitSize(bitmap.width, bitmap.height);
    const resize = width !== bitmap.width || height !== bitmap.height;
    if (!resize && READY_TYPES.test(blob.type)) return null;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // JPEG has no transparency: paint transparent areas (PNG) white instead of black
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);

    const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
    if (!out) return null;
    return new File([out], jpegName(name), { type: 'image/jpeg' });
  } finally {
    bitmap.close();
  }
}
