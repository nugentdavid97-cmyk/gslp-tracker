import { platesPerSide, type BarbellEquipment } from '../../engine';
import { fmtKg } from '../format';
import Barbell from './Barbell';

export default function PlateInfo({ eq, kg }: { eq: BarbellEquipment; kg: number }) {
  const r = platesPerSide(eq, kg);
  // A weight that can't be loaded shows the nearest one that can, so the bar stays put while typing.
  const shown = r.achievable ? r.perSideKg : platesPerSide(eq, r.nearestBelowKg).perSideKg;
  return (
    <div>
      <Barbell perSideKg={shown} />
      {!r.achievable ? (
        <p className="error">Can&apos;t load {fmtKg(kg)} kg — nearest {fmtKg(r.nearestBelowKg)} kg</p>
      ) : (
      <p className="row plates-text">
        {r.perSideKg.length === 0
          ? <span>Empty bar</span>
          : <><span className="num">{r.perSideKg.map(fmtKg).join(' + ')}</span><span className="muted small">each side</span></>}
      </p>
      )}
    </div>
  );
}
