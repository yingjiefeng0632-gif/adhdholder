import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import InterventionPopup from './components/InterventionPopup';
import './styles/index.css';

const isPopup = window.location.hash.startsWith('#popup');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isPopup ? <InterventionPopup /> : <App />}
  </StrictMode>,
);
