import { useState } from 'react';
import { asPrepared, entryNutrition, type Amount, type Food } from '../../engine';
import { fmtKg } from '../format';
import TextField, { parseNum } from './TextField';

type Unit = 'grams' | 'servings';
const unitsFor = (f: Food): Unit[] => f.basis === 'per100g' ? (f.servingG ? ['grams', 'servings'] : ['grams']) : (f.servingG ? ['servings', 'grams'] : ['servings']);

export default function AmountStep({ food, mealLabel, onAdd, onBack }: {
  food: Food; mealLabel: string; onAdd: (amount: Amount, food: Food) => void; onBack: () => void;
}) {
  const [prep, setPrep] = useState(false);
  const chosen = prep ? asPrepared(food) : food;
  const units = unitsFor(chosen);
  const state = food.source !== 'off' ? '' : prep ? ' prepared' : ' as sold';
  const [unit, setUnit] = useState<Unit>(unitsFor(food)[0]);
  const [text, setText] = useState(unit === 'grams' ? String(food.basis === 'per100g' ? (food.servingG ?? 100) : food.servingG) : '1');
  const n = parseNum(text);
  const amount: Amount = unit === 'grams' ? { grams: n ?? 0 } : { servings: n ?? 0 };
  const nut = entryNutrition(chosen, amount);

  const switchTo = (u: Unit) => {
    setUnit(u);
    setText(u === 'grams' ? String(food.servingG ?? 100) : '1');
  };

  return (
    <div className="stack">
      <div>
        <div style={{ fontWeight: 700 }}>{food.name}</div>
        <div className="muted small">
          {food.brand ? `${food.brand} · ` : ''}
          {food.basis === 'per100g' ? `${chosen.kcal} kcal per 100 g${state}` : `${chosen.kcal} kcal per ${food.servingLabel ?? 'serving'}${state}`}
        </div>
      </div>
      {food.prepared && (
        <div className="segmented" role="group" aria-label="Nutrition values: as sold or prepared">
          <button type="button" aria-pressed={!prep} onClick={() => { if (prep) { setPrep(false); setUnit(unitsFor(food)[0]); setText(unitsFor(food)[0] === 'grams' ? String(food.basis === 'per100g' ? (food.servingG ?? 100) : food.servingG) : '1'); } }}>As sold</button>
          <button type="button" aria-pressed={prep} onClick={() => {
            if (prep) return;
            setPrep(true);
            // Weigh it cooked: the pack's dry serving doesn't apply.
            const u = unitsFor(asPrepared(food))[0];
            setUnit(u); setText(u === 'grams' && food.basis === 'per100g' ? '' : '1');
          }}>Prepared</button>
        </div>
      )}
      {units.length > 1 && (
        <div className="segmented" role="group" aria-label="Unit">
          {units.map((u) => (
            <button key={u} type="button" aria-pressed={unit === u} onClick={() => switchTo(u)}>
              {u === 'grams' ? 'Grams' : `Servings${food.servingLabel ? ` (${food.servingLabel})` : ''}`}
            </button>
          ))}
        </div>
      )}
      <TextField label={unit === 'grams' ? 'Amount (g)' : 'Servings'} type="number" value={text} onChange={setText} autoFocus />
      <div role="status" className="num" style={{ fontWeight: 700 }}>{nut.kcal} kcal · {fmtKg(nut.protein)} g protein</div>
      <div className="row">
        <button type="button" className="btn" onClick={onBack}>Back</button>
        <button type="button" className="btn primary" disabled={!n} onClick={() => onAdd(amount, chosen)}>Add to {mealLabel}</button>
      </div>
    </div>
  );
}
