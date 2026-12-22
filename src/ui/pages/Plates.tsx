import { useState } from 'react';
import { defaultSettings, loadableWeights, microIncrementKg, type BarbellEquipment } from '../../engine';
import NumField from '../components/NumField';
import PlateInfo from '../components/PlateInfo';
import Stepper from '../components/Stepper';
import { fmtKg } from '../format';
import { useAppData } from '../useAppData';

export default function Plates() {
  const { settings } = useAppData();
  const eq = (settings ?? defaultSettings()).equipment.barbell as BarbellEquipment;
  // With plates under 1.25 kg, + and − move through every weight they make possible.
  const values = microIncrementKg(eq) === null ? undefined : loadableWeights(eq);
  const [kg, setKg] = useState(60);
  return (
    <main className="page">
      <h1>Plates</h1>
      <section className="card">
        <NumField label="Target weight (kg)" value={kg} onChange={setKg} step={0.25} />
        <Stepper label="target weight" value={kg} step={2.5} min={eq.barKg} values={values} onChange={setKg} format={(v) => `${fmtKg(v)} kg`} />
      </section>
      <section className="card">
        <PlateInfo eq={eq} kg={kg} />
        <p className="muted small">{fmtKg(eq.barKg)} kg bar. Change your bar and plates in Settings.</p>
      </section>
    </main>
  );
}
