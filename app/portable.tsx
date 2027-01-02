import { createRoot } from 'react-dom/client';
import Assistant from './assistant';
import { defaults } from './shared';
import {StudioSuite,isStudioRequest} from './studio-suite';
import {StudioStorageProvider} from './studio-storage';
import {LocalProfileAccount} from './local-profile';
import {Status} from './service-status';

const root = document.getElementById('root');
if (!root) throw new Error('Missing Veyra root element');
const page=new URLSearchParams(location.search).get('page');
createRoot(root).render(page==='local-account'?<LocalProfileAccount/>:page==='status'?<Status portable/>:<StudioStorageProvider portable>{isStudioRequest()?<StudioSuite portable/>:<Assistant initialBrand={defaults} portable />}</StudioStorageProvider>);
