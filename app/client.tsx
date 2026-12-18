import { createRoot } from 'react-dom/client';
import Entry from './entry';
import { defaults } from './shared';

const root = document.getElementById('root');
if (!root) throw new Error('Missing Veyra root element');
createRoot(root).render(<Entry initialBrand={defaults} />);
