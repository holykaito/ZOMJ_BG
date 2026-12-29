import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/global.css';
import './styles/redesign.css';
import './styles/fx.css';
import './styles/round7.css';
import './styles/round8.css';
import './styles/chat.css';
import './styles/round21.css';
import './styles/round22.css';
import './styles/round23.css';
import './styles/round24.css';
import './styles/round25.css';
import './styles/round26.css';
import './styles/territory-banner.css';
import './styles/codex.css';
import './styles/event-art.css';
import './styles/updates.css';
import './styles/scenes.css';
import './styles/region-tint.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
