/**
 * Shrinks a phone photo before upload: longest side at most `maxSide` px, re-encoded as JPEG.
 * A 12-megapixel photo (4–6 MB) becomes roughly 200–400 KB – much faster on mobile data, and it
 * also strips the original's metadata (EXIF, which can contain GPS location).
 */
export async function downscaleImage(file: Blob, maxSide = 1600, quality = 0.8): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process the photo'))), 'image/jpeg', quality));
}
