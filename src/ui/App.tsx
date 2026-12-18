import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { db } from '../data/db';
import { appTitle } from '../engine';
import { makeFoodTabs } from './components/FoodLookup';
import NavBar from './NavBar';
import Dashboard from './pages/Dashboard';
import Food from './pages/Food';
import History from './pages/History';
import Plates from './pages/Plates';
import Progress from './pages/Progress';
import SessionEdit from './pages/SessionEdit';
import Setup from './pages/Setup';
import Settings from './pages/Settings';
import Workout from './pages/Workout';
import { applyTheme } from './theme';

const FOOD_TABS = makeFoodTabs();

export function Shell() {
  const { pathname } = useLocation();
  // undefined while loading; null on a phone that hasn't been set up.
  const meta = useLiveQuery(async () => (await db.meta.get('meta')) ?? null);
  const theme = meta?.profile?.theme;
  const setUp = Boolean(meta);
  useEffect(() => { if (setUp) applyTheme(theme); }, [setUp, theme]);
  const name = meta?.profile?.name;
  useEffect(() => { document.title = appTitle(name); }, [name]);

  if (meta === undefined) return <div className="app" />;
  if (meta === null && pathname !== '/setup') return <Navigate to="/setup" replace />;
  if (meta && pathname === '/setup') return <Navigate to="/" replace />;
  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/workout" element={<Workout />} />
        <Route path="/food" element={<Food extraTabs={FOOD_TABS} />} />
        <Route path="/progress" element={<Progress />} />
        <Route path="/history" element={<History />} />
        <Route path="/history/:id" element={<SessionEdit />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/plates" element={<Plates />} />
        <Route path="/setup" element={<Setup />} />
      </Routes>
      {pathname !== '/workout' && pathname !== '/setup' && <NavBar />}
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  );
}
