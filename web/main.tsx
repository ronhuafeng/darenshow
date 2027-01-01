import './style.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Entry } from './shell/entry.tsx';
import { pageAt } from './shell/address.ts';
import { update } from './state/studio.ts';

const start = pageAt(location.hash);
if (start) update({ page: start });

const root = document.getElementById('root');
if (!root) throw new Error('页面缺少 #root');
createRoot(root).render(
  <StrictMode>
    <Entry />
  </StrictMode>,
);
