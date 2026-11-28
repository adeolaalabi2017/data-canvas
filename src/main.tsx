import '@xyflow/react/style.css';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import '@fontsource-variable/figtree/wght.css';
import './ui/tokens.css';
import './ui/layout.css';

createRoot(document.getElementById('root')!).render(<App />);
