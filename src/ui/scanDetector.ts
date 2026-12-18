import type { Detector } from './components/FoodLookup';

/**
 * Real barcode reader: the open-source zxing engine (WebAssembly), served from this app's own
 * address and cached for offline use — never fetched from a CDN. Loaded only when you first scan.
 */
let purge: (() => void) | null = null;
let ready: Promise<{ detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> }> | null = null;

function load() {
  ready ??= (async () => {
    const [{ BarcodeDetector, prepareZXingModule, purgeZXingModule }, { default: wasmUrl }] = await Promise.all([
      import('barcode-detector/ponyfill'),
      import('zxing-wasm/reader/zxing_reader.wasm?url'),
    ]);
    prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } });
    purge = purgeZXingModule;
    return new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

export const zxingDetector: Detector = {
  async detect(source) {
    const d = await load();
    return (await d.detect(source)).map((b) => b.rawValue);
  },
  /** Forget a failed engine load so the next scan tries again from scratch. */
  reset() { purge?.(); ready = null; },
};
