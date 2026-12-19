import { useState } from 'react';
import type { NewPhoto, Photo } from '../../data/db';
import { PhotoError, shrinkPhoto, usePhotoUrl } from '../photo';

/**
 * Add, replace or remove the photo for one weigh-in. `value` is the pending change:
 * undefined = keep what is stored, null = remove it, a photo = save this one.
 */
export default function PhotoPicker({ existing, value, onChange, onBusy, show, dayLabel }: {
  existing: Photo | undefined; value: NewPhoto | null | undefined;
  onChange: (v: NewPhoto | null | undefined) => void; onBusy: (busy: boolean) => void;
  /** Whether stored photos may be shown (the "Show photos" setting). A photo you just picked is always shown. */
  show: boolean; dayLabel: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = value === undefined ? existing : value;
  const visible = value ? value : show ? current : null;
  const url = usePhotoUrl(visible ?? null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true); onBusy(true); setError(null);
    try {
      onChange(await shrinkPhoto(file));
    } catch (e) {
      setError(e instanceof PhotoError ? e.message : "Couldn't read that photo. Try another.");
    } finally {
      setBusy(false); onBusy(false);
    }
  };

  return (
    <div className="photo-picker">
      {url && <img className="photo-thumb" src={url} alt={`Photo for ${dayLabel}`} />}
      {current && !visible && <p className="muted small">Today has a photo (hidden while Show photos is off in Settings).</p>}
      {existing && value === null && <p className="muted small">The photo will be removed when you save.</p>}
      {busy && <p className="muted small" role="status">Preparing photo…</p>}
      {error && <p className="error small" role="alert">{error}</p>}
      <div className="row">
        <label className="btn">
          {current ? 'Replace photo' : 'Add photo'}
          <input className="visually-hidden" type="file" accept="image/*" aria-label="Photo file"
            onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {current && <button type="button" className="btn" onClick={() => onChange(existing ? null : undefined)}>Remove photo</button>}
      </div>
    </div>
  );
}
