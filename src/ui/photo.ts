import { useEffect, useState } from 'react';
import type { NewPhoto } from '../data/db';

export const MAX_SIDE = 1280;
export const JPEG_QUALITY = 0.8;

export class PhotoError extends Error {
  constructor(message = "Couldn't read that photo. Try another.") { super(message); this.name = 'PhotoError'; }
}

export function fitWithin(w: number, h: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

type Decoded = { source: CanvasImageSource; width: number; height: number; done: () => void };

async function decode(file: File): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      // Applies the photo's EXIF rotation, so iPhone portraits stay upright.
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height, done: () => bmp.close() };
    } catch {
      // Some browsers refuse the option or the format here but can still show it as an <img> (which also rotates it).
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  try {
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('decode')); img.src = url; });
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
}

/** Decode any photo the phone gives us (JPEG, HEIC, PNG…), shrink it, and re-encode as JPEG. The original is not kept. */
export async function shrinkPhoto(file: File): Promise<NewPhoto> {
  let img: Decoded;
  try {
    img = await decode(file);
  } catch {
    throw new PhotoError();
  }
  try {
    const { width, height } = fitWithin(img.width, img.height, MAX_SIDE);
    if (!width || !height) throw new PhotoError();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new PhotoError();
    ctx.drawImage(img.source, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', JPEG_QUALITY));
    if (!blob) throw new PhotoError();
    return { data: await blob.arrayBuffer(), type: 'image/jpeg', width, height };
  } finally {
    img.done();
  }
}

/** An object URL for showing a stored photo; revoked when the photo changes or the component goes. */
export function usePhotoUrl(photo: { data: ArrayBuffer; type: string } | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!photo) { setUrl(null); return; }
    const u = URL.createObjectURL(new Blob([photo.data], { type: photo.type }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);
  return url;
}
