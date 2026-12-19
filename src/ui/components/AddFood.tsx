import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type ReactNode } from 'react';
import { db } from '../../data/db';
import { addEntries, addSavedMeal, deleteSavedMeal } from '../../data/repo';
import { makeEntry, MEALS, type Amount, type Food, type Meal, type SavedMeal } from '../../engine';
import { fmtKg, newId } from '../format';
import AmountStep from './AmountStep';
import FoodForm from './FoodForm';
import RecipeEditor from './RecipeEditor';
import Sheet from './Sheet';
import TextField, { parseNum } from './TextField';
import { useOnce } from '../useOnce';

export type AddTab = 'recent' | 'mine' | 'meals' | 'quick' | 'search' | 'scan';
const TABS: { id: AddTab; label: string }[] = [
  { id: 'recent', label: 'Recent' },
  { id: 'mine', label: 'My foods' },
  { id: 'meals', label: 'Saved meals' },
  { id: 'quick', label: 'Quick add' },
];

/** Extra tabs (search, scan) are plugged in by the caller so this sheet stays testable offline. */
export interface ExtraTab { id: AddTab; label: string; render: (pick: (f: Food) => void, newFood: (barcode?: string) => void) => ReactNode }

export default function AddFood({ date, meal, onClose, extraTabs = [], onPickIngredient }: {
  date: string; meal: Meal; onClose: () => void; extraTabs?: ExtraTab[];
  /** Picking an ingredient for a recipe: no diary entry is made, and recipes, saved meals and quick add are left out. */
  onPickIngredient?: (food: Food, amount: Amount) => void;
}) {
  const forRecipe = !!onPickIngredient;
  const mealLabel = forRecipe ? 'recipe' : MEALS.find((m) => m.id === meal)!.label;
  const [tab, setTab] = useState<AddTab>('recent');
  const [recipe, setRecipe] = useState<{ id?: string } | null>(null);
  const [picked, setPicked] = useState<Food | null>(null);
  const [creating, setCreating] = useState<{ barcode?: string } | null>(null);
  const [, once] = useOnce();

  const add = once(async (food: Food, amount: Amount) => {
    if (onPickIngredient) { onPickIngredient(food, amount); return; }
    await addEntries(db, [makeEntry(food, amount, date, meal, newId(), new Date().toISOString())]);
    onClose();
  });
  const addMeal = once(async (m: SavedMeal) => { await addSavedMeal(db, m, date, meal, newId, new Date().toISOString()); onClose(); });
  const quick = once(async (name: string, kcal: number, protein: number) => {
    await addEntries(db, [{ id: newId(), date, meal, name, amount: { servings: 1 }, kcal, protein, carbs: null, fat: null, createdAt: new Date().toISOString() }]);
    onClose();
  });

  const tabs = [TABS[0], ...extraTabs.map(({ id, label }) => ({ id, label })), ...TABS.slice(1)]
    .filter((t) => !forRecipe || (t.id !== 'meals' && t.id !== 'quick'));
  let body: ReactNode;
  if (picked) body = <AmountStep food={picked} mealLabel={mealLabel} onBack={() => setPicked(null)} onAdd={(a) => add(picked, a)} />;
  else if (creating) body = <FoodForm barcode={creating.barcode} onCancel={() => setCreating(null)} onSaved={(f) => { setCreating(null); setPicked(f); }} />;
  else if (tab === 'recent') body = <RecentFoods onPick={setPicked} noRecipes={forRecipe} />;
  else if (tab === 'mine') {
    body = <MyFoods onPick={setPicked} onNew={() => setCreating({})}
      {...(forRecipe ? { noRecipes: true } : { onNewRecipe: () => setRecipe({}), onEditRecipe: (id: string) => setRecipe({ id }) })} />;
  }
  else if (tab === 'meals') body = <SavedMeals onPick={addMeal} />;
  else if (tab === 'quick') body = <QuickAdd mealLabel={mealLabel} onAdd={quick} />;
  else body = extraTabs.find((t) => t.id === tab)?.render(setPicked, (barcode) => setCreating({ barcode }));

  return (
    <Sheet title={`Add to ${mealLabel}`} onClose={onClose} full>
      {recipe && <RecipeEditor recipeId={recipe.id} extraTabs={extraTabs} onClose={() => setRecipe(null)} />}
      {!picked && !creating && (
        <div className="chip-scroll" role="tablist" aria-label="Add from">
          {tabs.map((t) => (
            <button key={t.id} id={`addtab-${t.id}`} type="button" role="tab" className="chip-btn" aria-selected={tab === t.id} aria-controls="addtab-panel" onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div>
      )}
      <div role="tabpanel" id="addtab-panel" aria-labelledby={picked || creating ? undefined : `addtab-${tab}`}>{body}</div>
    </Sheet>
  );
}

export function FoodRow({ food, onPick, after }: { food: Food; onPick: (f: Food) => void; after?: ReactNode }) {
  return (
    <div className="row food-row">
      <button type="button" className="food-pick" onClick={() => onPick(food)}>
        <span className="food-name">{food.name}</span>
        <span className="muted small">
          {food.source === 'recipe' ? 'Recipe · ' : ''}{food.brand ? `${food.brand} · ` : ''}{food.kcal} kcal · {fmtKg(food.protein)} g protein {food.basis === 'per100g' ? 'per 100 g' : `per ${food.servingLabel ?? 'serving'}`}
        </span>
      </button>
      {after}
    </div>
  );
}

function RecentFoods({ onPick, noRecipes = false }: { onPick: (f: Food) => void; noRecipes?: boolean }) {
  const foods = useLiveQuery(async () => {
    const entries = (await db.diary.toArray()).filter((e) => e.foodId).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const ids = [...new Set(entries.map((e) => e.foodId as string))].slice(0, 20);
    return (await db.foods.bulkGet(ids)).filter((f): f is Food => f !== undefined && !(noRecipes && f.source === 'recipe'));
  });
  if (!foods) return null;
  if (!foods.length) return <p className="muted">Foods you log will show up here.</p>;
  return <div className="list">{foods.map((f) => <FoodRow key={f.id} food={f} onPick={onPick} />)}</div>;
}

function MyFoods({ onPick, onNew, onNewRecipe, onEditRecipe, noRecipes = false }: {
  onPick: (f: Food) => void; onNew: () => void; onNewRecipe?: () => void; onEditRecipe?: (recipeId: string) => void; noRecipes?: boolean;
}) {
  const [q, setQ] = useState('');
  const foods = useLiveQuery(() => db.foods.orderBy('name').filter((f) => !(noRecipes && f.source === 'recipe')).toArray(), [noRecipes]);
  const shown = (foods ?? []).filter((f) => `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="stack">
      <div className="grid2">
        <button type="button" className="btn" onClick={onNew}>New food</button>
        {onNewRecipe && <button type="button" className="btn" onClick={onNewRecipe}>New recipe</button>}
      </div>
      {(foods?.length ?? 0) > 8 && <TextField label="Filter" type="search" value={q} onChange={setQ} />}
      {foods && !foods.length && <p className="muted">Foods you create or scan are kept here.</p>}
      <div className="list">
        {shown.map((f) => (
          <FoodRow key={f.id} food={f} onPick={onPick}
            after={f.recipeId && onEditRecipe && <button type="button" className="btn small" aria-label={`Edit recipe ${f.name}`} onClick={() => onEditRecipe(f.recipeId!)}>Edit</button>} />
        ))}
      </div>
    </div>
  );
}

function SavedMeals({ onPick }: { onPick: (m: SavedMeal) => void }) {
  const meals = useLiveQuery(() => db.savedMeals.toArray());
  if (!meals) return null;
  if (!meals.length) return <p className="muted">Save a meal from its ⋯ menu on the Food page to add it here in one tap.</p>;
  return (
    <div className="list">
      {meals.map((m) => (
        <div key={m.id} className="row food-row">
          <button type="button" className="food-pick" onClick={() => onPick(m)}>
            <span className="food-name">{m.name}</span>
            <span className="muted small">
              {m.items.length} item{m.items.length === 1 ? '' : 's'} · {m.items.reduce((s, i) => s + i.kcal, 0)} kcal · {fmtKg(Math.round(m.items.reduce((s, i) => s + i.protein, 0) * 10) / 10)} g protein
            </span>
          </button>
          <button type="button" className="icon-btn" aria-label={`Delete ${m.name}`} onClick={() => deleteSavedMeal(db, m.id)}>×</button>
        </div>
      ))}
    </div>
  );
}

function QuickAdd({ mealLabel, onAdd }: { mealLabel: string; onAdd: (name: string, kcal: number, protein: number) => void }) {
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const k = parseNum(kcal);
  const p = parseNum(protein) ?? 0;
  return (
    <div className="stack">
      <TextField label="Name (optional)" value={name} onChange={setName} placeholder="Quick add" />
      <div className="grid2">
        <TextField label="Calories (kcal)" type="number" value={kcal} onChange={setKcal} />
        <TextField label="Protein (g)" type="number" value={protein} onChange={setProtein} />
      </div>
      <button type="button" className="btn primary" disabled={k === null}
        onClick={() => k !== null && onAdd(name.trim() || 'Quick add', Math.round(k), Math.round(p * 10) / 10)}>Add to {mealLabel}</button>
    </div>
  );
}
