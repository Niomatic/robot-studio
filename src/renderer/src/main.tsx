import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import '@/styles/app.css';
import '@/styles/shell.css';

if (navigator.userAgent.includes('Electron')) document.documentElement.classList.add('is-electron');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
