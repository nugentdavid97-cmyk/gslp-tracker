import { expect, test, vi } from 'vitest';

const seen: { locateFile?: (path: string, prefix: string) => string; formats?: string[] } = {};
vi.mock('zxing-wasm/reader/zxing_reader.wasm?url', () => ({ default: '/gslp-tracker/assets/zxing_reader-abc.wasm' }));
vi.mock('barcode-detector/ponyfill', () => ({
  prepareZXingModule: (o: { overrides: { locateFile: (p: string, x: string) => string } }) => { seen.locateFile = o.overrides.locateFile; },
  purgeZXingModule: () => {},
  BarcodeDetector: class {
    constructor(o: { formats: string[] }) { seen.formats = o.formats; }
    async detect() { return [{ rawValue: '5000157024671' }]; }
  },
}));

test('the scanning engine is loaded from the app itself, never a CDN', async () => {
  const { zxingDetector } = await import('./scanDetector');
  expect(await zxingDetector.detect({} as HTMLVideoElement)).toEqual(['5000157024671']);
  expect(seen.locateFile?.('zxing_reader.wasm', 'https://fastly.jsdelivr.net/npm/zxing-wasm/dist/reader/')).toBe('/gslp-tracker/assets/zxing_reader-abc.wasm');
  expect(seen.formats).toEqual(['ean_13', 'ean_8', 'upc_a', 'upc_e']);
});
