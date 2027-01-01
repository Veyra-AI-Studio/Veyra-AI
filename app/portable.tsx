import { createRoot } from 'react-dom/client';
import Assistant from './assistant';
import { defaults } from './shared';
import {StudioSuite,isStudioRequest} from './studio-suite';

const root = document.getElementById('root');
if (!root) throw new Error('Missing Veyra root element');
createRoot(root).render(isStudioRequest()?<StudioSuite portable/>:<Assistant initialBrand={defaults} portable />);
