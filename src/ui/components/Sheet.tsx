import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { motionOK } from '../motion';

const CLOSE_MS = 200;

/**
 * A bottom sheet. It slides up when it opens and back down when it closes; drag the top of it
 * down to close. Without motion (Reduce Motion, tests) it closes at once.
 */
export default function Sheet({ title, onClose, children, full = false }: { title: string; onClose: () => void; children: ReactNode; full?: boolean }) {
  const [closing, setClosing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const start = useRef<{ y: number; t: number } | null>(null);
  const setDrag = (px: number) => { if (sheet.current) sheet.current.style.transform = px ? `translateY(${px}px)` : ''; };
  const done = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // The iPhone keyboard covers the bottom of the screen without resizing the page, so fit the
  // sheet into the part still visible, and bring the box being typed in into view.
  const backdrop = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const fit = () => {
      const b = backdrop.current;
      if (!b) return;
      b.style.top = `${vv.offsetTop}px`;
      b.style.height = `${vv.height}px`;
      b.style.setProperty('--avail', `${vv.height}px`);
      const active = document.activeElement;
      if (active instanceof HTMLElement && sheet.current?.contains(active) && active.matches('input, textarea, select')) {
        active.scrollIntoView?.({ block: 'nearest' });
      }
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
  }, []);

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
    setDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent) => { if (start.current) setDrag(Math.max(0, e.clientY - start.current.y)); };
  const up = (e: PointerEvent) => {
    if (!start.current) return;
    const dy = e.clientY - start.current.y;
    const fast = dy / Math.max(1, performance.now() - start.current.t) > 0.6;
    start.current = null;
    setDragging(false);
    setDrag(0);
    if (dy > 110 || (dy > 30 && fast)) close();
  };

  return (
    <div className={`sheet-backdrop${closing ? ' closing' : ''}`} ref={backdrop} onClick={close}>
      <div className={`sheet${full ? ' full' : ''}${closing ? ' closing' : ''}${dragging ? ' dragging' : ''}`} role="dialog" aria-modal="true" aria-label={title}
        ref={sheet} onClick={(e) => e.stopPropagation()}>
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
