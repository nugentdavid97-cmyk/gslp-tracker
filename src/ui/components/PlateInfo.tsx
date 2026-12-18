import { platesPerSide, type BarbellEquipment } from '../../engine';
import { fmtKg } from '../format';
import Barbell from './Barbell';

export default function PlateInfo({ eq, kg }: { eq: BarbellEquipment; kg: number }) {
  const r = platesPerSide(eq, kg);
  if (!r.achievable) {
    return <p className="error">Can&apos;t load {fmtKg(kg)} kg — nearest {fmtKg(r.nearestBelowKg)} kg</p>;
  }
  return (
    <div>
      <Barbell perSideKg={r.perSideKg} />
      <p className="row plates-text">
        {r.perSideKg.length === 0
          ? <span>Empty bar</span>
          : <><span className="num">{r.perSideKg.map(fmtKg).join(' + ')}</span><span className="muted small">each side</span></>}
      </p>
    </div>
  );
}
