import { createRoot } from 'react-dom/client';
import Entry from './entry';
import { defaults } from './shared';
import { PluginPortal } from './plugin-portal';

const root = document.getElementById('root');
if (!root) throw new Error('Missing Veyra root element');
createRoot(root).render(location.pathname==='/plugins'?<PluginPortal/>:<Entry initialBrand={defaults} />);
