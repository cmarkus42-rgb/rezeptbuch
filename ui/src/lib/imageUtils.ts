const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;

export function isAcceptedImage(file: File): boolean {
  return (ACCEPTED_TYPES as readonly string[]).includes(file.type);
}

export function isGif(file: File): boolean {
  return file.type === 'image/gif';
}

export function extractImageFromEvent(e: ClipboardEvent | DragEvent): File | null {
  const files =
    e instanceof ClipboardEvent ? e.clipboardData?.files : e.dataTransfer?.files;

  if (!files) return null;

  for (let i = 0; i < files.length; i++) {
    if (isAcceptedImage(files[i])) return files[i];
  }

  return null;
}

async function bitmapToBlob(
  bitmap: ImageBitmap,
  width: number,
  height: number,
  quality: number
): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0, width, height);
    return canvas.convertToBlob({ type: 'image/jpeg', quality });
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('toBlob returned null'))),
      'image/jpeg',
      quality
    );
  });
}

export async function compressImage(
  file: File,
  opts: { maxSize?: number; quality?: number } = {}
): Promise<File> {
  if (isGif(file)) return file;

  const { maxSize = 1920, quality = 0.85 } = opts;

  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });

  let { width, height } = bitmap;
  const longest = Math.max(width, height);

  if (longest > maxSize) {
    const scale = maxSize / longest;
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const blob = await bitmapToBlob(bitmap, width, height, quality);
  bitmap.close();

  const baseName = file.name.replace(/\.[^.]+$/, '');
  return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
}
