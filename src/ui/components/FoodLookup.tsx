import { useEffect, useRef, useState, type FormEvent } from 'react';
import { db } from '../../data/db';
import { lookupBarcode, searchFoods } from '../../data/off';
import { findFoodByBarcode, putFood } from '../../data/repo';
import type { Food } from '../../engine';
import { FoodRow, type ExtraTab } from './AddFood';
import TextField from './TextField';

export interface Detector { detect: (source: HTMLVideoElement) => Promise<string[]>; reset?: () => void }
export interface LookupDeps {
  fetchFn?: (url: string) => Promise<Response>;
  detector?: Detector;
  getUserMedia?: (c: MediaStreamConstraints) => Promise<MediaStream>;
  /** Give up and explain if every read keeps failing for this long (the engine didn't load). */
  scanFailMs?: number;
}

/** Open Food Facts foods saved before this date didn't keep prepared values. */
const PREPARED_SINCE = '2026-12-22';

const realCamera = (c: MediaStreamConstraints) => {
  if (!navigator.mediaDevices?.getUserMedia) return Promise.reject(new DOMException('No camera', 'NotFoundError'));
  return navigator.mediaDevices.getUserMedia(c);
};

/** The Search and Scan tabs for the Add food sheet. Dependencies are injectable so tests never touch the network or a camera. */
export function makeFoodTabs(deps: LookupDeps = {}): ExtraTab[] {
  const fetchFn = deps.fetchFn ?? ((u: string) => fetch(u));
  const getUserMedia = deps.getUserMedia ?? realCamera;
  const detector: Detector = deps.detector ?? {
    detect: async (v) => (await import('../scanDetector')).zxingDetector.detect(v),
    reset: () => { void import('../scanDetector').then((m) => m.zxingDetector.reset?.()); },
  };
  const scanFailMs = deps.scanFailMs ?? 8000;
  return [
    { id: 'scan', label: 'Scan', render: (pick, newFood) => <ScanTab fetchFn={fetchFn} detector={detector} getUserMedia={getUserMedia} failMs={scanFailMs} onPick={pick} onNew={newFood} /> },
    { id: 'search', label: 'Search', render: (pick) => <SearchTab fetchFn={fetchFn} onPick={pick} /> },
  ];
}

function SearchTab({ fetchFn, onPick }: { fetchFn: (u: string) => Promise<Response>; onPick: (f: Food) => void }) {
  const [q, setQ] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'offline' | Food[]>('idle');
  const [saveError, setSaveError] = useState(false);
  const run = async (e: FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    setState('busy');
    setState(await searchFoods(q, fetchFn));
  };
  const pick = async (f: Food) => {
    try {
      await putFood(db, f);
      onPick(f);
    } catch {
      setSaveError(true);
    }
  };
  return (
    <div className="stack">
      <form onSubmit={run} className="stack">
        <TextField label="Search foods" type="search" value={q} onChange={setQ} placeholder="e.g. Heinz baked beans" autoFocus />
        <button type="submit" className="btn" disabled={!q.trim() || state === 'busy'}>{state === 'busy' ? 'Searching…' : 'Search'}</button>
      </form>
      <p className="muted small">Searches Open Food Facts. Only your search words are sent.</p>
      {saveError && <p className="error">Couldn&apos;t save that food on this phone. Try again, or use Quick add.</p>}
      {state === 'offline' && <p className="error">Can&apos;t search without a connection. Try My foods or Quick add.</p>}
      {Array.isArray(state) && !state.length && <p className="muted">No matches. Try fewer words, or create it under My foods.</p>}
      {Array.isArray(state) && <div className="list">{state.map((f) => <FoodRow key={f.id} food={f} onPick={pick} />)}</div>}
    </div>
  );
}

type ScanState = { kind: 'scanning' } | { kind: 'failed' } | { kind: 'looking'; code: string } | { kind: 'offline'; code: string } | { kind: 'camera'; message: string };

