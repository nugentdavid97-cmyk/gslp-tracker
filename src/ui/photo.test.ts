import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fitWithin, PhotoError, shrinkPhoto, usePhotoUrl } from './photo';

const drawImage = vi.fn();
let made: { width: number; height: number }[] = [];
beforeEach(() => {
  made = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    made.push(this);
    return { drawImage } as unknown as CanvasRenderingContext2D;
  } as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb, type) => cb(new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type })));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

test('fits the longest side within the limit, keeping the shape', () => {
  expect(fitWithin(4032, 3024, 1280)).toEqual({ width: 1280, height: 960 });
  expect(fitWithin(3024, 4032, 1280)).toEqual({ width: 960, height: 1280 });
  expect(fitWithin(800, 600, 1280)).toEqual({ width: 800, height: 600 });
});

test('a big phone photo is decoded upright, shrunk and saved as JPEG', async () => {
  const close = vi.fn();
  const cib = vi.fn().mockResolvedValue({ width: 3024, height: 4032, close });
  vi.stubGlobal('createImageBitmap', cib);
  const out = await shrinkPhoto(new File([new Uint8Array(10)], 'IMG_1.HEIC', { type: 'image/heic' }));
  expect(cib).toHaveBeenCalledWith(expect.any(File), { imageOrientation: 'from-image' });
  expect(made[0]).toMatchObject({ width: 960, height: 1280 });
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 960, 1280);
  expect(HTMLCanvasElement.prototype.toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.8);
  expect(out).toMatchObject({ type: 'image/jpeg', width: 960, height: 1280 });
  expect(new Uint8Array(out.data)).toEqual(new Uint8Array([0xff, 0xd8, 0xff]));
  expect(close).toHaveBeenCalled();
});

/** A stand-in for <img> decoding: loads with the given size, or fails when size is null. */
const fakeImage = (size: { w: number; h: number } | null) => vi.stubGlobal('Image', class {
  naturalWidth = size?.w ?? 0; naturalHeight = size?.h ?? 0;
  onload: (() => void) | null = null; onerror: (() => void) | null = null;
  set src(_: string) { setTimeout(() => (size ? this.onload?.() : this.onerror?.()), 0); }
});

test('if the fast decoder refuses a photo, ordinary image decoding is tried', async () => {
  vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('unsupported option')));
  fakeImage({ w: 4032, h: 3024 });
  URL.createObjectURL = vi.fn(() => 'blob:x'); URL.revokeObjectURL = vi.fn();
  const out = await shrinkPhoto(new File([new Uint8Array(10)], 'IMG_2.JPG', { type: 'image/jpeg' }));
  expect(out).toMatchObject({ type: 'image/jpeg', width: 1280, height: 960 });
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
});

test('a file that cannot be read gives a friendly error', async () => {
  vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('bad')));
  fakeImage(null);
  URL.createObjectURL = vi.fn(() => 'blob:x'); URL.revokeObjectURL = vi.fn();
  await expect(shrinkPhoto(new File(['nope'], 'x.txt', { type: 'text/plain' }))).rejects.toThrow(PhotoError);
  await expect(shrinkPhoto(new File(['nope'], 'x.txt', { type: 'text/plain' }))).rejects.toThrow(/couldn.t read that photo/i);
});

test('photo URLs are made for showing and revoked afterwards', () => {
  const create = vi.fn().mockReturnValueOnce('blob:1').mockReturnValueOnce('blob:2');
  const revoke = vi.fn();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
  const a = { data: new ArrayBuffer(2), type: 'image/jpeg' };
  const b = { data: new ArrayBuffer(3), type: 'image/jpeg' };
  const { result, rerender, unmount } = renderHook(({ p }) => usePhotoUrl(p), { initialProps: { p: a as typeof a | null } });
  expect(result.current).toBe('blob:1');
  rerender({ p: b });
  expect(revoke).toHaveBeenCalledWith('blob:1');
  expect(result.current).toBe('blob:2');
  unmount();
  expect(revoke).toHaveBeenCalledWith('blob:2');
  rerender;
});
