import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { motionOK } from '../motion';

const CLOSE_MS = 200;

/**
 * A bottom sheet. It slides up when it opens and back down when it closes; drag the top of it
 * down to close. Without motion (Reduce Motion, tests) it closes at once.
 */
export default function Sheet({ title, onClose, children, full = false }: { title: string; onClose: () => void; children: ReactNode; full?: boolean }) {
  const [closing, setClosing] = useState(false);
  const [drag, setDrag] = useState(0);
  const start = useRef<{ y: number; t: number } | null>(null);
  const done = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const close = () => {
    if (done.current) return;
    done.current = true;
    if (!motionOK()) { onClose(); return; }
    setClosing(true);
    timer.current = setTimeout(onClose, CLOSE_MS);
  };

  const down = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    start.current = { y: e.clientY, t: performance.now() };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent) => { if (start.current) setDrag(Math.max(0, e.clientY - start.current.y)); };
  const up = (e: PointerEvent) => {
    if (!start.current) return;
    const dy = e.clientY - start.current.y;
    const fast = dy / Math.max(1, performance.now() - start.current.t) > 0.6;
    start.current = null;
    if (dy > 110 || (dy > 30 && fast)) close();
    setDrag(0);
  };

  return (
    <div className={`sheet-backdrop${closing ? ' closing' : ''}`} onClick={close}>
      <div className={`sheet${full ? ' full' : ''}${closing ? ' closing' : ''}${drag ? ' dragging' : ''}`} role="dialog" aria-modal="true" aria-label={title}
        style={drag ? { transform: `translateY(${drag}px)` } : undefined} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <span className="grabber" aria-hidden="true" />
          <div className="row between sheet-head">
            <h3 style={{ margin: 0 }}>{title}</h3>
            <button type="button" className="icon-btn" aria-label="Close" onClick={close}>×</button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
