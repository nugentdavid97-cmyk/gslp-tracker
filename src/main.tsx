import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { requestPersistence } from './data/repo';
import App from './ui/App';
import './ui/theme.css';

void requestPersistence();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
