import { useState } from 'react';
import { db } from '../../data/db';
import { putFood } from '../../data/repo';
import type { Food } from '../../engine';
import { newId } from '../format';
import TextField, { parseNum } from './TextField';

export default function FoodForm({ initial, barcode, onSaved, onCancel }: {
  initial?: Food; barcode?: string; onSaved: (f: Food) => void; onCancel: () => void;
}) {
  const s = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
  const [name, setName] = useState(initial?.name ?? '');
  const [brand, setBrand] = useState(initial?.brand ?? '');
  const [basis, setBasis] = useState<Food['basis']>(initial?.basis ?? 'per100g');
  const [kcal, setKcal] = useState(s(initial?.kcal));
  const [protein, setProtein] = useState(s(initial?.protein));
  const [carbs, setCarbs] = useState(s(initial?.carbs));
  const [fat, setFat] = useState(s(initial?.fat));
  const [servingG, setServingG] = useState(s(initial?.servingG));
  const [servingLabel, setServingLabel] = useState(initial?.servingLabel ?? '');
  const [error, setError] = useState<string | null>(null);

  const k = parseNum(kcal);
  const p = parseNum(protein);
  const ok = name.trim() !== '' && k !== null && p !== null;

  const save = async () => {
    if (!ok) return;
    const sg = parseNum(servingG);
    const food: Food = {
      id: initial?.id ?? newId(), name: name.trim(), ...(brand.trim() ? { brand: brand.trim() } : {}),
      ...((barcode ?? initial?.barcode) ? { barcode: barcode ?? initial?.barcode } : {}),
      basis, kcal: Math.round(k), protein: p, carbs: parseNum(carbs), fat: parseNum(fat),
      ...(sg ? { servingG: sg } : {}), ...(servingLabel.trim() ? { servingLabel: servingLabel.trim() } : {}),
      // Label values for the prepared food are kept, as long as the basis they were given in is unchanged.
      ...(initial?.prepared && initial.basis === basis ? { prepared: initial.prepared } : {}),
      source: initial?.source ?? 'custom', updatedAt: new Date().toISOString(),
    };
    try {
      await putFood(db, food);
      onSaved(food);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const per = basis === 'per100g' ? 'per 100 g' : 'per serving';
  return (
    <div className="stack">
      {barcode && <p className="muted small">Barcode {barcode} isn&apos;t in Open Food Facts yet. Copy the label and it&apos;s saved for next time.</p>}
      <TextField label="Name" value={name} onChange={setName} autoFocus />
      <TextField label="Brand (optional)" value={brand} onChange={setBrand} />
      <div className="segmented" role="group" aria-label="Nutrition given">
        <button type="button" aria-pressed={basis === 'per100g'} onClick={() => setBasis('per100g')}>Per 100 g</button>
        <button type="button" aria-pressed={basis === 'perServing'} onClick={() => setBasis('perServing')}>Per serving</button>
      </div>
      <div className="grid2">
        <TextField label="Calories (kcal)" type="number" value={kcal} onChange={setKcal} placeholder={per} />
        <TextField label="Protein (g)" type="number" value={protein} onChange={setProtein} placeholder={per} />
        <TextField label="Carbs (g, optional)" type="number" value={carbs} onChange={setCarbs} />
        <TextField label="Fat (g, optional)" type="number" value={fat} onChange={setFat} />
      </div>
      {basis === 'perServing' && <TextField label="Serving (e.g. 1 bar)" value={servingLabel} onChange={setServingLabel} />}
      <TextField label="Serving size in g (optional)" type="number" value={servingG} onChange={setServingG} />
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button type="button" className="btn primary" disabled={!ok} onClick={save}>Save food</button>
      </div>
    </div>
  );
}
