import React from 'react';
import ReactDOM from 'react-dom/client';
import { chargerLangue } from './lib/i18n';
import './index.css';

// La langue est chargée avant l'application : des textes sont lus dès le chargement de ses modules
async function demarrer() {
  await chargerLangue();
  const { default: App } = await import('./App');
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

void demarrer();
