import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { setupServiceWorkerUpdates } from './pwa';
import './styles/app.css';
import './styles/clean.css';

setupServiceWorkerUpdates();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
