// Tests run as if Reduce Motion is on, so sheets close at once and numbers show their final value.
// Tests that check the animations themselves stub matchMedia to say otherwise.
const reduce = (q: string) => ({ matches: q.includes('prefers-reduced-motion: reduce'), media: q, onchange: null,
  addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false });
Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: reduce });
