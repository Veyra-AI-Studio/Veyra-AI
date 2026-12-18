import { createRoot } from 'react-dom/client';
import Assistant from './assistant';
import { defaults } from './shared';

const root = document.getElementById('root');
if (!root) throw new Error('Missing Veyra root element');
createRoot(root).render(<Assistant initialBrand={defaults} portable />);
