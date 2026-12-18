import { HashRouter, Route, Routes, useLocation } from 'react-router-dom';
import { makeFoodTabs } from './components/FoodLookup';
import NavBar from './NavBar';
import Dashboard from './pages/Dashboard';
import Food from './pages/Food';
import History from './pages/History';
import Plates from './pages/Plates';
import Progress from './pages/Progress';
import SessionEdit from './pages/SessionEdit';
import Settings from './pages/Settings';
import Workout from './pages/Workout';

const FOOD_TABS = makeFoodTabs();

function Shell() {
  const { pathname } = useLocation();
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
      </Routes>
      {pathname !== '/workout' && <NavBar />}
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
