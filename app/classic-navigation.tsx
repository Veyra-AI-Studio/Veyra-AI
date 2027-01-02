import { Bookmark, ChartNoAxesCombined, Check, ChevronDown, Cloud, CodeXml, Ellipsis, Layers3, LayoutGrid, Menu, MessageCircleDashed, MessageSquare, Monitor, PanelLeft, Sparkles, UserRound, Activity, ArrowUpRight, AudioLines } from 'lucide-react';
import { cloudWorkspaceUrl } from './shared';

type NavProps={
  portable:boolean; coding:boolean; paid:boolean; brandName:string; savedCount:number;
  openStudio:()=>void; openChat:()=>void; toggleCode:()=>void; openProviders:()=>void;
  openPlugins:()=>void; openTrading:()=>void; openSaved:()=>void; openLibrary:()=>void;
};
export function ClassicWorkspaceNav(p:NavProps){
 return <nav className="workspaceNav classicNav" aria-label="Workspaces">
   <button className="workspaceNavItem" onClick={p.openStudio}><Sparkles/>Veyra Studio</button>
   <button className="workspaceNavItem" aria-current={!p.coding?'page':undefined} onClick={p.openChat}><MessageSquare/>Chat</button>
   <details className="classicNavGroup" open={p.coding||undefined}>
     <summary><Layers3 size={18}/><span>Tools</span><ChevronDown size={15}/></summary>
     <button className="devMode workspaceNavItem" aria-pressed={p.coding} onClick={p.toggleCode}><CodeXml/>{p.coding?'Switch to chat':p.brandName+(p.paid?' Code Pro':' Code')}</button>
     <button className="workspaceNavItem" onClick={p.openProviders}><Cloud/>Models &amp; providers</button>
     {!p.portable&&<><button className="workspaceNavItem" onClick={p.openPlugins}><Layers3/>Plugins <small>PREVIEW</small></button><button className="workspaceNavItem fxLink" onClick={p.openTrading}><ChartNoAxesCombined/>Trading <small>RESEARCH</small></button></>}
   </details>
   <details className="classicNavGroup">
     <summary><LayoutGrid size={18}/><span>Library</span><ChevronDown size={15}/></summary>
     <button onClick={p.openSaved}><Bookmark/>Saved{p.savedCount>0&&<kbd>{p.savedCount}</kbd>}</button>
     <button onClick={p.openLibrary}><LayoutGrid/>Prompt library</button>
   </details>
 </nav>;
}

type HeaderProps={
  portable:boolean; coding:boolean; temporary:boolean; collapsed:boolean; mobile:boolean; optionsOpen:boolean;
  accountUsername?:string; openSidebar:()=>void; expandSidebar:()=>void; toggleOptions:()=>void;
  toggleTemporary:()=>void; openAccount:()=>void; openProviders:()=>void;
};
export function ClassicWorkspaceHeader(p:HeaderProps){
 return <header className="chatHeader classicHeader">
   <button className="icon only-phone" aria-label="Open menu" aria-expanded={p.mobile} aria-controls="veyra-sidebar" onClick={p.openSidebar}><Menu size={21}/></button>
   {p.collapsed&&<button className="icon hide-phone" onClick={p.expandSidebar} aria-label="Expand sidebar"><PanelLeft size={20}/></button>}
   <div className="classicHeaderTitle"><span>{p.coding?'Code workspace':'Chat workspace'}</span><small>{p.portable?<Monitor size={13}/>:<Cloud size={13}/>} {p.portable?'Local':'Cloud'}</small></div>
   <div className="chatHeaderSpacer"/>
   {p.temporary&&<span className="classicTempBadge"><MessageCircleDashed size={15}/> Temporary</span>}
   <div className="popover classicOptions">
     <button className="icon classicOptionsButton" type="button" aria-label="Workspace options" aria-expanded={p.optionsOpen} onClick={p.toggleOptions}><Ellipsis size={23}/></button>
     {p.optionsOpen&&<div className="menu classicOptionsMenu">
       <h4>Workspace options</h4>
       <button type="button" aria-pressed={p.temporary} onClick={p.toggleTemporary}><MessageCircleDashed/><span>Temporary chat<small>{p.temporary?'On · not saved to history':'Off · saved in your history'}</small></span>{p.temporary&&<Check/>}</button>
       <button type="button" onClick={p.openProviders}><Cloud/><span>Models &amp; providers<small>Manage connections</small></span></button>
       {!p.portable&&p.accountUsername&&<button type="button" onClick={p.openAccount}><UserRound/><span>Signed in as {p.accountUsername}<small>Account settings</small></span></button>}
       {p.portable&&<button type="button" onClick={p.openAccount}><UserRound/><span>{p.accountUsername?'Local profile: '+p.accountUsername:'Sign in to Local'}<small>Device-only workspace</small></span></button>}
       {p.portable&&<a href={cloudWorkspaceUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Cloud size={17}/><span>Sign in to Veyra Cloud<small>Opens separately</small></span><ArrowUpRight size={14}/></a>}
       <a href='/?page=status' target="_blank" rel="noopener noreferrer"><Activity size={17}/><span>Service status<small>View current provider status</small></span><ArrowUpRight size={14}/></a>
       <a href="https://github.com/Cerberus-Bots/Cerberus-Music" target="_blank" rel="noopener noreferrer"><AudioLines size={17}/><span>Cerberus Music<small>Veyra partner</small></span><ArrowUpRight size={14}/></a>
     </div>}
   </div>
 </header>;
}
