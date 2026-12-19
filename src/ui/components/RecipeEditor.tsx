import { useEffect, useRef, useState } from 'react';
import { db } from '../../data/db';
import { deleteRecipe, saveRecipe } from '../../data/repo';
import { makeEntry, recipeTotals, type Amount, type Food, type MealItem } from '../../engine';
import { fmtInt, fmtKg, newId } from '../format';
import AddFood, { type ExtraTab } from './AddFood';
import Sheet from './Sheet';
import TextField, { parseNum } from './TextField';

const r1 = (n: number) => Math.round(n * 10) / 10;
const unitOf = (a: Amount) => (a.grams !== undefined ? 'g' : 'servings');

/** An ingredient's nutrition at a new amount, from its per-gram/per-serving values. */
function resize(item: MealItem, qty: number): MealItem {
  const p = item.per!;
  const amount = item.amount.grams !== undefined ? { grams: qty } : { servings: qty };
  return {
    ...item, amount, kcal: Math.round(p.kcal * qty), protein: r1(p.protein * qty),
    carbs: p.carbs === null ? null : r1(p.carbs * qty), fat: p.fat === null ? null : r1(p.fat * qty),
  };
}

/** onChange gets null while the typed amount isn't usable (blank or 0). */
function IngredientRow({ item, onChange, onRemove }: { item: MealItem; onChange: (i: MealItem | null) => void; onRemove: () => void }) {
  const qty = item.amount.grams ?? item.amount.servings ?? 0;
  const [text, setText] = useState(String(qty));
  const n = parseNum(text);
  const bad = n === null || n <= 0;
  return (
    <>
    <div className="row food-row ingredient">
      <div className="grow">
        <div className="food-name">{item.name}</div>
        <div className="muted small num">{fmtInt(item.kcal)} kcal · {fmtKg(item.protein)} g protein</div>
      </div>
      {item.per
        ? <div className="ingredient-amt"><TextField label={`${item.name} amount (${unitOf(item.amount)})`} type="number" value={text}
            onChange={(t) => { setText(t); const v = parseNum(t); onChange(v !== null && v > 0 ? resize(item, v) : null); }} /></div>
        : <span className="muted small num">{qty} {unitOf(item.amount)}</span>}
      <button type="button" className="icon-btn" aria-label={`Remove ${item.name}`} onClick={onRemove}>×</button>
    </div>
    {item.per && bad && <p className="error small" role="alert">Enter an amount for {item.name}.</p>}
    </>
  );
}

/** Make or edit a recipe: ingredients as weighed, and the weight of the whole cooked dish. */
export default function RecipeEditor({ recipeId, extraTabs, onClose }: { recipeId?: string; extraTabs: ExtraTab[]; onClose: () => void }) {
  const [loaded, setLoaded] = useState(!recipeId);
  const [name, setName] = useState('');
  const [items, setItems] = useState<{ key: string; item: MealItem; bad?: boolean }[]>([]);
  const saving = useRef(false);
  const [cooked, setCooked] = useState('');
  const [foodId, setFoodId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!recipeId) return;
    void db.recipes.get(recipeId).then((r) => {
      if (r) {
        setName(r.name); setCooked(String(r.cookedG)); setFoodId(r.foodId);
        setItems(r.items.map((item) => ({ key: newId(), item })));
      }
      setLoaded(true);
    });
  }, [recipeId]);

  const list = items.map((x) => x.item);
  const total = recipeTotals(list);
  const cookedG = parseNum(cooked);
  const cookedOk = cookedG !== null && cookedG >= 1 && cookedG <= 20000;
  const nameTooLong = name.trim().length > 60;
  const can = loaded && name.trim() !== '' && !nameTooLong && list.length > 0 && cookedOk && !items.some((x) => x.bad);

  const addIngredient = (food: Food, amount: Amount) => {
    const { id: _i, date: _d, meal: _m, createdAt: _c, ...item } = makeEntry(food, amount, '', 'dinner', '', '');
    setItems((xs) => [...xs, { key: newId(), item }]);
    setPicking(false);
  };
  const save = async () => {
    // A quick double tap must not make the recipe twice.
    if (!can || saving.current) return;
    saving.current = true;
    try {
      await saveRecipe(db, { id: recipeId ?? newId(), name, items: list, cookedG: cookedG as number, foodId: foodId ?? newId(), updatedAt: '' }, new Date().toISOString());
      onClose();
    } catch (e) {
      setError((e as Error).message);
      saving.current = false;
    }
  };
  const remove = async () => {
    if (!confirm) { setConfirm(true); return; }
    if (recipeId) await deleteRecipe(db, recipeId);
    onClose();
  };

  return (
    <Sheet title={recipeId ? 'Edit recipe' : 'New recipe'} onClose={onClose} full>
      <div className="stack">
        <TextField label="Recipe name" value={name} onChange={setName} />
        {nameTooLong && <p className="error small" role="alert">Keep the name to 60 characters.</p>}
        <h3>Ingredients</h3>
        <p className="muted small">Add each ingredient as you weighed it before cooking.</p>
        <div className="list">
          {items.map(({ key, item }) => (
            <IngredientRow key={key} item={item}
              onChange={(next) => setItems((xs) => xs.map((x) => (x.key === key ? (next ? { key, item: next } : { ...x, bad: true }) : x)))}
              onRemove={() => setItems((xs) => xs.filter((x) => x.key !== key))} />
          ))}
        </div>
        <button type="button" className="btn" onClick={() => setPicking(true)}>Add ingredient</button>
        <TextField label="Cooked weight (g)" type="number" value={cooked} onChange={setCooked} />
        <p className="muted small">Weigh the whole finished dish, without the pot.</p>
        {cooked.trim() !== '' && !cookedOk && <p className="error small" role="alert">Enter the cooked weight in grams (1 to 20,000).</p>}
        <div className="card summary" role="status">
          <div className="num">Whole dish: {fmtInt(total.kcal)} kcal · {fmtKg(total.protein)} g protein</div>
          {cookedOk && list.length > 0 && (
            <div className="num">Per 100 g: {Math.round((total.kcal * 100) / (cookedG as number))} kcal · {fmtKg(r1((total.protein * 100) / (cookedG as number)))} g protein</div>
          )}
        </div>
        {error && <p className="error">{error}</p>}
        <button type="button" className="btn primary" disabled={!can} onClick={save}>Save recipe</button>
        {recipeId && (
          <button type="button" className={`btn${confirm ? ' danger' : ''}`} onClick={remove}>{confirm ? 'Tap again to delete' : 'Delete recipe'}</button>
        )}
      </div>
      {picking && <AddFood date="" meal="dinner" onClose={() => setPicking(false)} extraTabs={extraTabs} onPickIngredient={addIngredient} />}
    </Sheet>
  );
}
