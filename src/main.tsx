import '@xyflow/react/style.css';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { Recover } from './ui/Recover';
import '@fontsource-variable/figtree/wght.css';
import './ui/tokens.css';
import './ui/layout.css';

createRoot(document.getElementById('root')!).render(
  <Recover>
    <App />
  </Recover>,
);
