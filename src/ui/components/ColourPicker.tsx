import type { ThemeId } from '../../engine';
import { THEMES } from '../theme';

export default function ColourPicker({ value, onChange }: { value: ThemeId; onChange: (id: ThemeId) => void }) {
  return (
    <div className="swatches" role="group" aria-label="Colour">
      {THEMES.map((t) => (
        <button key={t.id} type="button" className="swatch" aria-pressed={value === t.id} onClick={() => onChange(t.id)}>
          <span className="swatch-dot" style={{ background: t.accent }} aria-hidden="true" />
          {t.name}
        </button>
      ))}
    </div>
  );
}
