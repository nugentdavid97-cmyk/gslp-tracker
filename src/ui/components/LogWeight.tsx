import { useState } from 'react';
import { db, type NewPhoto, type Photo } from '../../data/db';
import { logWeightWithPhoto } from '../../data/repo';
import { fmtBodyweight, type BodyweightUnit, type TrendPoint } from '../../engine';
import { fmtDay } from '../format';
import BodyweightInput from './BodyweightInput';
import PhotoPicker from './PhotoPicker';
import Sheet from './Sheet';

export default function LogWeight({ weights, trendKg, today, unit = 'kg', showPhotos = false }: {
  weights: TrendPoint[]; trendKg: number | null; today: string; unit?: BodyweightUnit; showPhotos?: boolean;
}) {
  const [existing, setExisting] = useState<Photo | undefined>(undefined);
  const [photo, setPhoto] = useState<NewPhoto | null | undefined>(undefined);
  const [preparing, setPreparing] = useState(false);
  // The day the sheet was opened for: saving after midnight still goes to the day it showed.
  const [day, setDay] = useState(today);
  const [open, setOpen] = useState(false);
  const [kg, setKg] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const last = weights.at(-1);

  const show = async () => {
    setKg(last ? last.kg : null); setError(null); setPhoto(undefined);
    // Only offer to keep/remove a photo whose weigh-in is today's.
    setDay(today);
    setExisting(last?.date === today ? await db.photos.get(today) : undefined);
    setOpen(true);
  };
  const save = async () => {
    if (kg === null) return;
    try {
      await logWeightWithPhoto(db, day, kg, photo);
      setOpen(false);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="card">
      <div className="row between">
        <div>
          <div className="label muted small">Bodyweight</div>
          <div className="num" style={{ fontWeight: 700, fontSize: 18 }}>
            {last ? (last.date === today ? `${fmtBodyweight(last.kg, unit)} today` : `${fmtBodyweight(last.kg, unit)} · ${fmtDay(last.date)}`) : 'No weigh-ins yet'}
          </div>
          {trendKg !== null && weights.length > 1 && <div className="muted small num">Trend {fmtBodyweight(trendKg, unit)}</div>}
        </div>
        <button type="button" className="btn" onClick={show}>Log weight</button>
      </div>
      {open && (
        <Sheet title="Log weight" onClose={() => setOpen(false)}>
          <BodyweightInput unit={unit} initialKg={last ? last.kg : null} onChange={setKg} autoFocus />
          <p className="muted small">Saved for {fmtDay(day)}. Logging again that day replaces it.</p>
          <PhotoPicker existing={existing} value={photo} onChange={setPhoto} onBusy={setPreparing} show={showPhotos} dayLabel={fmtDay(day)} />
          {error && <p className="error">{error}</p>}
          <div className="row">
            <button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button>
            <button type="button" className="btn primary" disabled={kg === null || preparing} onClick={save}>Save</button>
          </div>
        </Sheet>
      )}
    </section>
  );
}
