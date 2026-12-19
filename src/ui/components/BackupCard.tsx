import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState } from 'react';
import { BackupError, buildExport, importData, markExported, photoCount, photosSize } from '../../data/backup';
import { db } from '../../data/db';

export default function BackupCard({ canExport, onImported }: { canExport: boolean; onImported: () => void }) {
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [withPhotos, setWithPhotos] = useState(false);
  const count = useLiveQuery(() => photoCount(db), []) ?? 0;
  // The size needs every photo read, so it's only worked out once you tick the box.
  const size = useLiveQuery(() => (withPhotos ? photosSize(db) : undefined), [withPhotos]);
  // Photos travel as base64 text: about 4/3 of their stored size.
  const mb = size ? (size.bytes * 4) / 3 / 1e6 : 0;
  const sizeText = !size ? '' : mb < 1 ? ', under 1 MB' : `, about ${Math.round(mb)} MB`;

  const doExport = async () => {
    try {
      const built = await buildExport(db, { includePhotos: withPhotos && count > 0 });
      const name = `gslp-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const file = new File([built.text], name, { type: 'application/json' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'GSLP backup' });
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url; a.download = name; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      await markExported(db, built);
      setMsg({ text: 'Backup exported. Save it somewhere safe, like iCloud Drive.' });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      setMsg({ text: (e as Error).message, error: true });
    }
  };

  const doImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      const text = await f.text();
      if (!confirm('Replace ALL data on this phone with this backup?')) return;
      await importData(db, text);
      onImported();
      setMsg({ text: 'Backup restored.' });
    } catch (e) {
      setMsg({ text: e instanceof BackupError ? e.message : 'Could not read that file.', error: true });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <section className="card">
      <h3>{canExport ? 'Backup' : 'Restore from a backup'}</h3>
      <p className="muted small">
        {canExport
          ? 'Your data only lives on this phone. Deleting the app deletes it. Export regularly.'
          : 'New phone or reinstalled? Import your backup file instead of setting up from scratch.'}
      </p>
      <div className="grid2">
        {canExport && <button type="button" className="btn primary" onClick={doExport}>Export</button>}
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>Import</button>
      </div>
      {canExport && count > 0 && (
        <label className="check">
          <input type="checkbox" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} />
          <span>Include photos <span className="muted small">({count} photo{count === 1 ? '' : 's'}{sizeText})</span></span>
        </label>
      )}
      <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Backup file" onChange={(e) => doImport(e.target.files?.[0])} />
      {mb > 60 && <p className="muted small">That's a big file. If exporting fails, export without photos.</p>}
      {msg && <p className={msg.error ? 'error' : 'muted small'}>{msg.text}</p>}
    </section>
  );
}
