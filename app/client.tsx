import { createRoot } from 'react-dom/client';
import Entry from './entry';
import { defaults } from './shared';
import { PluginPortal } from './plugin-portal';
import { TradingPortal } from './trading-portal';
import { AccountPortal } from './account-portal';
import {StudioSuite,isStudioRequest} from './studio-suite';
import {StudioStorageProvider} from './studio-storage';

const root = document.getElementById('root');
if (!root) throw new Error('Missing Veyra root element');
createRoot(root).render(isStudioRequest()&&location.pathname==='/'?<StudioStorageProvider><StudioSuite/></StudioStorageProvider>:location.pathname==='/plugins'?<PluginPortal/>:location.pathname==='/trading'?<TradingPortal/>:location.pathname==='/account'?<AccountPortal/>:<Entry initialBrand={defaults} />);