function ScanTab({ fetchFn, detector, getUserMedia, failMs, onPick, onNew }: {
  fetchFn: (u: string) => Promise<Response>; detector: Detector; getUserMedia: (c: MediaStreamConstraints) => Promise<MediaStream>; failMs: number;
  onPick: (f: Food) => void; onNew: (barcode?: string) => void;
}) {
  const [state, setState] = useState<ScanState>({ kind: 'scanning' });

  const found = async (code: string) => {
    setState({ kind: 'looking', code });
    try {
      const local = await findFoodByBarcode(db, code);
      if (local && !(local.source === 'off' && !local.prepared && local.updatedAt < PREPARED_SINCE)) return onPick(local);
      if (local) {
        // Saved before prepared values were kept: fetch it again once, falling back to the saved copy offline.
        const fresh = await lookupBarcode(code, fetchFn);
        if (fresh && fresh !== 'offline') { const f = { ...fresh, id: local.id }; await putFood(db, f); return onPick(f); }
        return onPick(local);
      }
      const r = await lookupBarcode(code, fetchFn);
      if (r === 'offline') return setState({ kind: 'offline', code });
      if (r === null) return onNew(code);
      await putFood(db, r);
      onPick(r);
    } catch {
      setState({ kind: 'failed' });
    }
  };

  if (state.kind === 'scanning') {
    return <Scanner detector={detector} getUserMedia={getUserMedia} failMs={failMs} onCode={found} onError={(message) => setState({ kind: 'camera', message })} />;
  }
  if (state.kind === 'looking') return <p className="muted">Looking up {state.code}…</p>;
  if (state.kind === 'failed') {
    return (
      <div className="stack">
        <p className="error">Couldn&apos;t save that food on this phone.</p>
        <button type="button" className="btn" onClick={() => setState({ kind: 'scanning' })}>Scan again</button>
      </div>
    );
  }
  if (state.kind === 'offline') {
    return (
      <div className="stack">
        <p>Can&apos;t look this up offline — add it as a new food and it&apos;s saved for next time.</p>
        <button type="button" className="btn primary" onClick={() => onNew(state.code)}>Add as new food</button>
        <button type="button" className="btn" onClick={() => setState({ kind: 'scanning' })}>Scan again</button>
      </div>
    );
  }
  return (
    <div className="stack">
      <p>{state.message}</p>
      <button type="button" className="btn" onClick={() => setState({ kind: 'scanning' })}>Try again</button>
    </div>
  );
}

function Scanner({ detector, getUserMedia, failMs, onCode, onError }: {
  detector: Detector; getUserMedia: (c: MediaStreamConstraints) => Promise<MediaStream>; failMs: number;
  onCode: (code: string) => void; onError: (message: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  // The flash: only offered when the camera says it has one.
  const [torch, setTorch] = useState<'none' | 'off' | 'on'>('none');
  const [torchError, setTorchError] = useState(false);
  const cb = useRef({ onCode, onError });
  cb.current = { onCode, onError };

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
    let lastOk = Date.now();
    const tick = async () => {
      if (stopped || !video.current) return;
      let codes: string[] = [];
      try {
        codes = await detector.detect(video.current);
        lastOk = Date.now();
      } catch {
        // A frame that isn't ready yet fails briefly; failing for failMs means the engine didn't load.
        if (!stopped && Date.now() - lastOk > failMs) {
          stop();
          detector.reset?.();
          cb.current.onError("The scanner couldn't start. Check you have signal and try again, or search for the food instead.");
          return;
        }
      }
      if (stopped) return;
      if (codes[0]) { stop(); cb.current.onCode(codes[0]); return; }
      timer = setTimeout(tick, 200);
    };
    getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(
      (s) => {
        stream = s;
        if (stopped) { s.getTracks().forEach((t) => t.stop()); return; }
        const t = s.getVideoTracks?.()[0] ?? null;
        track.current = t;
        try {
          const caps = t?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
          if (caps?.torch) setTorch('off');
        } catch { /* no capabilities: no flash button */ }
        const v = video.current;
        if (v) {
          try { v.srcObject = s; } catch { /* test doubles */ }
          v.play?.()?.catch?.(() => {});
        }
        tick();
      },
      (e: unknown) => {
        if (stopped) return;
        const name = e instanceof DOMException ? e.name : '';
        cb.current.onError(name === 'NotAllowedError'
          ? 'The camera is blocked. To allow camera access, go to iPhone Settings → Safari → Camera (or tap aA in Safari → Website Settings), then try again.'
          : 'No camera is available here. You can still search or add the food yourself.');
      },
    );
    return stop;
  }, [detector, getUserMedia, failMs]);

  const flip = async () => {
    const on = torch !== 'on';
    try {
      await track.current?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
      setTorch(on ? 'on' : 'off');
      setTorchError(false);
    } catch {
      setTorchError(true);
    }
  };

  return (
    <div className="stack">
      <div className="viewfinder">
        <video ref={video} playsInline muted autoPlay aria-label="Camera" />
        <div className="viewfinder-box" aria-hidden="true" />
        {(torch === 'off' || torch === 'on') && (
          <button type="button" className="torch-btn" aria-pressed={torch === 'on'} onClick={() => void flip()}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></svg> Flash
          </button>
        )}
      </div>
      {torchError && <p className="muted small" role="status">Couldn&apos;t turn the flash on. Tap Flash to try again.</p>}
      <p className="muted small">Point at the barcode on the pack. Only the barcode number is sent to Open Food Facts.</p>
    </div>
  );
}
