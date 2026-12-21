import SourceFileMapping from './SourceFileMapping.jsx';
import {eligibleProcessedName,assertDistinctDirectory} from './processed-folder.mjs';
import './dark-mode.css';
import SourceDateSettings from './SourceDateSettings.jsx';
import {DEFAULT_SOURCE_DATES,validateSourceDates,latestBusinessDay,localDate,eligibleSourceName,selectDateCandidates,matchesSourceDate} from './business-date.mjs';
import ModuleBuilder from './ModuleBuilder.jsx';
import CustomModuleWorkspace from './CustomModuleWorkspace.jsx';
import {availableCustomModules} from './custom-modules.mjs';
import {SettingsConsole,SignConventionPanel} from './SettingsConsole.jsx';
import PlatformConsole from './PlatformConsole.jsx';
import {MODULES,defaultModules,resolveModules,moduleAllowed,roleAllowed,filterModuleFiles} from './module-registry.mjs';
import React, {useState, useEffect, useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {extractGL, PARSER_VERSION} from './gl-parser.mjs';
import {GL_ACCOUNTS,SVST_GL_MAP,LNST_GL_MAP,parseSVST,parseLNST,parseCOBD,buildSections,DEMO_SECTIONS} from './engine.mjs';

// Traverse the selected input directory at every depth. Fail closed on the existing file-count limit.
async function scanInputTree(root,isCancelled=()=>false,eligible=()=>true){
 const files=[],pending=[root];
 while(pending.length){
  if(isCancelled())return [];
  const directory=pending.pop();
  for await(const entry of directory.values()){
   if(isCancelled())return [];
   if(entry.kind==='directory')pending.push(entry);
   else if(entry.kind==='file'&&eligible(entry.name)){
    if(files.length>=200)throw Error('More than 200 files found in the selected folder and its subfolders. Choose a smaller export folder; no partial import was staged.');
    files.push(await entry.getFile());
   }
  }
 }
 return isCancelled()?[]:files;
}

function parseReportMoney(v){if(typeof v==='number')return Number.isFinite(v)?v:0;if(typeof v!=='string')return 0;const n=Number(v.replace(/[$,()\s]/g,'').replace(/,/g,''));return Number.isFinite(n)?(v.includes('(')?-n:n):0;}
function compactReportMoney(value){if(!Number.isFinite(value))return '—';const absolute=Math.abs(value);if(absolute>=1e6)return '$'+(value/1e6).toFixed(1)+'M';if(absolute>=1e3)return '$'+(value/1e3).toFixed(0)+'K';return '$'+value.toLocaleString('en-US',{maximumFractionDigits:0});}
import './styles.css';
import MasterMapping from './MasterMapping.jsx';
import GLMappingImport from './GLMappingImport.jsx';
import {GL_SIGN_CONVENTIONS,normalizeGL,normalizeGLCents} from './gl-sign-convention.mjs';
import {displayRunForSign} from './reconciliation-sign-display.mjs';
import {CORE_SYSTEMS,getCoreSystem,getCoreMapping} from './core-profiles.mjs';
import {recallFolder,rememberFolder,forgetFolder,forgetLegacyMapping} from './folder-preferences.mjs';
import {parseCoreCodes,buildMappedSections,normalizeSVSTAccountTypes} from './master-mapping.mjs';
import ShareDrafts from './ShareDrafts.jsx';
import EFT from './EFT.jsx';
import ATM from './ATM.jsx';
import ACH from './ACH.jsx';
import CreditCards from './CreditCards.jsx';
import LoanParticipations from './LoanParticipations.jsx';
import MortgageServicing from './MortgageServicing.jsx';
import OutputPdfHistory from './OutputPdfHistory.jsx';
import {saveConsolidatedPdf,isConsolidatedReady} from './consolidated-report-pdf.mjs';
import {buildBalancingOverview} from './balancing-overview.mjs';
import BalancingAnalyst from './BalancingAnalyst.jsx';
import ProcessAssistant from './ProcessAssistant.jsx';
import {sourceRoles,selectSections,requiredRoles,suggestRole,loadedRunRoles} from './workspaces.mjs';
import {coreIngestion,classifyCoreFiles,sourceCoverage} from './core-ingestion-profiles.mjs';
import {selectUniqueSourceFiles} from './source-file-selection.mjs';
import {getSetting,saveSetting,deleteSetting} from './settings-table.mjs';
import Login,{accountAPI} from './Login.jsx';
import ChangePassword from './ChangePassword.jsx';
// Production requires authenticated sessions for every reconciliation workspace.
// Previous local IndexedDB settings remain unchanged for first-login migration.
import UserManagement from './UserManagement.jsx';
import PlatformActivity from './PlatformActivity.jsx';
import TenantAdministration from './TenantAdministration.jsx';
import CentralSettingsMigration from './CentralSettingsMigration.jsx';
import {tenantAPI,isServerTenant} from './tenant-api.mjs';
import Help from './Help.jsx';
import Support from './Support.jsx';
import UserGuide from './UserGuide.jsx';
import SectionHelp from './SectionHelp.jsx';
import SettingsSwitch from './SettingsSwitch.jsx';
const defs=[['mortgage_balances','Mortgage balances','.csv'],['mortgage_activity','Mortgage activity','.csv'],['mortgage_remittance','Mortgage remittance','.csv'],['mortgage_gl','Mortgage GL','.csv'],['participation_balances','Participation balances','.csv'],['participation_activity','Participation activity','.csv'],['participation_remittance','Participation remittance','.csv'],['participation_gl','Participation GL','.csv'],['card_balances','Card processor balances','.csv'],['card_transactions','Card activity','.csv'],['card_settlement','Card settlement','.csv'],['card_gl','Card GL balances','.csv'],['ach_activity','ACH operator activity','.csv'],['ach_posting','ACH core postings','.csv'],['ach_settlement','ACH settlement','.csv'],['ach_gl','ACH GL movement','.csv'],['atm_transactions','ATM transaction journal','.csv'],['atm_cash','ATM cash count','.csv'],['atm_settlement','ATM network settlement','.csv'],['atm_gl','ATM GL balances','.csv'],['eftday','EFT core day totals','.txt'],['eftstar','STAR settlement','.txt'],['eftatm','ATM owner activity','.txt'],['eftrejects','EFT rejects','.txt'],['eftteller','Teller totals','.txt'],['eftgl','EFT GL detail','.pdf'],['gl','GL trial balance','.pdf,.txt'],['svst','Shares export','.txt'],['lnst','Loans export','.txt'],['cobd','Cash export','.txt'],['sdps','SDPS posting recap','.txt'],['sdre','SDRE processing report','.txt'],['sdrt','SDRT returns report','.txt'],['draftgl','Share Draft clearing GL detail','.pdf'],['account','Account reference (view only)','.csv']];
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);

function download(name,content,type){const u=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}

const navigation=[['','Dashboard','overview'],['BALANCING','Share Drafts','drafts'],['','EFT','eft'],['','ATM Balancing','atm'],['','ACH','ach'],['','Credit Card Balancing','credit-cards'],['','Loan Participation Balancing','loan-participations'],['','Mortgage Servicing Balancing','mortgage-servicing'],['','Shares, Loans and Cash','shares-loans'],['SETUP','Settings','settings'],['','Help & Rules','help'],['HELP','Support','support'],['ADMIN','Platform','platform'],['','Activity Log','platform-activity'],['','Balancing Reports','history'],['','Exceptions','exceptions'],['','Cash','cash'],['','Audit','audit']];
function lastRunLabel(timestamp){
 return timestamp?'Last run: '+new Date(timestamp).toLocaleString():'No run recorded';
}
// Keep module destinations registered for dashboard navigation.
const sidebarNavigation=[
 ['', 'Dashboard','overview'],['','Exceptions','exceptions'],['','Balancing Reports','history'],
 ['SETUP','Settings','settings'],['','Help & Rules','help'],['','Support','support'],
 ['ADMIN','Platform','platform'],['','Activity Log','platform-activity']
];
const navigationPaths={"overview":"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z","drafts":"M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7","eft":"M3 7h17l-4-4 M20 7l-4 4 M21 17H4l4-4 M4 17l4 4","atm":"M3 5h18v14H3z M3 9h18 M8 14h3 M15 14h2","ach":"M4 8h15l-4-4 M19 8l-4 4 M20 16H5l4-4 M5 16l4 4","credit-cards":"M3 5h18v14H3z M3 10h18 M7 15h4","loan-participations":"M3 8l5-4 5 3 3-2 5 5-7 8-4 2-7-7z M8 9l5 4 M10 15l3 3","mortgage-servicing":"M3 11l9-8 9 8 M5 10v11h14V10 M10 21v-7h4v7","shares-loans":"M3 9l9-6 9 6z M5 11v7 M10 11v7 M14 11v7 M19 11v7 M3 21h18","cash":"M3 5h18v14H3z M12 9v6 M10 12h4","settings":"M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2 M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10","help":"M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M9 9a3 3 0 1 1 5 2l-2 2v1 M12 17h.01","support":"M4 13v-2a8 8 0 0 1 16 0v2 M4 12h4v7H4z M16 12h4v7h-4z M20 19l-4 2h-4","platform":"M12 3l8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6z M9 12l2 2 4-4","platform-activity":"M6 5h12v16H6z M9 3h6v4H9z M9 11h6 M9 15h6","folder":"M3 6h7l2 2h9v12H3z"};
Object.assign(navigationPaths,{exceptions:'M12 3L2 21h20z M12 9v5 M12 17h.01',history:'M3 12a9 9 0 1 1 3 7 M3 5v7h7 M12 7v5l3 2',user:'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M12 7a3 3 0 1 0 0 6a3 3 0 1 0 0-6 M6 19c0-6 12-6 12 0',logout:'M10 17l5-5-5-5 M15 12H3 M12 3h9v18h-9'});
function NavigationIcon({id}){return <svg className="abacus-nav-icon" aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={navigationPaths[id]||navigationPaths.drafts}/></svg>;}

const sectionWelcome={
 drafts:{title:'Share Drafts',icon:'▤',instruction:'Select Settings → Folder Configuration to scan and load SDPS, SDRE and SDRT. Available files are checked automatically; GL posting verification is not included.',roles:['sdps','sdre','sdrt','draftgl'],required:['sdps','sdre','sdrt']},
 eft:{title:'EFT',icon:'⇄',instruction:'Select Settings → Folder Configuration to scan and load all six EFT sources. Source dates, institutions and totals are reviewed automatically; full EFT settlement-to-GL reconciliation is not yet implemented.',roles:['eftday','eftstar','eftatm','eftrejects','eftteller','eftgl'],required:['eftday','eftstar','eftatm','eftrejects','eftteller','eftgl']},
 atm:{title:'ATM Balancing',icon:'▣',instruction:'ATM source files load from the saved input folder and are checked automatically when all four required CSV reports are available. Use Settings → Folder Configuration to reconnect or rescan the folder.',roles:['atm_transactions','atm_cash','atm_settlement','atm_gl'],required:['atm_transactions','atm_cash','atm_settlement','atm_gl']},
 ach:{title:'ACH',icon:'≋',instruction:'Normalized ACH CSV reports are automatically detected and reconciled. Native DNA/XP2 exports are pending validation.',roles:['ach_activity','ach_posting','ach_settlement','ach_gl'],required:['ach_activity','ach_posting','ach_settlement','ach_gl']}
};

function App({account,onLogout,onPasswordChanged}){
 const [darkMode,setDarkMode]=useState(false),themeTouched=useRef(false);
 useEffect(()=>{let active=true;getSetting('appearance','theme').then(value=>{if(active&&!themeTouched.current)setDarkMode(value==='dark');}).catch(()=>{});return()=>{active=false;};},[]);
 useEffect(()=>{document.documentElement.dataset.abacusTheme=darkMode?'dark':'light';return()=>{delete document.documentElement.dataset.abacusTheme;};},[darkMode]);
 function toggleTheme(){themeTouched.current=true;const next=!darkMode;setDarkMode(next);saveSetting('appearance','theme',next?'dark':'light').catch(()=>{});}
 const [page,setPage]=useState('overview');
 const [platformTab,setPlatformTab]=useState('institutions');
 const [platformUserScope,setPlatformUserScope]=useState('all');
 const [settingsTab,setSettingsTab]=useState('sign');
 const [platformRefresh,setPlatformRefresh]=useState(0);
 // Navigation should reset only the content position, never the sidebar's independently scrolled menu.
 const workspaceRef=useRef(null);
 function navigateSection(nextPage){
  setPage(allowed(nextPage)?nextPage:'overview');
  if(typeof window!=='undefined')window.scrollTo(0,0);
  if(workspaceRef.current)workspaceRef.current.scrollTop=0;
 }
 useEffect(()=>{
  window.scrollTo(0,0);
  if(workspaceRef.current)workspaceRef.current.scrollTop=0;
 },[page]);
 const [coreSystem,setCoreSystem]=useState('xp2');
 const [eftResult,setEftResult]=useState(null);
 const [atmResult,setAtmResult]=useState(null);
 const [achResult,setAchResult]=useState(null);
 const [cardResult,setCardResult]=useState(null);
 const [participationResult,setParticipationResult]=useState(null);
 const [mortgageResult,setMortgageResult]=useState(null);
 const [consolidatedPdfStatus,setConsolidatedPdfStatus]=useState('');
 const [savedPdf,setSavedPdf]=useState(null);
 const [pdfPreview,setPdfPreview]=useState(null);
 const lastSavedConsolidatedRef=useRef(null);
 const [unmapped,setUnmapped]=useState([]);
 const [draftResult,setDraftResult]=useState(null);
 const [master,setMaster]=useState(()=>getCoreMapping(coreSystem));
 const [folder,setFolder]=useState(null),[outputFolder,setOutputFolder]=useState(null),[outputFolderStatus,setOutputFolderStatus]=useState(''),[folderConnection,setFolderConnection]=useState('checking'),[jumpToFolder,setJumpToFolder]=useState(false),[candidates,setCandidates]=useState([]),[folderStatus,setFolderStatus]=useState(''),[datesConfirmed,setDatesConfirmed]=useState(false);
 const folderInput=useRef(null),importDialog=useRef(null);
 const [importModule,setImportModule]=useState(null);
 useEffect(()=>{if(importModule&&importDialog.current&&!importDialog.current.open)importDialog.current.showModal();},[importModule]);
 const [folderPreferenceStatus,setFolderPreferenceStatus]=useState('');
 const [sessionFolderName,setSessionFolderName]=useState('');
 const [backendFolderName,setBackendFolderName]=useState('');
 const [rawFiles,setFiles]=useState({}),[mode,setMode]=useState('real'),[sign,setSign]=useState('credit-negative');
 const [startupLoaded,setStartupLoaded]=useState(false),[startupRunPending,setStartupRunPending]=useState(false),[startupNotice,setStartupNotice]=useState('');
 const startupScanRef=useRef(null);
 const lastAutoGLInputs=useRef(null);
 const [review,setReview]=useState(null),[approved,setApproved]=useState(false),[mappingOK,setMappingOK]=useState(false);
 const [signSaving,setSignSaving]=useState(false),[signNotice,setSignNotice]=useState('');
 const [result,setResult]=useState(null),[activity,setActivity]=useState([]),[notes,setNotes]=useState({}),[busy,setBusy]=useState(false),[progress,setProgress]=useState(''),[error,setError]=useState('');
 const [settingsReload,setSettingsReload]=useState(0);
 const [settingsReadyFlag,setSettingsReady]=useState(false),[settingsLoadedScope,setSettingsLoadedScope]=useState(null),[settingsStatus,setSettingsStatus]=useState('');
 const [aiEnabled,setAiEnabled]=useState(false),[aiSaving,setAiSaving]=useState(false);
 const [aiNotice,setAiNotice]=useState('');
 const [aiIntegration,setAiIntegration]=useState({provider:'local-rules',baseUrl:'',model:'',authMethod:'oauth-sso'}),[aiIntegrationSaving,setAiIntegrationSaving]=useState(false),[aiIntegrationNotice,setAiIntegrationNotice]=useState(''),[aiIntegrationVersion,setAiIntegrationVersion]=useState(0),[aiPlatformReady,setAiPlatformReady]=useState(false);
 const [unions,setUnions]=useState([{id:'local-demo',name:'Demo Credit Union'}]),[activeCU,setActiveCU]=useState('local-demo'),[serverVersion,setServerVersion]=useState(null),[cuName,setCUName]=useState('Demo Credit Union'),[nameSaving,setNameSaving]=useState(false);
 const [savedCUName,setSavedCUName]=useState('');
 const [processedConfig,setProcessedConfig]=useState({scope:null,handle:null,revision:0}),[processedStatus,setProcessedStatus]=useState('');
 const [sourceDates,setSourceDates]=useState(DEFAULT_SOURCE_DATES),[processingDate,setProcessingDate]=useState(()=>latestBusinessDay(localDate()));
 const folderScope=account.role==='guest'?`local-browser:${activeCU}`:`user:${account.id}:${activeCU}`;
 const settingsReady=settingsReadyFlag&&settingsLoadedScope===folderScope;
 const processedReady=processedConfig.scope===folderScope,processedFolder=processedReady?processedConfig.handle:null;
 const dateScanKey=JSON.stringify([folderScope,processingDate,sourceDates,processedConfig.revision]);
 const dateScanRef=useRef(dateScanKey);dateScanRef.current=dateScanKey;
 const dateEligible=name=>eligibleSourceName(name,coreSystem,processingDate,sourceDates);
 const processedEligible=name=>eligibleProcessedName(name,coreSystem,processingDate,sourceDates);
 const centralTenant=account.role!=='guest'&&isServerTenant(activeCU);
 const canAdminMapping=centralTenant&&unions.some(u=>u.id===activeCU&&u.active===true&&u.membership_role==='admin');
 const [moduleConfig,setModuleConfig]=useState({scope:null,enabled:[]});
 const [moduleSaving,setModuleSaving]=useState(false),[moduleNotice,setModuleNotice]=useState('');
 const modulesReady=moduleConfig.scope===folderScope;
 const enabledModules=modulesReady?moduleConfig.enabled:[];
 const files=React.useMemo(()=>filterModuleFiles(rawFiles,enabledModules),[rawFiles,moduleConfig,folderScope]);
 const [customConfig,setCustomConfig]=useState({scope:null,modules:[]});
 const [customResults,setCustomResults]=useState({});
 const customModules=customConfig.scope===folderScope?customConfig.modules:[];
 const publishedModules=availableCustomModules(customModules,coreSystem);
 const customModule=publishedModules.find(m=>m.id===page);
 const customRun=m=>{
  const run=customResults[folderScope]?.[m.id];
  return run?.version===m.published.version?run:null;
 };
 const allowed=id=>moduleAllowed(id,enabledModules)||publishedModules.some(m=>m.id===id);
 const moduleKey=enabledModules.join(',');
 async function saveModules(next){
  if(account.isPlatformOwner!==true||!centralTenant||!modulesReady||moduleSaving||busy)return;
  const scope=folderScope;
  setModuleSaving(true);setModuleNotice('Saving module configuration…');
  try{await persistPreference('enabled-modules',next);setModuleConfig(prev=>prev.scope===scope?{scope,enabled:next}:prev);setModuleNotice('Module configuration saved for '+cuName+'.');}
  catch(e){setModuleNotice('Module configuration NOT saved: '+e.message);}
  finally{setModuleSaving(false);}
 }
 useEffect(()=>{setModuleNotice('');},[folderScope]);
 useEffect(()=>{
  if(!modulesReady)return;
  startupScanRef.current=null;lastAutoGLInputs.current=null;
  setFiles(p=>filterModuleFiles(p,enabledModules));setSavedPdf(null);setPdfPreview(null);
  setResult(null);setDraftResult(null);setEftResult(null);setAtmResult(null);setAchResult(null);setCardResult(null);setParticipationResult(null);setMortgageResult(null);
  setReview(null);setApproved(false);setUnmapped([]);setStartupRunPending(true);
  if(!allowed(page))setPage('overview');
 },[folderScope,moduleKey,modulesReady]);
 const [tenantVersions,setTenantVersions]=useState({});
 const [mappingVersion,setMappingVersion]=useState(0);
 const [historicalRuns,setHistoricalRuns]=useState([]);
 const [historyStatus,setHistoryStatus]=useState('');
 async function loadTenants(){
  if(account.role==='guest')return;
  const response=await tenantAPI('tenants');
  setUnions(response.tenants);
  setActiveCU(old=>response.tenants.some(x=>x.id===old)?old:response.tenants[0]?.id||'local-demo');
 }
 useEffect(()=>{if(account.role!=='guest')loadTenants().catch(e=>setSettingsStatus('Cannot load credit unions: '+e.message));},[account.id,account.role]);
 useEffect(()=>{if(!centralTenant){setHistoricalRuns([]);setHistoryStatus('');return;}
  let active=true;tenantAPI('runs',{tenantId:activeCU}).then(x=>{if(active)setHistoricalRuns(x.runs);}).catch(e=>{if(active)setHistoryStatus('History unavailable: '+e.message);});return()=>{active=false;};},[activeCU,centralTenant]);
 async function changeAiEnabled(enabled){
  if(aiSaving)return;
  if(!settingsReady){setAiNotice('Credit union settings are still loading. Please retry once loading completes.');return;}
  const previous=aiEnabled;
  setAiEnabled(enabled);
  setAiSaving(true);
  setAiNotice('Saving '+(enabled?'enabled':'disabled')+' setting for this credit union…');
  try{
   await persistPreference('ai-enabled',enabled);
   setAiNotice((enabled?'Enabled':'Disabled')+' and saved for this credit union. The assistant provides local ATM rules-based analysis; no external AI is connected.');
   setSettingsStatus('AI assistant preference saved.');
  }catch(e){
   setAiEnabled(previous);
   const error='AI setting could not be saved: '+e.message+'. The switch was restored to '+(previous?'On':'Off')+'.';
   setAiNotice(error);
   setSettingsStatus(error);
  }finally{setAiSaving(false);}
 }
 useEffect(()=>{if(account.isPlatformOwner!==true)return;let active=true;setAiPlatformReady(false);
  tenantAPI('platform-settings').then(data=>{if(!active)return;setAiIntegration({provider:'local-rules',baseUrl:'',model:'',authMethod:'oauth-sso',...(data.setting||{})});setAiIntegrationVersion(data.version);setAiPlatformReady(true);}).catch(e=>{if(active)setAiIntegrationNotice('Unable to load platform AI settings: '+e.message);});
  return()=>{active=false;};
 },[account.id,account.role]);
 async function saveAiIntegration(){
  if(aiIntegrationSaving||!aiPlatformReady||account.isPlatformOwner!==true)return;
  const isLocal=aiIntegration.provider==='local-rules';
  const baseUrl=isLocal?'':aiIntegration.baseUrl.trim();
  if(baseUrl){try{const url=new URL(baseUrl);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error();}catch{setAiIntegrationNotice('Enter a valid HTTPS API base URL without credentials, query parameters or fragments.');return;}}
  const next={provider:aiIntegration.provider,baseUrl,model:isLocal?'':aiIntegration.model.trim(),authMethod:isLocal?'oauth-sso':aiIntegration.authMethod};
  setAiIntegrationSaving(true);setAiIntegrationNotice('Saving AI integration settings…');
  try{const saved=await tenantAPI('save-platform-settings',{body:{value:next,version:aiIntegrationVersion}});setAiIntegrationVersion(saved.version);setAiIntegration(next);setAiIntegrationNotice('Platform-wide AI integration configuration saved. No external AI connection is active.');}
  catch(e){setAiIntegrationNotice('Unable to save AI integration settings: '+e.message);}
  finally{setAiIntegrationSaving(false);}
 }
 async function persistPreference(key,value){
  if(!centralTenant){if(account.role!=='guest')throw Error('Select a registered credit union first. Demo requires a registered tenant assignment.');await saveSetting(folderScope,key,value);return;}
  const version=tenantVersions[key]??0;
  const response=await tenantAPI('set-setting',{tenantId:activeCU,body:{key,value,version}});
  setTenantVersions(prev=>({...prev,[key]:response.version}));
 }

 useEffect(()=>{setSignNotice('');},[activeCU]);
 useEffect(()=>{let active=true;setSettingsReady(false);setAiEnabled(false);setAiNotice('');setBackendFolderName('');
  (async()=>{
   try {
    if(centralTenant){
      setSettingsReady(false);
      const response=await tenantAPI('settings',{tenantId:activeCU});
      if(!active)return;
      const selected=Object.fromEntries(response.settings.map(v=>[v.setting_key,v.setting_value]));
      setCustomConfig({scope:folderScope,modules:selected['custom-modules']||[]});
      const dates=validateSourceDates(selected['source-dates']||DEFAULT_SOURCE_DATES);setSourceDates(dates);setProcessingDate(latestBusinessDay(localDate(),dates.holidays));
      setTenantVersions(Object.fromEntries(response.settings.map(v=>[v.setting_key,Number(v.version)])));
      const system=getCoreSystem(selected['core-system']||'xp2');
      setCoreSystem(system);
      setAiEnabled(selected['ai-enabled']===true);setModuleConfig({scope:folderScope,enabled:resolveModules(selected['enabled-modules'])});

      setBackendFolderName(typeof selected['folder-name']==='string'?selected['folder-name']:'');
      const savedMapping=await tenantAPI('mapping',{tenantId:activeCU,coreSystem:system});
      if(!active)return;
      setMaster(savedMapping.mapping||getCoreMapping(system));
      setMappingVersion(savedMapping.version);
      setSign(Object.hasOwn(GL_SIGN_CONVENTIONS,selected['sign-convention'])?selected['sign-convention']:'credit-negative');
      setSettingsStatus('Central credit union settings loaded.');
    }else{
      let selected=await getSetting(folderScope,'core-system');
      if(!selected){try{selected=localStorage.getItem('abacus-core-system');}catch{}if(selected)await saveSetting(folderScope,'core-system',getCoreSystem(selected));try{localStorage.removeItem('abacus-core-system');}catch{}}
      if(active){const system=getCoreSystem(selected||'xp2');setCoreSystem(system);setMaster(getCoreMapping(system));}
      const savedDates=validateSourceDates(await getSetting(folderScope,'source-dates')||DEFAULT_SOURCE_DATES);
      if(active){setSourceDates(savedDates);setProcessingDate(latestBusinessDay(localDate(),savedDates.holidays));}
      const savedAI=await getSetting(folderScope,'ai-enabled');
      if(active){setAiEnabled(savedAI===true);setModuleConfig({scope:folderScope,enabled:account.role==='guest'?defaultModules():[]});}

      const convention=await getSetting(folderScope,'sign-convention');
      if(active)setSign(Object.hasOwn(GL_SIGN_CONVENTIONS,convention)?convention:'credit-negative');
    }
    if(active){setSettingsLoadedScope(folderScope);setSettingsReady(true);}
   }catch(e){if(active){setSettingsStatus('Unable to load settings: '+e.message);setSettingsReady(false);}}
  })();
  return()=>{active=false;};
 },[folderScope,centralTenant,activeCU,settingsReload]);
 useEffect(()=>{
  let active=true;
  setFolder(null);setFolderConnection('checking');setFolderPreferenceStatus('');setFolderStatus('');
  if(!activeCU){setFolderConnection('missing');return()=>{active=false;};}
  (async()=>{
    try{
      const handle=await recallFolder(folderScope);
      if(!active)return;
      if(!handle||handle.kind!=='directory'){setFolderConnection('missing');return;}
      setFolder(handle);
      const permission=typeof handle.queryPermission==='function'?await handle.queryPermission({mode:'read'}):'prompt';
      if(!active)return;
      setFolderConnection(permission==='granted'?'ready':'reconnect');
      setFolderPreferenceStatus(permission==='granted'?'Saved folder connected for this browser and credit union.':'Saved folder needs browser permission again. Click Check folder in Settings.');
    }catch(e){if(active){setFolderConnection('missing');setFolderPreferenceStatus('Folder connection unavailable: '+e.message);}}
  })();
  return()=>{active=false;};
 },[folderScope]);
 useEffect(()=>{let active=true;setProcessedStatus('');
  getSetting(folderScope,'processed-folder').then(handle=>{
   if(active)setProcessedConfig(prev=>({scope:folderScope,handle:handle?.kind==='directory'?handle:null,revision:prev.revision+1}));
  }).catch(e=>{if(active){setProcessedConfig(prev=>({scope:folderScope,handle:null,revision:prev.revision+1}));setProcessedStatus('Processed folder settings unavailable: '+e.message);}});
  return()=>{active=false;};
 },[folderScope]);
 async function readProcessedFiles(input,isCancelled){
  if(!processedFolder||!sourceDates.enabled||!Object.values(sourceDates.roles).includes('previous'))return [];
  try{
   await assertDistinctDirectory(processedFolder,input,outputFolder);
   if(isCancelled())return [];
   if(typeof processedFolder.queryPermission!=='function'||await processedFolder.queryPermission({mode:'read'})!=='granted'){
    if(isCancelled())return [];
    throw Error('Processed folder needs permission. Select it again to read prior-business-day reports.');
   }
   const entries=await scanInputTree(processedFolder,isCancelled,processedEligible);
   if(!isCancelled())setProcessedStatus(entries.length+' prior-business-day report(s) found in Processed. Source files remain untouched.');
   return entries;
  }catch(e){if(isCancelled())return [];setProcessedStatus('Processed folder scan stopped: '+e.message);throw e;}
 }
 // Startup recovery never prompts for folder permissions: browser access must already be granted.
 useEffect(()=>{
  if(!modulesReady||!settingsReady||!processedReady||folderConnection!=='ready'||!folder||coreSystem!=='xp2'||!activeCU)return;
  if(startupScanRef.current?.scope===folderScope&&startupScanRef.current?.folder===folder&&startupScanRef.current?.dateScanKey===dateScanKey)return;
  let cancelled=false;
  setStartupNotice('Checking saved input folder and available reconciliation reports…');
  (async()=>{
   try{
    if(typeof folder.queryPermission==='function'&&await folder.queryPermission({mode:'read'})!=='granted'){
     if(!cancelled)setStartupNotice('Input folder permission needs renewal. Reconnect it in Settings → Folder Configuration.');
     return;
    }
    const list=await scanInputTree(folder,()=>cancelled,dateEligible);
    list.push(...await readProcessedFiles(folder,()=>cancelled));
    if(cancelled)return;
    if(list.length>200)throw Error('More than 200 matching files across Input and Processed; no partial import was staged.');
    const found=classifyCoreFiles(list,coreSystem).filter(c=>!c.role||roleAllowed(c.role,enabledModules));
    setCandidates(found);
    const {files:selected,duplicates:duplicateRoles,ignored}=selectUniqueSourceFiles(found);
    if(cancelled)return;
    setFiles(selected);
    setReview(null);setApproved(false);setResult(null);setDraftResult(null);setEftResult(null);setAtmResult(null);setAchResult(null);setCardResult(null);setParticipationResult(null);setMortgageResult(null);
    setStartupLoaded(true);
    const count=Object.keys(selected).length;
    const duplicates=duplicateRoles.size?' Duplicated report types skipped: '+[...duplicateRoles].join(', ')+'.':'';
    const cardMissing=['card_balances','card_transactions','card_settlement','card_gl'].filter(role=>!selected[role]);
    const cardNotice=!allowed('credit-cards')?'':cardMissing.length?' Credit card files missing or duplicated: '+cardMissing.join(', ')+'.':' All four credit card reports loaded.';
    const skippedFixtures=ignored.length?' Optional ATM test variant ignored: '+ignored.join(', ')+'.':'';
    setStartupNotice(count?count+' report(s) loaded from the saved folder. Balancing runs automatically for modules with complete source sets.'+duplicates+skippedFixtures+cardNotice:'No unambiguous supported source files found in the saved folder.'+duplicates+cardNotice);
    startupScanRef.current={scope:folderScope,folder,dateScanKey};
    setStartupRunPending(true);
   }catch(e){
    if(!cancelled){setStartupNotice('Automatic folder import stopped: '+e.message);setStartupLoaded(false);}
   }
  })();
  return()=>{cancelled=true;};
 },[activeCU,folderScope,settingsReady,folderConnection,folder,coreSystem,moduleKey,modulesReady,dateScanKey,processedReady,outputFolder]);
 useEffect(()=>{let active=true;setOutputFolder(null);setOutputFolderStatus('');getSetting(folderScope,'output-folder').then(async handle=>{if(!active||!handle||handle.kind!=='directory')return;setOutputFolder(handle);const permission=typeof handle.queryPermission==='function'?await handle.queryPermission({mode:'readwrite'}):'prompt';if(active&&permission!=='granted')setOutputFolderStatus('Output folder saved; browser write permission may need renewal.');}).catch(e=>{if(active)setOutputFolderStatus('Output folder settings unavailable: '+e.message);});return()=>{active=false;};},[folderScope]);
 useEffect(()=>{
  let active=true;
  const snapshot={files,enabledModules,result:allowed('shares-loans')?result:null,draftResult:allowed('drafts')?draftResult:null,eftResult:allowed('eft')?eftResult:null,atmResult:allowed('atm')?atmResult:null,achResult:allowed('ach')?achResult:null,cardResult:allowed('credit-cards')&&!cardResult?.synthetic?cardResult:null,participationResult:allowed('loan-participations')?participationResult:null,mortgageResult:allowed('mortgage-servicing')?mortgageResult:null};
  if(!modulesReady||!isConsolidatedReady(snapshot)||busy||!activeCU||!settingsReady||
     (achResult?.tenantId&&achResult.tenantId!==activeCU)||(cardResult?.tenantId&&cardResult.tenantId!==activeCU)||(participationResult?.tenantId&&participationResult.tenantId!==activeCU)||(mortgageResult?.tenantId&&mortgageResult.tenantId!==activeCU)){
   if(!result&&!draftResult&&!eftResult&&!atmResult&&!achResult)setConsolidatedPdfStatus('');
   return()=>{active=false;};
  }
  const signature=[activeCU,moduleKey,coreSystem,sign,files,result,draftResult,eftResult,atmResult,achResult,cardResult,participationResult,mortgageResult,outputFolder];
  if(lastSavedConsolidatedRef.current?.every((part,i)=>part===signature[i]))return()=>{active=false;};
  if(!outputFolder){setSavedPdf(null);setConsolidatedPdfStatus('Balancing finished, but PDF not saved: choose an output folder in Settings.');return()=>{active=false;};}
  setSavedPdf(null);
  setConsolidatedPdfStatus('Saving consolidated balancing PDF to the output folder…');
  (async()=>{
   try{
    const filename=await saveConsolidatedPdf(outputFolder,{
     ...snapshot,creditUnion:unions.find(u=>u.id===activeCU)?.name||cuName,
     coreSystem,generatedAt:new Date()
    });
    if(!active)return;
    lastSavedConsolidatedRef.current=signature;
    setSavedPdf({filename,folderName:outputFolder.name,tenantId:activeCU});
    setConsolidatedPdfStatus('');
   }catch(e){if(active){setSavedPdf(null);setConsolidatedPdfStatus('Balancing finished, but PDF NOT saved: '+e.message);}}
  })();
  return()=>{active=false;};
 },[moduleKey,modulesReady,files,result,draftResult,eftResult,atmResult,achResult,cardResult,participationResult,mortgageResult,outputFolder,activeCU,coreSystem,sign,settingsReady,busy]);
 useEffect(()=>{forgetLegacyMapping().catch(()=>{});},[]);
 useEffect(()=>{if(page!=='settings'||!jumpToFolder)return;setSettingsTab('folders');setJumpToFolder(false);},[page,jumpToFolder]);
 useEffect(()=>{setSavedPdf(null);setPdfPreview(null);lastAutoGLInputs.current=null;setStartupLoaded(false);setStartupRunPending(false);setStartupNotice('');setResult(null);setDraftResult(null);setEftResult(null);setAtmResult(null);setAchResult(null);setCardResult(null);setParticipationResult(null);setMortgageResult(null);setFiles({});setReview(null);setApproved(false);setMappingOK(false);setMaster(getCoreMapping(coreSystem));},[activeCU]);
 async function changeCoreSystem(value){
  const selected=getCoreSystem(value);
  if((selected===coreSystem&&(!centralTenant||tenantVersions['core-system']))||busy||lock.current||!settingsReady)return;
  if(Object.values(files).some(Boolean)||result||draftResult||eftResult||atmResult){if(!confirm('Switching core systems clears all loaded files and reconciliation results for this session. Continue?'))return;}
  setBusy(true);
  try{await persistPreference('core-system',selected);}catch(e){setSettingsStatus('Settings save failed: '+e.message);return;}finally{setBusy(false);}
  setSettingsReady(false);setCoreSystem(selected);setMappingVersion(0);setSettingsReload(v=>v+1);
  setMaster(getCoreMapping(selected));setFiles({});setResult(null);setDraftResult(null);setEftResult(null);setAtmResult(null);setAchResult(null);setCardResult(null);setParticipationResult(null);setMortgageResult(null);setReview(null);setApproved(false);setMappingOK(false);setNotes({});setUnmapped([]);setError('');setActivity([]);setCandidates([]);setDatesConfirmed(false);setReportView('summary');
 }
 function recordAction(action,outcome){setActivity(prev=>[{id:crypto.randomUUID(),timestamp:new Date().toISOString(),mode:'local',issues:outcome==='exception'?1:0,checks:0,action},...prev]);}
 const [modal,setModal]=useState(null),[expanded,setExpanded]=useState({}),[search,setSearch]=useState('');
 const [reportView,setReportView]=useState('summary');
 useEffect(()=>{setUnmapped([]);},[files,master,page]);
 const lock=useRef(false),reviewDialog=useRef(null);
 useEffect(()=>{try{for(const storage of [localStorage,sessionStorage])for(const k of Object.keys(storage))if(k.startsWith('abacus-file-')||k.startsWith('var-note-'))storage.removeItem(k);}catch{}},[]);
 useEffect(()=>{if(modal)reviewDialog.current?.showModal();},[modal]);
 useEffect(()=>{setError('');},[page,approved,mappingOK]);
 function changeFile(key,file){if(lock.current||!modulesReady||!roleAllowed(key,enabledModules))return;setError('');if(file&&key==='gl'&&['eftgl','draftgl'].includes(suggestRole(file.name))){setError('Wrong GL file selected: '+file.name+'. For Shares, Loans and Cash use GL_Trial_Balance_20261120.txt (or the consolidated trial balance); EFT_GL_Detail belongs under EFT, and ShareDrafts_GL_Detail belongs under Share Drafts.');return;}if(file){const ext=file.name.split('.').pop().toLowerCase();if(!file.size||file.size>10*1024*1024||!(key==='gl'?['pdf','txt']:key==='account'||key.startsWith('atm_')||key.startsWith('ach_')||key.startsWith('card_')||key.startsWith('participation_')||key.startsWith('mortgage_')?['csv']:['draftgl','eftgl'].includes(key)?['pdf']:['txt']).includes(ext)){setError('Choose a nonempty supported file under 10 MB.');return;}}setFiles(p=>({...p,[key]:file||null}));if(key.startsWith('eft'))setEftResult(null);if(key.startsWith('atm_'))setAtmResult(null);if(key.startsWith('ach_'))setAchResult(null);if(key.startsWith('card_'))setCardResult(null);if(key.startsWith('participation_'))setParticipationResult(null);if(key.startsWith('mortgage_'))setMortgageResult(null);if(['gl','sdps','sdre','sdrt','draftgl'].includes(key))setDraftResult(null);if(key==='gl'){setReview(null);setApproved(false);}if(['gl','svst','lnst','cobd'].includes(key)){setResult(previous=>{if(!previous||key==='gl')return null;const affected=key==='svst'?['shares','certs']:key==='lnst'?['loans']:['cash'];const sections=previous.sections.filter(s=>!affected.includes(s.id));return sections.length?{...previous,sections}:null;});setNotes({});}}
 async function setConvention(value){
  if(signSaving||!settingsReady||!Object.hasOwn(GL_SIGN_CONVENTIONS,value)||(value===sign&&(!centralTenant||tenantVersions['sign-convention'])))return;
  const previous=sign;
  setSignSaving(true);setSignNotice('Saving GL sign convention for this credit union…');
  try{
   await persistPreference('sign-convention',value);
   setSign(value);setApproved(false);
   setSignNotice('GL sign convention saved: '+GL_SIGN_CONVENTIONS[value]+'.');
   setSettingsStatus('GL convention saved. Balancing will refresh on Overview using the new convention.');setStartupRunPending(true);
  }catch(e){
   const message=e?.message||'Unknown error';
   const reason=message.includes('Credit union administrator required')?'Only an assigned credit union administrator can change this shared setting. Ask a credit union administrator to save it, or update your institution role.':message;
   setSign(previous);
   setSignNotice('GL Balance Sign Swap was NOT saved: '+reason);
   setSettingsStatus('GL Balance Sign Swap was not saved. The previous selection is still active.');
  }finally{setSignSaving(false);}
 }
 async function reviewGL(){if(!files.gl){setError('Select a GL PDF or TXT file first.');return;}if(/(?:^|[^a-z])svst(?:[^a-z]|$)/i.test(files.gl.name)){setError('SVST is a share report, not a GL trial balance. Load it under Shares (SVST), and choose a separate GL Trial Balance file under GL.');return;}if(lock.current)return;lock.current=true;setBusy(true);setError('');setApproved(false);try{
 const data=await extractGL(files.gl,{onProgress:(n,total)=>setProgress(`Extracting PDF page ${n} of ${total}`),requestPassword:async retry=>prompt(retry?'Incorrect password. Try again:':'Enter PDF password (used only for this session):')});
 setReview({...data,file:files.gl});setModal('review');
 }catch(e){setReview(null);setError(e.message);}finally{setBusy(false);lock.current=false;setProgress('');}}
 async function run(){if(lock.current||!modulesReady||!allowed('shares-loans'))return;if(coreSystem!=='xp2'){setError(CORE_SYSTEMS[coreSystem].label+' balancing is not validated. Configure its file adapter and rules before running reconciliation.');return;}if(!settingsReady){setError('Local settings are loading.');return;}setError('');setUnmapped([]);const runRoles=loadedRunRoles(page,files);if(runRoles.length===1){setError('Load at least one supporting file: Shares, Loans or Cash for this workspace.');return;}if(mode==='real'){const missing=[];if(!files.gl)missing.push('Load the shared GL file beneath this workspace.');if(missing.length){setError('Before running: '+missing.join(' '));return;}}if(mode==='demo'&&Object.values(files).some(Boolean)){setError('Clear selected files before starting a synthetic demo.');return;}
 lock.current=true;setBusy(true);setNotes({});setProgress('Validating and reconciling source files');
 try{let sections,meta=null;let runReview=review;let missingLinks=[];
 if(mode==='real'&&(!runReview||runReview.file!==files.gl||!approved)){
   if(/(?:^|[^a-z])svst(?:[^a-z]|$)/i.test(files.gl.name))throw Error('SVST is a share report, not a GL trial balance. Select the correct GL file.');
   setProgress('Extracting and validating GL balances');
   const extracted=await extractGL(files.gl,{onProgress:(n,total)=>setProgress(`Extracting GL PDF page ${n} of ${total}`),requestPassword:async retry=>prompt(retry?'Incorrect password. Try again:':'Enter PDF password (used only for this session):')});
   if(!extracted.records?.length||!extracted.accountCount)throw Error('No valid GL account balances found. Check that the correct GL trial balance report was selected.');
   if(extracted.records.some(r=>!r.account||!Number.isFinite(r.cents)))throw Error('GL extraction contained invalid account records or balances. Check the source report.');
   runReview={...extracted,file:files.gl};setReview(runReview);setApproved(true);
 }
 if(mode==='demo')sections=structuredClone(DEMO_SECTIONS);else{
 const [sv,ln,cb]=await Promise.all([runRoles.includes('svst')?files.svst.text():'',runRoles.includes('lnst')?files.lnst.text():'',runRoles.includes('cobd')?files.cobd.text():'']);const shares=parseCoreCodes(sv,'shares'),loans=parseCoreCodes(ln,'loans'),cash=parseCOBD(cb);
 if((runRoles.includes('svst')&&!Object.keys(shares).length)||(runRoles.includes('lnst')&&!Object.keys(loans).length)||(runRoles.includes('cobd')&&!cash.branches.length))throw Error('A source export contains no recognized records. Check the report format.');
 missingLinks=Object.entries({SVST:shares,LNST:loans,COBD:Object.fromEntries(cash.branches.map(b=>['TOTALS FOR BRANCH NBR '+Number(b.num),b.cents]))}).flatMap(([source,balances])=>Object.entries(balances).filter(([code,cents])=>cents!==0&&!master.entries.some(e=>e.source===source&&e.code===code)).map(([code,cents])=>({source,code,cents})));setUnmapped(missingLinks); // Report unmapped balances separately without blocking mapped-account reconciliation.
 sections=buildMappedSections((runRoles.includes('svst')?normalizeSVSTAccountTypes(master.entries,sv):master.entries).filter(e=>runRoles.includes(e.source==='SVST'?'svst':e.source==='LNST'?'lnst':'cobd')),normalizeGLCents(runReview,sign),shares,loans,cash,page,{glInCents:true});
 const hashes=await Promise.all(Object.entries(files).filter(([role,f])=>f&&runRoles.includes(role)).map(async([role,f])=>({role,size:f.size,sha256:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('')})));
 meta={parser:runReview.parser,pageCount:runReview.pageCount,accountCount:runReview.accountCount,records:runReview.records,signConvention:sign,files:hashes,mapping:{name:master.name,version:master.version,entries:master.entries}};
 }
 sections=sections.map(s=>({...s,rows:s.rows.map(r=>({...r,executed:true}))}));const rows=sections.flatMap(s=>s.rows).filter(r=>!r.branchOnly);const issues=rows.filter(r=>!r.ok).length;const run={id:crypto.randomUUID(),timestamp:new Date().toISOString(),workspace:page,mode,sections,meta,checks:rows.length,issues,unmapped:missingLinks};setResult(previous=>({...run,sections:[...(previous?.sections||[]).filter(s=>!sections.some(next=>next.id===s.id)),...sections]}));setActivity(p=>[run,...p]);setExpanded({});
  if(centralTenant){
   try{
    const fingerprints=(run.meta?.files||[]).map(x=>({role:x.role,sha256:x.sha256}));
    await tenantAPI('save-run',{tenantId:activeCU,body:{run:{id:run.id,workspace:run.workspace,mode:run.mode,status:missingLinks.length?'partial':issues?'exceptions':'balanced',checkCount:run.checks,issueCount:issues,unmappedCount:missingLinks.length,sourceCount:fingerprints.length,sourceHashes:fingerprints,ruleVersion:run.meta?.mapping?.version||null}}});
    setHistoryStatus('Balancing summary saved to credit union history.');
    const history=await tenantAPI('runs',{tenantId:activeCU});setHistoricalRuns(history.runs);
   }catch(e){setHistoryStatus('Balancing finished locally, but history was not saved: '+e.message);}
  }
  await recordAction('balancing_run',issues?'exception':'completed');
 }catch(e){setResult(null);setUnmapped([]);setError(e.message);}finally{setBusy(false);lock.current=false;setProgress('');}}
 useEffect(()=>{
  if(!modulesReady||!allowed('shares-loans')||!settingsReady||coreSystem!=='xp2'||page!=='overview'||mode!=='real')return;
  if(!files.gl||!(files.svst||files.lnst||files.cobd)){if(startupRunPending)setStartupRunPending(false);return;}
  if(lock.current||busy)return;
  const signature=[activeCU,sign,files.gl,files.svst,files.lnst,files.cobd];
  if(lastAutoGLInputs.current?.every((item,i)=>item===signature[i])){
   if(startupRunPending)setStartupRunPending(false);
   return;
  }
  lastAutoGLInputs.current=signature;
  if(startupRunPending)setStartupRunPending(false);
  run();
 },[startupRunPending,settingsReady,coreSystem,page,files,sign,activeCU,mode,busy]);
 function clear(){if(lock.current||!confirm('Clear all session files, results, notes and activity? Downloaded copies remain on your device.'))return;setFiles({});setCardResult(null);setParticipationResult(null);setMortgageResult(null);setDraftResult(null);setReview(null);setApproved(false);setResult(null);setNotes({});setActivity([]);setError('');setMappingOK(false);setModal(null);setFolder(null);setFolderConnection('missing');setCandidates([]);setFolderStatus('');setDatesConfirmed(false);}
 function exportEvidence(){if(!result)return;recordAction('evidence_export','completed');if(confirm('This export contains financial balances and notes. Save only in an approved location.'))download('abacus-run-evidence.json',JSON.stringify({build:'ABACUS React 0.3.0',warning:'Unsigned session evidence; not an immutable audit ledger or verified user identity.',run:result,notes},null,2),'application/json');}

 function resetDateFiles(){startupScanRef.current=null;lastAutoGLInputs.current=null;setCandidates([]);setFiles({});setReview(null);setApproved(false);setResult(null);setDraftResult(null);setEftResult(null);setAtmResult(null);setAchResult(null);setCardResult(null);setParticipationResult(null);setMortgageResult(null);setUnmapped([]);setSavedPdf(null);setPdfPreview(null);setNotes({});setDatesConfirmed(false);setStartupNotice('');setStartupRunPending(false);}
 function changeProcessingDate(next){if(busy||lock.current)return;resetDateFiles();setProcessingDate(next);setFolderStatus('Business date changed; rescan required.');}
 async function saveSourceDates(next){if(busy||lock.current)throw Error('Wait for the current reconciliation to finish.');const scope=folderScope;await persistPreference('source-dates',next);if(JSON.parse(dateScanRef.current)[0]!==scope)return;resetDateFiles();setSourceDates(next);setProcessingDate(latestBusinessDay(localDate(),next.holidays));setFolderStatus('Source date configuration changed; rescan required.');}
 function stageFiles(list){if(!modulesReady||!settingsReady)return;
  list=selectDateCandidates(list,coreSystem,processingDate,sourceDates);
  if(list.length>200){setFolderStatus('More than 200 files detected. Narrow the export folder before scanning; no partial import was staged.');setCandidates([]);return;}
  const found=classifyCoreFiles(list,coreSystem).filter(c=>!c.role||roleAllowed(c.role,enabledModules));
  setCandidates(found);setDatesConfirmed(false);
  if(!coreIngestion(coreSystem).adapter){
   setFolderStatus('Found '+found.length+' files. '+CORE_SYSTEMS[coreSystem].label+' source definitions are not verified; no automatic role assignment or reconciliation is permitted.');
   return;
  }
  const {files:selected,duplicates,ignored}=selectUniqueSourceFiles(found);
  setFiles(selected);setReview(null);setApproved(false);setResult(null);setDraftResult(null);setEftResult(null);setAtmResult(null);
  setCardResult(null);setParticipationResult(null);setMortgageResult(null);setStartupLoaded(true);setStartupRunPending(true);
  const loaded=Object.keys(selected).length;
  const eft=selected.eftday?' EFT Core Day Totals: '+selected.eftday.name+'.':'';
  setFolderStatus((sourceDates.enabled?'Business date '+processingDate+'. ':'')+loaded+' of '+found.length+' recognized reports loaded automatically.'+eft+(duplicates.size?' Duplicate roles withheld: '+[...duplicates].join(', ')+'.':'')+(ignored.length?' Optional ATM variant ignored: '+ignored.join(', ')+'.':'')+' Verify dates and report contents before relying on results. Files are retained only for this browser session; reconnect the folder for future startups.');
 }
 async function chooseFolder(){startupScanRef.current=null;if(!window.showDirectoryPicker){setFolderPreferenceStatus('This browser uses a one-session folder picker. Select the folder to load its source files; reselect it after refreshing or signing in again. For remembered folder access use current Chrome or Edge on macOS.');folderInput.current?.click();return;}try{const handle=await window.showDirectoryPicker({mode:'read'});await assertDistinctDirectory(handle,processedFolder);setFolder(handle);setSessionFolderName('');setFolderConnection('ready');try{await rememberFolder(handle,folderScope);setFolderPreferenceStatus('Folder access saved on this browser and device.');}catch(error){setFolderPreferenceStatus('Folder connected for this session, but browser permission could not be remembered: '+error.message);}if(centralTenant){try{await persistPreference('folder-name',handle.name);setBackendFolderName(handle.name);setFolderPreferenceStatus('Folder name saved in credit union database; permission saved locally on this device.');}catch(e){setFolderPreferenceStatus(e.message?.includes('Credit union administrator required')?'Folder connected on this device. Saving its display name for the credit union requires a credit union administrator; scanning and local imports still work.':'Folder connected locally; the optional server folder name could not be saved: '+e.message);}}await checkFolder(handle);}catch(e){if(e.name!=='AbortError')setFolderStatus(e.message);}}
 async function chooseOutputFolder(){
  if(!window.showDirectoryPicker){setOutputFolderStatus('Persistent output folder selection requires a browser supporting directory access, such as current Chrome or Edge.');return;}
  try{
   const handle=await window.showDirectoryPicker({mode:'readwrite'});
   if(!handle||handle.kind!=='directory')return;
   await assertDistinctDirectory(handle,processedFolder);
   // Permission is requested by the browser and scoped to this user's device.
   setSavedPdf(null);setPdfPreview(null);setOutputFolder(handle);setOutputFolderStatus('Output folder selected. Consolidated balancing PDFs will be saved here when write permission is granted.');
   try{await saveSetting(folderScope,'output-folder',handle);}catch(e){setOutputFolderStatus('Output folder selected for this session, but could not be remembered: '+e.message);}
  }catch(e){if(e.name!=='AbortError')setOutputFolderStatus('Output folder selection failed: '+e.message);}
 }
 async function chooseProcessedFolder(){
  if(!window.showDirectoryPicker){setProcessedStatus('Processed folder access requires a browser supporting directory selection, such as current Chrome or Edge.');return;}
  const scope=folderScope;
  try{
   const handle=await window.showDirectoryPicker({mode:'read'});
   await assertDistinctDirectory(handle,folder,outputFolder);
   if(JSON.parse(dateScanRef.current)[0]!==scope)return;
   await saveSetting(scope,'processed-folder',handle);
   if(JSON.parse(dateScanRef.current)[0]!==scope)return;
   if(sourceDates.enabled)resetDateFiles();
   setProcessedConfig(prev=>({scope,handle,revision:prev.revision+1}));setProcessedStatus('Processed folder saved. Prior-day files can be read; automatic movement awaits approved daily-close workflow.');
  }catch(e){if(e.name!=='AbortError')setProcessedStatus('Processed folder selection failed: '+e.message);}
 }
 async function clearProcessedFolder(){
  const scope=folderScope;
  try{await deleteSetting(scope,'processed-folder');if(JSON.parse(dateScanRef.current)[0]!==scope)return;if(sourceDates.enabled)resetDateFiles();setProcessedConfig(prev=>({scope,handle:null,revision:prev.revision+1}));setProcessedStatus('Processed folder selection cleared. No files were deleted.');}
  catch(e){setProcessedStatus('Could not clear processed folder: '+e.message);}
 }
 async function clearOutputFolder(){
  try{await deleteSetting(folderScope,'output-folder');setOutputFolder(null);setSavedPdf(null);setPdfPreview(null);setOutputFolderStatus('Output folder selection cleared. No files were deleted.');}
  catch(e){setOutputFolderStatus('Could not clear saved output folder: '+e.message);}
 }
 async function clearInputFolder(){
  try{
   await forgetFolder(folderScope);
   setFolder(null);setSessionFolderName('');setFolderConnection('missing');setCandidates([]);setFiles({});setCardResult(null);setParticipationResult(null);setMortgageResult(null);setReview(null);setApproved(false);setResult(null);setDraftResult(null);setEftResult(null);setAtmResult(null);
   setFolderPreferenceStatus('Input folder selection cleared. No files were deleted.');setFolderStatus('');
   if(centralTenant){try{await persistPreference('folder-name','');setBackendFolderName('');}catch(e){setFolderPreferenceStatus('Input folder cleared locally, but the server folder label could not be cleared: '+e.message);}}
  }catch(e){setFolderPreferenceStatus('Could not clear input folder: '+e.message);}
 }
 async function checkFolder(handle=folder){
  if(!processedReady){setFolderStatus('Folder settings are still loading. Try scanning again.');return;}
  if(!handle){setFolderStatus('No persistent folder handle is available. Select the input folder again.');return;}
  try{
    if(handle.queryPermission&&await handle.queryPermission({mode:'read'})!=='granted'){
      if(!handle.requestPermission||await handle.requestPermission({mode:'read'})!=='granted'){
        setFolderConnection('reconnect');setFolderStatus('The browser did not grant access to the saved folder. Click Choose input folder to select it again. On macOS Safari, select the folder for this session; for saved access use Chrome or Edge.');return;
      }
    }
    setFolderConnection('ready');
    const scanKey=dateScanKey;
    if(sourceDates.enabled)resetDateFiles();
    const list=await scanInputTree(handle,()=>dateScanRef.current!==scanKey,dateEligible);
    list.push(...await readProcessedFiles(handle,()=>dateScanRef.current!==scanKey));
    if(dateScanRef.current!==scanKey)return;
    stageFiles(list);
  }catch(e){setCandidates([]);setFolderStatus((e?.name==='NotAllowedError'||e?.name==='SecurityError'?'Browser blocked folder access. Click Choose input folder and select it again. If you use Safari, folder access must be selected again each session. ':'Folder scan stopped: ')+e.message);}
 }
 function moduleImportRoles(id){return (id==='ach'?['ach_activity','ach_posting','ach_settlement','ach_gl']:sourceRoles[id]||[]).filter(role=>roleAllowed(role,enabledModules));}
 function importCandidates(moduleId=null){if(coreSystem!=='xp2'){setFolderStatus(CORE_SYSTEMS[coreSystem].label+' report adapters are not validated. Import is disabled until source specifications and parsers are approved.');return;}const allowed=moduleId?moduleImportRoles(moduleId):null;const chosen=candidates.filter(c=>c.role&&roleAllowed(c.role,enabledModules)&&(!allowed||allowed.includes(c.role)));if(!allowed&&candidates.some(c=>c.status==='ambiguous'&&!c.role)){setFolderStatus('Some file names match multiple roles. Review them before importing.');return;}if(sourceDates.enabled&&chosen.some(c=>!matchesSourceDate(c.file.name,c.role,processingDate,sourceDates)||!eligibleSourceName(c.file.name,coreSystem,processingDate,sourceDates)||c.role!==classifyCoreFiles([c.file],coreSystem)[0]?.role)){setFolderStatus('A source role or filename date does not match the configured rule. Rescan the folder.');return;}if(!chosen.length){setFolderStatus('No recognized report files selected.');return;}const roles=chosen.map(c=>c.role);if(new Set(roles).size!==roles.length){setFolderStatus('Choose only one file per role. Duplicate roles must be resolved.');return;}if(chosen.some(c=>!c.file.size||c.file.size>10*1024*1024||!(c.role==='gl'?/\.(pdf|txt)$/i:c.role==='account'||c.role.startsWith('atm_')||c.role.startsWith('ach_')||c.role.startsWith('card_')||c.role.startsWith('participation_')||c.role.startsWith('mortgage_')?/\.csv$/i:['draftgl','eftgl'].includes(c.role)?/\.pdf$/i:/\.txt$/i).test(c.file.name))){setFolderStatus('Unsupported file type or size. Files must be nonempty and under 10 MB.');return;}for(const c of chosen)changeFile(c.role,c.file);setFolderStatus('Selected files loaded. Review the shared GL and run the selected workspace.');return true;}
 async function viewGL(){
  if(!files.gl)return;
  if(lock.current)return;
  lock.current=true;setBusy(true);setError('');
  try{
   const data=review?.file===files.gl?review:await extractGL(files.gl,{
    onProgress:(n,total)=>setProgress(`Extracting GL PDF page ${n} of ${total}`),
    requestPassword:async retry=>prompt(retry?'Incorrect password. Try again:':'Enter PDF password (used only for this session):')
   });
   if(!data.records?.length)throw Error('No valid GL account balances found. Check the selected file.');
   setReview({...data,file:files.gl});
   setModal({type:'gl-view'});
  }catch(e){setError(e.message);}finally{setBusy(false);lock.current=false;setProgress('');}
 }
 async function viewReference(key){try{if(!files[key])return;if(key==='gl'){await viewGL();return;}if(key==='draftgl'){setModal({title:'Share Draft clearing GL detail',text:'Supporting PDF selected: '+files[key].name+'. Automatic comparison of this GL detail format is pending.'});return;}setModal({title:defs.find(d=>d[0]===key)[1],text:await files[key].text()});}catch(e){setError(e.message);}}
 const visibleRun=displayRunForSign(result,sign);
 const glSourceAudit=result?.meta?.records?.length?Object.fromEntries(result.meta.records.map(record=>[record.account,{raw:record.rawBalance,parsed:record.cents/100,adjusted:normalizeGL({records:[record]},sign)[record.account]}])):null;
 const displaySections=coreSystem==='xp2'?buildMappedSections(master.entries,{}, {}, {}, {branches:[],total:0},'overview').map(s=>({...s,rows:s.id==='cash'&&visibleRun?.sections.some(x=>x.id==='cash')?visibleRun.sections.find(x=>x.id==='cash').rows:s.rows.map(r=>visibleRun?.sections.find(x=>x.id===s.id)?.rows.find(x=>x.gl===r.gl&&x.desc===r.desc)||r)})):[];
 const sections=selectSections(displaySections,page).map(s=>({...s,rows:page==='overview'?s.rows.filter(r=>r.executed):s.rows})).filter(s=>s.rows.length);
 const lastRunByModule={
  'shares-loans':(visibleRun||result)?.timestamp,
  drafts:draftResult?.completedAt,
  eft:eftResult?.completedAt,
  atm:atmResult?.completedAt,
  ach:achResult?.completedAt,
  'credit-cards':cardResult?.completedAt,
  'loan-participations':participationResult?.completedAt,
  'mortgage-servicing':mortgageResult?.completedAt
 };
 const title=customModule?.published.name||navigation.find(n=>n[2]===page)?.[1]||'ABACUS Balancing';
 const balancing=allowed('shares-loans')&&['shares-loans','cash','exceptions'].includes(page);
 async function openSavedPdf(){
   if(!savedPdf||savedPdf.tenantId!==activeCU||!outputFolder)return;
   let tab=null;
   try{tab=window.open('about:blank','_blank');if(tab)tab.opener=null;}catch{tab=null;}
   try{
    if(typeof outputFolder.queryPermission==='function'&&await outputFolder.queryPermission({mode:'read'})!=='granted'){
     if(tab&&!tab.closed)tab.close();
     setConsolidatedPdfStatus('Output folder access has expired. Reauthorize the folder under Settings, then reopen the report.');
     return;
    }
    const handle=await outputFolder.getFileHandle(savedPdf.filename);
    const file=await handle.getFile();
    if(!file.name.toLowerCase().endsWith('.pdf'))throw Error('The saved file is not a PDF.');
    const objectUrl=URL.createObjectURL(new Blob([file],{type:'application/pdf'}));
    setPdfPreview({name:savedPdf.filename,url:objectUrl,tenantId:activeCU});
    if(tab&&!tab.closed){try{tab.location.replace(objectUrl);}catch{tab.close();setConsolidatedPdfStatus('Automatic opening failed. Use the PDF links below.');}}
    else setConsolidatedPdfStatus('The browser blocked the new tab. Use the PDF links below.');
   }catch(e){if(tab&&!tab.closed)tab.close();setConsolidatedPdfStatus('Could not open the saved report: '+e.message);}
 }
 useEffect(()=>()=>{if(pdfPreview?.url)URL.revokeObjectURL(pdfPreview.url);},[pdfPreview?.url]);
 const hasReconciliationResults=Boolean((allowed('shares-loans')&&result)||(allowed('drafts')&&draftResult)||(allowed('eft')&&eftResult)||(allowed('atm')&&atmResult)||(allowed('ach')&&achResult)||(allowed('credit-cards')&&cardResult)||(allowed('loan-participations')&&participationResult)||(allowed('mortgage-servicing')&&mortgageResult));
 const rows=sections.flatMap(s=>s.rows).filter(r=>!r.branchOnly&&r.executed);
 return <div className="app"><aside className="abacus-compact-sidebar"><a className="brand" href="#overview" onClick={e=>{e.preventDefault();navigateSection('overview');}}><img src="/cu-abacus-logo.png" alt="CU | ABACUS" className="abacus-brand-logo" /></a><div className="abacus-sidebar-subtitle">FINANCIAL RECONCILIATION</div><nav aria-label="Main navigation">{sidebarNavigation.filter(([, ,id])=>allowed(id)&&(!['platform','platform-activity'].includes(id)||account.isPlatformOwner===true)).map(([group,label,id])=><React.Fragment key={id}>{group&&<div className="side-label">{group}</div>}<button aria-current={page===id?'page':undefined} className={page===id?'nav-item nav-current':'nav-item'} onClick={()=>navigateSection(id)}><NavigationIcon id={id}/><span>{label}</span>{id==='exceptions'&&hasReconciliationResults&&(()=>{const count=buildBalancingOverview({result,draftResult,eftResult,atmResult,achResult,cardResult,participationResult,mortgageResult,unmapped}).filter(c=>allowed(c.id)&&['FAIL','PARTIAL'].includes(c.status)).length;return count>0?<span className="sidebar-exception-count" title={count+' modules need attention'}>{count}</span>:null;})()}</button></React.Fragment>)}</nav><div className="abacus-sidebar-footer"><NavigationIcon id="user"/><div><strong>{unions.find(u=>u.id===activeCU)?.name||cuName||"Credit union"}</strong><small>{CORE_SYSTEMS[coreSystem].label}</small></div>{account.role!=='guest'&&<button type="button" onClick={onLogout} aria-label="Log out" title="Log out"><NavigationIcon id="logout"/></button>}</div></aside>
 <div className="workspace" ref={workspaceRef}><header><span>{unions.find(u=>u.id===activeCU)?.name||cuName||"Credit union"} / {CORE_SYSTEMS[coreSystem].label} / {title}</span>{/* Credit union selector temporarily hidden; tenant selection remains available in Platform administration. */}<div className="header-actions"><span className="privacy-dot" title="Files processed locally">{account.username} · Local session</span><button type="button" className="theme-toggle header-action-with-icon" aria-pressed={darkMode} aria-label={darkMode?'Switch to light mode':'Switch to dark mode'} onClick={toggleTheme}><span aria-hidden="true">{darkMode?'☀':'☾'}</span><span>{darkMode?'Light':'Dark'}</span></button><div className="header-account-actions"><UserGuide onNavigate={setPage}/>{account.role!=='guest'&&<ChangePassword onDone={onPasswordChanged}/>}{account.role!=='guest'&&<button type="button" className="header-action-with-icon" onClick={onLogout}><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></svg><span>Log out</span></button>}</div>{page!=='shares-loans'&&page!=='cash'&&<button disabled={!result||busy} onClick={()=>window.print()}>Print / PDF</button>}</div></header>
 <main>{sourceRoles[page]&&<div className="dashboard-back"><button type="button" onClick={()=>navigateSection('overview')}>← Back to Dashboard</button></div>}{sourceRoles[page]&&(folderConnection==='missing'||folderConnection==='reconnect')&&<div className="folder-settings">
 <p>{folderConnection==='reconnect'?'Saved input folder needs permission. Reconnect it in Settings.':coreIngestion(coreSystem).adapter?'No input folder configured for this credit union.':'Source adapter pending for '+CORE_SYSTEMS[coreSystem].label+'.'}</p>
 <button type="button" onClick={()=>setImportModule(page)} style={{width:'100%',fontSize:12}}>Open folder import</button>
 <p>{sourceCoverage(coreSystem,page,files,candidates).matched.length} identified source role(s){sourceCoverage(coreSystem,page,files,candidates).required.length?' / '+sourceCoverage(coreSystem,page,files,candidates).required.length+' expected':''}</p>
 </div>}{page==='settings'&&<SettingsConsole tab={settingsTab} onTab={setSettingsTab} name={unions.find(u=>u.id===activeCU)?.name||cuName} role={account.role} ready={settingsReady&&modulesReady} core={CORE_SYSTEMS[coreSystem].label} mappingVersion={mappingVersion} sign={sign} folderConnection={folderConnection}/>}{page==='platform'&&account.isPlatformOwner===true&&<PlatformConsole tab={platformTab} onTab={tab=>{setPlatformUserScope('all');setPlatformTab(tab);if(['overview','institutions'].includes(tab))setPlatformRefresh(v=>v+1);}} unions={unions} activeCU={activeCU} onSelect={id=>{if(!moduleSaving&&!busy)setActiveCU(id);}} onReviewUsers={scope=>{setPlatformUserScope(scope);setPlatformTab('users');}} navigationBusy={moduleSaving||busy||signSaving} onConfigure={(id,target)=>{if(moduleSaving||busy)return;setActiveCU(id);setSettingsTab(target);navigateSection('settings');}} onTenantUpdated={async()=>{await loadTenants();setPlatformRefresh(v=>v+1);}} onWorkspace={()=>navigateSection('overview')} aiProvider={aiPlatformReady?aiIntegration.provider:null} refreshKey={platformRefresh} tenantActions={<TenantAdministration account={account} activeCU={activeCU} unions={unions} onReload={async()=>{await loadTenants();setPlatformRefresh(v=>v+1);}} onSelect={id=>{setActiveCU(id);setPlatformTab('institutions');}}/>}/>}{page==='overview'&&sourceDates.enabled&&<p className="folder-inline-status">Business date: <strong>{processingDate}</strong> · Exact source date matching</p>}{page==='overview'&&startupNotice&&<p className="folder-inline-status" role="status">{startupNotice}</p>}
 {page==='overview'&&savedPdf?.tenantId===activeCU&&<section className="pdf-saved-notice" role="status" aria-label="Balancing report saved">
 <div className="pdf-saved-notice-icon" aria-hidden="true">✓</div>
 <div className="pdf-saved-notice-content"><strong>Consolidated balancing PDF saved</strong>
  <p><span>Output folder:</span> {savedPdf.folderName}</p>
  <p className="pdf-saved-filename">{savedPdf.filename}</p>
  <div className="pdf-saved-actions"><button type="button" className="pdf-saved-link" onClick={openSavedPdf}>Open PDF</button><button type="button" className="pdf-saved-link" onClick={()=>setPage('history')}>Balancing History</button>{hasReconciliationResults&&<button type="button" className="pdf-saved-link" onClick={()=>setPage('exceptions')}>Exceptions</button>}</div>
 </div>
</section>}
{page==='overview'&&savedPdf?.tenantId!==activeCU&&hasReconciliationResults&&<div className="pdf-saved-actions" aria-label="Dashboard detail views"><button type="button" className="pdf-saved-link" onClick={()=>setPage('exceptions')}>Exceptions</button><button type="button" className="pdf-saved-link" onClick={()=>setPage('history')}>Balancing History</button></div>}
{page==='overview'&&consolidatedPdfStatus&&<p className="pdf-save-status" role={consolidatedPdfStatus.includes('NOT saved')||consolidatedPdfStatus.includes('not saved')||consolidatedPdfStatus.includes('Could not')?'alert':'status'}>{consolidatedPdfStatus}</p>}
{page==='overview'&&pdfPreview?.tenantId===activeCU&&<section className="pdf-report-preview" aria-label="Consolidated balancing PDF preview"><div className="pdf-report-preview-bar"><strong>{pdfPreview.name}</strong><button type="button" onClick={()=>setPdfPreview(null)}>Close PDF</button></div><div style={{display:'flex',gap:16,flexWrap:'wrap'}}><a href={pdfPreview.url} target="_blank" rel="noopener noreferrer">Open PDF in new tab</a><a href={pdfPreview.url} download={pdfPreview.name}>Download PDF</a></div></section>}

 {page==='overview'&&startupLoaded&&coreSystem==='xp2'&&<div hidden aria-hidden="true">
  {['sdps','sdre','sdrt'].every(role=>files[role])&&!draftResult&&<ShareDrafts files={files} busy={busy} data={draftResult} setData={value=>{setDraftResult(value?{...value,completedAt:Date.now()}:null);if(value)recordAction('draft_checks',value.checks.some(c=>c.ok===false)?'exception':'completed');}} autoRun readOnly/>}
  {['eftday','eftstar','eftatm','eftrejects','eftteller','eftgl'].every(role=>files[role])&&!eftResult&&<EFT creditUnionName={cuName} files={files} data={eftResult} setData={value=>{setEftResult(value?{...value,completedAt:Date.now()}:null);if(value)recordAction('eft_review',value.issues.length?'exception':'completed');}} autoRun readOnly/>}
  {['ach_activity','ach_posting','ach_settlement','ach_gl'].every(role=>files[role])&&!achResult&&<ACH files={{activity:files.ach_activity,posting:files.ach_posting,settlement:files.ach_settlement,gl:files.ach_gl}} report={achResult} onReport={value=>{setAchResult(value?{...value,tenantId:activeCU,completedAt:Date.now()}:null);if(value)recordAction('ach_review',value.issues?'exception':'completed');}} autoRun/>}
  {['atm_transactions','atm_cash','atm_settlement','atm_gl'].every(role=>files[role])&&!atmResult&&<ATM files={files} aiEnabled={false} onReview={value=>{setAtmResult(value?{...value,completedAt:Date.now()}:null);if(value)recordAction('atm_review',value.checks.some(c=>!c.ok)?'exception':'completed');}} autoRun/>}
 </div>}
 {['shares-loans','cash','drafts','eft','atm','ach','credit-cards','loan-participations','mortgage-servicing'].includes(page)&&<div className="reconciliation-page-header abacus-module-heading">
  <div className="abacus-module-icon"><NavigationIcon id={page}/></div><div className="abacus-module-heading-text"><h1>{({ 'shares-loans':'Shares, Loans and Cash Balancing',cash:'Cash Balancing',drafts:'Share Draft Balancing',eft:'EFT Balancing',atm:'ATM Balancing',ach:'ACH Balancing','credit-cards':'Credit Card Balancing','loan-participations':'Loan Participation Balancing','mortgage-servicing':'Mortgage Servicing Balancing' })[page]}</h1>
  <p>{page==='ach'?'ACH runs automatically after the four normalized CSV sources are found in the saved input folder. Native DNA/XP2 exports remain unverified.':'Balancing is calculated automatically when recognized source files are loaded. Review exceptions and evidence below.'}</p></div>
 </div>}
 {coreSystem!=='xp2'&&['shares-loans','cash','drafts','eft','atm'].includes(page)&&<section className="folder-settings" role="status"><h2>{CORE_SYSTEMS[coreSystem].label} source adapter pending</h2><p>File counts, report layouts, account mappings and reconciliation controls have not been verified for this core. XP2 parsing is not used as a substitute; reconciliation is blocked until vendor-specific evidence is validated.</p><button type="button" onClick={()=>setPage('settings')}>Review source setup</button></section>}{page==='help'&&<Help/>}{page==='support'&&<Support key={activeCU} account={account} creditUnion={unions.find(u=>u.id===activeCU)?.name||cuName} tenantId={centralTenant?activeCU:null}/>}{page==='platform-activity'&&account.role==='admin'&&(account.isPlatformOwner===true?<PlatformActivity/>:<section className="folder-settings" role="status"><h2>Activity Log — owner access required</h2><p>Activity Log is visible to administrators, but cross-credit-union events can be accessed only by the configured platform owner. Your account is not currently recognized as that owner.</p><p><strong>Signed-in account:</strong> {account.username} · <strong>User ID:</strong> {account.id}</p><p>Ask the server administrator to verify that your database user ID and administrator role match the production ABACUS_PLATFORM_OWNER_USER_ID setting. This account cannot change its own owner privileges.</p></section>)}{page==='overview'&&folderConnection!=='checking'&&folderConnection!=='ready'&&<section className="folder-settings" role="status" aria-label="Balancing folder setup needed" style={{marginBottom:16,borderLeft:'4px solid #b37b24'}}>
  <h2>{folderConnection==='reconnect'?'Balancing folder needs access':'Balancing folder not set up'}</h2>
  <p>{folderConnection==='reconnect'?'Your saved folder is not currently authorized on this browser. Reconnect it before importing new reports.':'No reconciliation folder is connected for this credit union on this browser. Set up the folder to scan and identify source files.'}</p>
  <button className="primary" type="button" onClick={()=>{setJumpToFolder(true);setPage('settings');}}>Set up reconciliation folder</button>
 </section>}{page==='overview'&&!hasReconciliationResults&&folderConnection==='ready'&&<section className="folder-settings" aria-label="Dashboard awaiting reconciliation results"><h2>Balancing dashboard</h2><p>No completed reconciliation results in this session. ABACUS will populate the dashboard when the saved folder is scanned and supported checks finish. Check Settings → Folder Configuration for missing or unrecognized files.</p><button type="button" onClick={()=>{setJumpToFolder(true);setPage('settings');}}>Review source files</button></section>}{page==='overview'&&<section className="abacus-exec-overview" aria-labelledby="dashboard-attention-heading"><h2 id="dashboard-attention-heading">What needs my attention today? <small>Current browser session</small></h2>
 <div className="abacus-exec-grid">{buildBalancingOverview({result:visibleRun||result,draftResult,eftResult,atmResult,achResult,cardResult,participationResult,mortgageResult,unmapped}).filter(k=>allowed(k.id)).concat(publishedModules.map(m=>{
  const run=customRun(m);
  return {id:m.id,label:m.published.name,status:run?(run.ok?'PASS':'FAIL'):'NOT RUN',accent:'shares',runAt:run?.runAt};
 })).sort((a,b)=>Number(a.status==='PASS')-Number(b.status==='PASS')).map(k=><button key={k.id} type="button" className={"abacus-exec-tile abacus-exec-tile--"+k.accent} onClick={()=>navigateSection(k.id)} aria-label={k.label+": "+k.status+"; open details"}>
  <span className="abacus-exec-tile-label">{k.label}</span><strong className={"abacus-exec-status "+(k.status==='FAIL'?'abacus-status-exception':k.status==='NOT RUN'?'abacus-status-pending':k.status==='PASS'?'abacus-status-passed':'abacus-status-limited')}>{k.status}</strong>
  <small>{lastRunLabel(k.runAt||lastRunByModule[k.id])}</small>
 </button>)}</div>
 <p>PASS indicates all configured controls passed. FAIL indicates discrepancies or incomplete verification. NOT RUN means no completed result. These results do not certify full settlement or GL coverage.</p>
 </section>}{page==='overview'&&aiEnabled&&<BalancingAnalyst cards={buildBalancingOverview({result:visibleRun||result,draftResult,eftResult,atmResult,achResult,cardResult,participationResult,mortgageResult,unmapped}).filter(k=>allowed(k.id))} onNavigate={navigateSection}/>}{['exceptions','history'].includes(page)&&<div className="dashboard-back"><button type="button" onClick={()=>setPage('overview')}>← Back to Dashboard</button></div>} {page==='settings'&&settingsTab==='ai'&&<div className="sc-body"><section className="folder-settings sc-simple" aria-label="AI settings"><h2>AI investigation assistant</h2><p>Explains likely causes of out-of-balance items using local rules. Source reports stay in this browser.</p><label className="sc-ai-check"><input type="checkbox" checked={aiEnabled} disabled={aiSaving||!settingsReady||!modulesReady||(account.role!=='guest'&&!centralTenant)} onChange={e=>changeAiEnabled(e.target.checked)}/> Enabled for this credit union</label>{aiSaving&&<p role="status">Saving…</p>}{aiNotice&&<p role={aiNotice.includes('could not be saved')?'alert':'status'}>{aiNotice}</p>}</section></div>}
{page==='settings'&&settingsTab==='sign'&&settingsReady&&<div className="sc-body"><SignConventionPanel key={activeCU} sign={sign} records={review&&files.gl&&review.file===files.gl?review.records:files.gl?result?.meta?.records:undefined} version={tenantVersions['sign-convention']} disabled={!settingsReady||busy||(account.role!=='guest'&&!centralTenant)} saving={signSaving} needsInitialSave={centralTenant&&!tenantVersions['sign-convention']} onSave={setConvention} notice={signNotice}/></div>}
 {page==='settings'&&account.role!=='guest'&&!centralTenant&&<section className="folder-settings" role="alert">A registered credit union assignment is required for central settings. Provision Demo from Platform.</section>}
 {page==='settings'&&settingsTab==='core'&&<div className="sc-body"><section className="folder-settings"><div className="section-title-help"><h2>Core system</h2><SectionHelp title="Core system"><p>Choose XP2, DataSafe, or Portico for the selected credit union. XP2 has existing parsing support with module-specific validation limits. DataSafe and Portico adapters are pending vendor export verification.</p><p>Switching cores clears loaded file selections and results for the current session. No member source files are uploaded by changing this setting.</p></SectionHelp></div><label htmlFor="core-system-selection">Select core processing system</label><select id="core-system-selection" aria-label="Core system" value={coreSystem} disabled={busy||!settingsReady||(account.role!=='guest'&&!centralTenant)} onChange={e=>changeCoreSystem(e.target.value)}><option value="xp2">XP2</option><option value="datasafe">DataSafe</option><option value="portico">Portico</option></select>{centralTenant&&!tenantVersions['core-system']&&<button disabled={busy||!settingsReady} onClick={()=>changeCoreSystem(coreSystem)}>Save core selection</button>}<p role="status">{CORE_SYSTEMS[coreSystem].validation}</p></section></div>}
 {page==='platform'&&account.isPlatformOwner===true&&platformTab==='ai'&&<section className="folder-settings" aria-label="AI integration settings"><div className="section-title-help"><h2>AI Integration Settings</h2><SectionHelp title="AI Integration Settings"><p>These platform-wide fields identify the future enterprise AI endpoint. Authentication secrets belong on the application server, never in this browser form.</p><p>Saving the configuration does not connect to United Solutions or send member/financial information to a provider.</p></SectionHelp></div><fieldset style={{border:0,padding:0,margin:'0 0 14px'}}><legend><strong>AI Provider</strong></legend>{[['local-rules','ABACUS Local Rules-Based Assistant (current default)'],['united-openai','United Solutions — OpenAI-compatible API'],['united-ollama','United Solutions — Ollama API'],['custom','Custom enterprise API']].map(([value,label])=><label key={value} style={{display:'block',margin:'10px 0'}}><input type="radio" name="ai-provider" checked={aiIntegration.provider===value} onChange={()=>setAiIntegration(p=>({...p,provider:value}))} disabled={!aiPlatformReady||aiIntegrationSaving}/> {label}</label>)}</fieldset>{aiIntegration.provider==='local-rules'?<p role="status" style={{margin:'12px 0'}}>Uses the existing browser-based ATM investigation rules. No external API, model, or authentication settings are required. This does not change the per-credit-union AI enable switch.</p>:<div className="ai-provider-connection-fields"><label htmlFor="ai-base-url">API Base URL<input id="ai-base-url" type="url" placeholder="https://ai.internal.example.com/v1" value={aiIntegration.baseUrl} onChange={e=>setAiIntegration(p=>({...p,baseUrl:e.target.value}))} disabled={!aiPlatformReady||aiIntegrationSaving} autoComplete="off"/></label><label htmlFor="ai-model-id">Model Identifier<input id="ai-model-id" type="text" placeholder="Provided by United Solutions IT" value={aiIntegration.model} onChange={e=>setAiIntegration(p=>({...p,model:e.target.value}))} disabled={!aiPlatformReady||aiIntegrationSaving} autoComplete="off"/></label><label htmlFor="ai-auth-method">Authentication Method<select id="ai-auth-method" value={aiIntegration.authMethod} onChange={e=>setAiIntegration(p=>({...p,authMethod:e.target.value}))} disabled={!aiPlatformReady||aiIntegrationSaving}><option value="oauth-sso">OAuth / Single Sign-On</option><option value="server-token">Server-managed API token</option><option value="mtls">Mutual TLS (server-managed)</option></select></label></div>}<button type="button" className="primary" style={{marginTop:15}} disabled={!aiPlatformReady||aiIntegrationSaving} onClick={saveAiIntegration}>{aiIntegrationSaving?'Saving…':'Save AI integration settings'}</button>{aiIntegrationNotice&&<p role="status">{aiIntegrationNotice}</p>}<p><small>Do not enter API keys, passwords, tokens or member information here. Authentication secrets belong on the private application server. Saving these fields does not send financial data to any provider.</small></p></section>}
 {progress&&<div role="status" className="progress">{progress}</div>}{error&&<div role="alert" className="error">{error}</div>}

 
 {page!=='overview'&&balancing&&coreSystem==='xp2'&&!result&&!unmapped.length&&<section className="run-welcome"><div className="run-welcome-icon" aria-hidden="true">⚖</div><h2>{files.gl&&loadedRunRoles(page,files).length>1?(approved&&review?.file===files.gl&&mappingOK?'GL review completed — run reconciliation':'Files selected — GL review required'):'Select source files to begin'}</h2><p>{files.gl&&loadedRunRoles(page,files).length>1?(approved&&review?.file===files.gl&&mappingOK?'Balancing will run automatically when supported source files are loaded.':'Check the input folder and report mappings. Balancing begins automatically when the necessary files are available.'):'In Settings → Folder Configuration, select a folder, scan for reports, verify their roles and dates, then load the selected files. File selection alone does not validate the balances.'}</p><div className="source-section-list">{(page==='overview'?[['Shared GL',['gl']],['Shares, Loans and Cash',['svst','lnst','cobd']],['Share Drafts',['sdps','sdre','sdrt','draftgl']],['EFT',['eftday','eftstar','eftatm','eftrejects','eftteller','eftgl']],['ATM Balancing',['atm_transactions','atm_cash','atm_settlement','atm_gl']],['ACH',[]]]:[['Shares, Loans and Cash',['gl','svst','lnst','cobd']]]).map(([label,roles])=><section className="source-section-card" key={label}><h3>{label}</h3>{roles.length?<ul>{roles.map(role=><li key={role}><span>{defs.find(d=>d[0]===role)?.[1]}{role==='draftgl'?' (optional)':''}</span><span className={files[role]?'source-loaded':'source-missing'}>{files[role]?'Selected: '+files[role].name:'Not selected'}</span></li>)}</ul>:<p>Source formats pending setup</p>}</section>)}</div></section>}
 {page!=='overview'&&balancing&&result&&(<><div className="folder-settings" role="status" style={{marginBottom:12,padding:'12px 18px'}}><strong>GL sign convention:</strong> {GL_SIGN_CONVENTIONS[sign]}{result.meta?.records?.length>0&&<span style={{display:'block',marginTop:5}}>Original GL 901-0010: {result.meta.records.find(r=>r.account==='901-0010')?.rawBalance||'Unavailable'} · Normalized GL 901-0010: {normalizeGL({records:result.meta.records},sign)['901-0010']?.toLocaleString('en-US',{style:'currency',currency:'USD'})||'Unavailable'}</span>}{visibleRun?.signPreview&&<span style={{display:'block',color:'#9b3c16'}}>Recalculated display preview from original GL balances. The saved run used {GL_SIGN_CONVENTIONS[result.meta.signConvention]||result.meta.signConvention}. Balancing refreshes automatically on Overview.</span>}</div><div className="html-report-overview"><div className="html-report-overview-head"><div className="html-report-subtitle">{files.gl?"GL source: "+files.gl.name:"Demo source"} · Detailed account-level checks; overall status and date are on Overview.</div></div><div className="html-stat-grid">{[{label:'SECTIONS',value:sections.length,hint:'reconciled'},{label:'CHECKS',value:rows.filter(r=>r.ok).length,hint:'balanced'},{label:'VARIANCES',value:rows.filter(r=>!r.ok).length,hint:'exceptions'},{label:'SHARES',value:compactReportMoney(sections.filter(s=>['shares','certs'].includes(s.id)).flatMap(s=>s.rows).filter(r=>r.executed&&!r.branchOnly).reduce((n,r)=>n+parseReportMoney(r.svst),0)),hint:'total deposits'},{label:'LOANS',value:compactReportMoney(sections.filter(s=>s.id==='loans').flatMap(s=>s.rows).filter(r=>r.executed&&!r.branchOnly).reduce((n,r)=>n+parseReportMoney(r.svst),0)),hint:'total loans'},{label:'CASH',value:compactReportMoney(sections.filter(s=>s.id==='cash').flatMap(s=>s.rows).filter(r=>r.executed&&!r.branchOnly).reduce((n,r)=>n+parseReportMoney(r.svst),0)),hint:'on hand'}].map((stat,i)=><div className="html-stat-card" key={stat.label}><small>{stat.label}</small><strong className={(i===1||i===2&&stat.value===0||i===5)?'green':''}>{stat.value}</strong><span>{stat.hint}</span></div>)}</div></div><div className="report-view-switch" role="group" aria-label="Balancing report view"><button type="button" className={reportView==='summary'?'selected':''} aria-pressed={reportView==='summary'} onClick={()=>setReportView('summary')}>Summary</button><button type="button" className={reportView==='detail'?'selected':''} aria-pressed={reportView==='detail'} onClick={()=>setReportView('detail')}>Detail</button></div>
 {unmapped.length>0&&<p role="status" className="partial-report-notice">PARTIAL BALANCING: {unmapped.length} unmapped source account type(s) excluded; mapped accounts only.</p>}
 {sections.map(section=>{const sectionRows=section.rows.filter(r=>r.executed&&!r.branchOnly);const total=(field)=>sectionRows.reduce((sum,r)=>{const v=r[field];if(typeof v==='number')return sum+v;if(typeof v!=='string'||!/[0-9]/.test(v))return sum;const parsed=Number(v.replace(/[$,()\s]/g,'').replace(/,/g,''));return sum+(Number.isFinite(parsed)?parsed*(v.includes('(')?-1:1):0)},0);const sectionOK=sectionRows.every(r=>r.ok);const detailMode=reportView==='detail';return <section className="result-section html-report" key={section.id}><div className="html-section-heading"><h2>{section.label}</h2><div className="html-section-actions"><span className={sectionOK?'html-section-ok':'html-section-error'}>{sectionOK?'OK':sectionRows.filter(r=>!r.ok).length+' exceptions'}</span><div className="html-switch" role="group" aria-label={section.label+' report view'}><button className={!detailMode?'selected':''} onClick={()=>{setReportView('summary');setExpanded({})}}>Summary</button><button className={detailMode?'selected':''} onClick={()=>{setReportView('detail');setExpanded(Object.fromEntries(sectionRows.map(r=>[section.id+':'+r.gl,true])))}}>Detail</button></div></div></div><div className="table-scroll"><table className="html-report-table"><thead><tr><th>GL #</th><th>DESCRIPTION</th><th>{section.id==='loans'?'LNST TYPES':section.id==='cash'?'COBD BRANCH':'SVST TYPES'}</th><th>{section.id==='loans'?'LNST BALANCE':section.id==='cash'?'COBD BALANCE':'SVST BALANCE'}</th><th>TRIAL BALANCE</th><th>VARIANCE</th><th>STATUS</th></tr></thead><tbody>{sectionRows.map((r,i)=>{const rowKey=section.id+':'+r.gl;const opened=expanded[rowKey]===undefined?detailMode:!!expanded[rowKey];return <React.Fragment key={rowKey+':'+i}><tr className={opened?'html-open-row':r.ok?'':'exception'}><td><button className="html-gl-expand" aria-expanded={opened} onClick={()=>setExpanded(prev=>({...prev,[rowKey]:!opened}))}>{r.gl} <span>{opened?'▾':'▸'}</span></button></td><td>{r.desc}</td><td><div className="html-type-badges">{(r.codes||[]).map(c=><span key={c}>{c}</span>)}</div></td><td className="html-money">{r.svst}</td><td className="html-money">{r.tb}</td><td className={r.ok?'html-variance-ok':'html-variance-bad'}>{r.varRaw==null?r.var:money(r.varRaw)}</td><td><span className={r.ok?'html-status-good':'html-status-bad'}>{r.ok?'Balanced':'Exception'}</span></td></tr>{opened&&<tr className="html-breakdown-row"><td colSpan={7}><div className="html-breakdown">{glSourceAudit?.[r.gl]&&<div className="gl-sign-audit" role="note"><strong>GL sign audit</strong><span>Original ending balance: {glSourceAudit[r.gl].raw||money(Math.round(glSourceAudit[r.gl].parsed*100))}</span><span>Parsed GL: {money(Math.round(glSourceAudit[r.gl].parsed*100))}</span><span>Convention: {GL_SIGN_CONVENTIONS[sign]}</span><span>Compared GL: {money(Math.round(glSourceAudit[r.gl].adjusted*100))}</span></div>}<div className="html-breakdown-label">{section.id==='loans'?'LNST':section.id==='cash'?'COBD':'SVST'} TYPE BREAKDOWN</div>{(r.codeData||[]).map(d=><div className="html-breakdown-item" key={d.code}><strong>{d.code}</strong><span>{d.amt==null?'Missing':money(d.amt)}</span></div>)}<div className="html-breakdown-total">Total <strong>{r.svst}</strong></div></div></td></tr>}</React.Fragment>})}<tr className="html-section-total"><td colSpan={3}>Section total</td><td className="html-money">{money(total('svst'))}</td><td className="html-money">{money(total('tb'))}</td><td className="html-money">{money(total('varRaw'))}</td><td/></tr></tbody></table></div></section>})}</>)}
 {!customModule&&!balancing&&page!=='overview'&&page!=='history'&&page!=='settings'&&page!=='drafts'&&page!=='eft'&&page!=='atm'&&page!=='ach'&&page!=='help'&&page!=='support'&&page!=='credit-cards'&&page!=='loan-participations'&&page!=='mortgage-servicing'&&page!=='platform-activity'&&page!=='platform'&&page!=='ach'&&<section className="empty"><h2>{page==='ach'?'ACH balancing — setup pending':title}</h2><p>{page==='ach'?'ACH source formats, settlement dates, and matching rules must be configured before balancing is available. No ACH results are generated.':page==='audit'?'Export evidence for the current run using the header button. Evidence is unsigned and session-only.':page==='mapping'?'Review the current fixed mapping profile. Mapping editing is not yet available.':'Session settings apply to all balancing workspaces. Data and history clear on refresh.'}</p>{page==='mapping'&&<MasterMapping master={master}/>}</section>}

 {sectionWelcome[page]&&page!=='atm'&&page!=='ach'&&coreSystem==='xp2'&&!(page==='drafts'&&draftResult)&&!(page==='eft'&&eftResult)&&<section className="run-welcome module-welcome" aria-label={sectionWelcome[page].title+' source status'}>
 <div className="run-welcome-icon" aria-hidden="true">{sectionWelcome[page].icon}</div>
 <h2>{page==='ach'?sectionWelcome[page].required.every(role=>files[role])?'ACH source files loaded':'ACH source files needed':page==='atm'?'ATM source checks':sectionWelcome[page].required.every(role=>files[role])?'Source files selected — '+sectionWelcome[page].title:'Source files needed — '+sectionWelcome[page].title}</h2>
 <p>{sectionWelcome[page].instruction}</p>
 <div className="source-section-list"><section className="source-section-card"><h3>{sectionWelcome[page].title}</h3>
 {sectionWelcome[page].roles.length?<ul>{sectionWelcome[page].roles.map(role=><li key={role}><span>{defs.find(item=>item[0]===role)?.[1]||role}{role==='draftgl'?' (optional)':''}</span><span className={files[role]?'source-loaded':'source-missing'}>{files[role]?'Selected: '+files[role].name:'Not selected'}</span></li>)}</ul>:<p>Source formats and controls pending setup. No ACH balancing results are generated.</p>}
 </section></div></section>}
 {['shares-loans','cash','drafts','eft','ach'].includes(page)&&<ProcessAssistant module={page} report={page==='drafts'?draftResult:page==='eft'?eftResult:page==='ach'?null:visibleRun} enabled={aiEnabled}/>}

 {allowed('mortgage-servicing')&&coreSystem==='xp2'&&<div hidden={page!=='mortgage-servicing'}><MortgageServicing key={activeCU+':'+coreSystem} files={files} report={mortgageResult} onReport={value=>setMortgageResult(value?{...value,tenantId:activeCU,completedAt:Date.now()}:null)} aiEnabled={aiEnabled}/></div>}
 {allowed('mortgage-servicing')&&page==='mortgage-servicing'&&coreSystem!=='xp2'&&<section className="folder-settings"><h2>Mortgage Servicing Balancing</h2><p>Source adapter not validated for this core.</p></section>}
 {allowed('loan-participations')&&<div hidden={page!=='loan-participations'}><LoanParticipations key={activeCU+':'+coreSystem} files={files} report={participationResult} onReport={value=>setParticipationResult(value?{...value,tenantId:activeCU,completedAt:Date.now()}:null)} aiEnabled={aiEnabled}/></div>}
 {allowed('credit-cards')&&<div hidden={page!=='credit-cards'}><CreditCards key={activeCU+':'+coreSystem} files={files} report={cardResult} onReport={value=>setCardResult(value?{...value,tenantId:activeCU,completedAt:Date.now()}:null)} aiEnabled={aiEnabled}/></div>}
 {allowed('ach')&&page==='ach'&&<ACH files={{activity:files.ach_activity,posting:files.ach_posting,settlement:files.ach_settlement,gl:files.ach_gl}} report={achResult} onReport={value=>{setAchResult(value?{...value,tenantId:activeCU,completedAt:Date.now()}:null);if(value)recordAction('ach_review',value.issues?'exception':'completed');}} autoRun={false}/>}
  {allowed('atm')&&page==='atm'&&coreSystem==='xp2'&&<ATM autoRun={false} aiEnabled={aiEnabled} files={files} initialReport={atmResult} onReview={value=>{setAtmResult(value?{...value,completedAt:Date.now()}:null);if(value)recordAction('atm_review',value.checks.some(c=>!c.ok)?'exception':'completed');}}/>}
 {allowed('eft')&&page==='eft'&&coreSystem==='xp2'&&<EFT creditUnionName={cuName} autoRun={false} files={files} data={eftResult} setData={value=>{setEftResult(value?{...value,completedAt:Date.now()}:null);if(value)recordAction('eft_review',value.issues.length?'exception':'completed');}}/>}
 
 {allowed('drafts')&&page==='drafts'&&coreSystem==='xp2'&&<ShareDrafts autoRun={false} files={files} busy={busy} data={draftResult} setData={value=>{setDraftResult(value?{...value,completedAt:Date.now()}:null);if(value)recordAction('draft_checks',value.checks.some(c=>c.ok===false)?'exception':'completed');}}/>}
 {page==='settings'&&settingsTab==='folders'&&<div className="sc-body"><section id="folder-import" aria-label="Folder import &amp; file coverage" className="folder-settings" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)stageFiles(e.dataTransfer.files);}}>
 <SourceDateSettings key={folderScope+JSON.stringify(sourceDates)} config={sourceDates} date={processingDate} onDate={changeProcessingDate} onSave={saveSourceDates} canEdit={settingsReady&&(account.role==='guest'||canAdminMapping)} busy={busy||!settingsReady} core={coreSystem}/><div className="sc-simple"><h2>Input, Processed &amp; Output folders</h2><p>Folder access belongs to this browser on this computer. Other users and devices are unaffected.</p><small className="sc-local-scope">Only this browser</small>
 <div className={'sc-folder-row '+(folderConnection==='reconnect'?'sc-folder-warning':'')}><div><strong className="abacus-folder-label"><NavigationIcon id="folder"/> Input folder · {folder?.name||sessionFolderName||'Not set'} <span className={'abacus-folder-state '+(folderConnection==='ready'?'is-ready':'')}>{folderConnection==='ready'?'Connected':folderConnection==='reconnect'?'Reconnect':folderConnection==='checking'?'Checking':'Not set'}</span></strong><p>{folderConnection==='reconnect'?'Saved, but the browser needs permission again.':folderConnection==='ready'?'Connected on this computer.':folderConnection==='checking'?'Checking saved folder access…':'Choose the folder containing daily core reports.'}</p></div><div className="sc-folder-actions"><button type="button" className="primary" disabled={busy||folderConnection==='checking'} onClick={()=>folder?checkFolder():chooseFolder()}>{folderConnection==='reconnect'&&folder?'Reconnect':folder?'Scan folder':'Choose folder'}</button>{folder&&<button type="button" disabled={busy} onClick={chooseFolder}>Change</button>}{(folder||sessionFolderName||backendFolderName)&&<button type="button" disabled={busy} onClick={clearInputFolder}>Clear</button>}</div></div>
 {folderPreferenceStatus&&<p className="folder-inline-status" role="status">{folderPreferenceStatus}</p>}
 <div className="sc-folder-row"><div><strong className="abacus-folder-label"><NavigationIcon id="folder"/> Processed folder · {processedFolder?.name||'Not set'} <span className="abacus-folder-state">{processedFolder?'Selected':'Not set'}</span></strong><p>Archive for processed source files and previous-business-day reports. Automatic file movement requires the daily-close workflow.</p></div><div className="sc-folder-actions"><button type="button" disabled={busy||!processedReady} onClick={chooseProcessedFolder}>{processedFolder?'Change / reconnect':'Choose folder'}</button>{processedFolder&&<button type="button" disabled={busy} onClick={clearProcessedFolder}>Clear</button>}</div></div>
 {processedStatus&&<p className="folder-inline-status" role="status">{processedStatus}</p>}
 <div className="sc-folder-row"><div><strong className="abacus-folder-label"><NavigationIcon id="folder"/> Output folder · {outputFolder?.name||'Not set'} <span className="abacus-folder-state">{outputFolder?'Selected':'Not set'}</span></strong><p>Where consolidated balancing reports will be saved.</p></div><div className="sc-folder-actions"><button type="button" disabled={busy} onClick={chooseOutputFolder}>{outputFolder?'Change folder':'Choose folder'}</button>{outputFolder&&<button type="button" disabled={busy} onClick={clearOutputFolder}>Clear</button>}</div></div>
 {outputFolderStatus&&<p className="folder-inline-status" role="status">{outputFolderStatus}</p>}
 <h3>Last scan</h3><p role="status">{folderStatus||startupNotice||(folderConnection==='reconnect'?'Reconnect to scan.':folderConnection==='ready'?'Scan the connected folder to review recognized reports.':'Choose an input folder to scan reports.')}</p></div>
 <SourceFileMapping core={coreSystem} enabledModules={enabledModules} config={sourceDates} date={processingDate} files={files} candidates={candidates}/>
 <details className="source-coverage-details sc-file-details"><summary><strong>View File Details</strong> · {candidates.length} files found</summary>
 {coreIngestion(coreSystem).adapter&&candidates.length>0&&<section aria-label="Module file readiness" style={{padding:'12px 0'}}>
  <div className="source-coverage-summary">{candidates.filter(c=>c.role).length} / {candidates.length} files assigned · {candidates.filter(c=>!c.role).length} need review</div>
 </section>}
 {candidates.length>0&&<><div className="table-scroll"><table><thead><tr><th>FILE</th><th>ROLE</th><th>RECOGNITION</th></tr></thead><tbody>{candidates.map(c=><tr key={c.index}><td>{c.file.name}</td><td><select disabled={sourceDates.enabled} aria-label={'Role for '+c.file.name} value={c.role} onChange={e=>{setDatesConfirmed(false);setCandidates(p=>p.map(x=>x.index===c.index?{...x,role:e.target.value}:x));}}><option value="">Ignore / unresolved</option>{defs.filter(([key])=>roleAllowed(key,enabledModules)&&Object.hasOwn(coreIngestion(coreSystem).fileDefinitions,key)).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></td><td>{c.role?'Assigned (verify contents and date)':c.status==='ambiguous'?'Ambiguous — select a role':'Unknown — select a role or ignore'}</td></tr>)}</tbody></table></div><SectionHelp title="File recognition"><p>Check the report's business date and credit union. Abacus uses known filename patterns and does not authenticate files by their names.</p><p>Use the Role dropdown for unmatched names. Multiple files assigned to the same role must be resolved before loading.</p></SectionHelp><button className="primary" disabled={busy||coreSystem!=='xp2'} onClick={()=>importCandidates()}>Load identified files</button></>}{!candidates.length&&<p>No files available to review. Scan the input folder first.</p>}</details></section></div>}
 {page==='settings'&&!settingsReady&&<p role="status">{settingsStatus||'Loading credit union configuration…'}</p>}
 {page==='settings'&&account.role==='guest'&&<section className="folder-settings"><h2>Centralized multi-tenant features</h2><p>Credit union administration, centrally saved settings, and persistent reconciliation history require an authenticated account. They are disabled while the temporary login bypass remains active. Current local balancing is unaffected.</p></section>} {page==='platform'&&account.isPlatformOwner===true&&platformTab==='modules'&&<section className="folder-settings" aria-label="Module Management"><h2>Module Management</h2><label>Credit union <select value={activeCU} disabled={moduleSaving||busy} onChange={e=>setActiveCU(e.target.value)}>{unions.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label><p>{modulesReady?enabledModules.length+' of '+MODULES.length+' modules enabled':'Loading module configuration…'}</p>{MODULES.map(m=><div key={m.id} style={{display:'flex',alignItems:'center',justifyContent:'space-between',borderTop:'1px solid #dce4ed',padding:'12px 0'}}><strong>{m.label}</strong><SettingsSwitch id={'module-'+m.id} label={enabledModules.includes(m.id)?'Enabled':'Disabled'} checked={enabledModules.includes(m.id)} disabled={!modulesReady||!centralTenant||moduleSaving||busy} onChange={v=>saveModules(v?[...enabledModules,m.id]:enabledModules.filter(id=>id!==m.id))}/></div>)}<button type="button" disabled={!modulesReady||!centralTenant||moduleSaving||busy} onClick={()=>saveModules(MODULES.map(m=>m.id))}>Enable all</button> <button type="button" disabled={!modulesReady||!centralTenant||moduleSaving||busy} onClick={()=>saveModules([])}>Disable all</button><p role="status">{moduleNotice}</p><small>Changes apply to the selected credit union. Previously saved reports and history are retained. Other signed-in sessions must reload to receive changes.</small></section>}{page==='platform'&&account.isPlatformOwner===true&&platformTab==='users'&&<UserManagement selectedCU={activeCU} initialScope={platformUserScope}/>}{page==='platform'&&account.isPlatformOwner===true&&platformTab==='audit'&&(account.isPlatformOwner===true?<PlatformActivity/>:<section className="folder-settings"><h2>Audit log</h2><p>Cross-credit-union activity requires the configured platform owner.</p></section>)}{page==='platform'&&account.isPlatformOwner===true&&platformTab==='ai'&&<CentralSettingsMigration account={account} activeCU={activeCU} unions={unions}/>}{page==='settings'&&settingsTab==='mapping'&&settingsReady&&<div className="sc-body"><><section className="folder-settings"><div className="section-title-help"><h2>Account mapping</h2><SectionHelp title="Account mapping"><p>Review the GL account-to-core report mapping for the selected credit union. XP2 mappings can be stored with version control. DataSafe and Portico remain unvalidated and cannot save provisional mappings as production-ready.</p></SectionHelp></div>{canAdminMapping&&<><p>Current central mapping version: {mappingVersion||'Not saved'}</p><button type="button" disabled={!settingsReady||busy||coreSystem!=='xp2'} onClick={async()=>{if(!canAdminMapping||!settingsReady||busy||coreSystem!=='xp2')return;if(!confirm('Save the currently displayed mapping for this credit union and core system?'))return;try{const r=await tenantAPI('save-mapping',{tenantId:activeCU,body:{coreSystem,mapping:master,version:mappingVersion}});setMaster(r.mapping);setMappingVersion(r.version);setSettingsStatus('Account mapping saved centrally.');}catch(e){setSettingsStatus('Account mapping not saved: '+e.message);}}}>Save mapping to credit union database</button></>}</section><div className="gl-mapping-panels"><GLMappingImport tenantId={activeCU} coreSystem={coreSystem} master={master} version={mappingVersion} canSave={canAdminMapping&&settingsReady&&!busy&&coreSystem==='xp2'} onSaved={(mapping,nextVersion)=>{setMaster(mapping);setMappingVersion(nextVersion);setResult(null);setReview(null);setApproved(false);setMappingOK(false);setSettingsStatus('New GL mapping saved. Prior balancing results cleared; run reconciliation again.');}}/><MasterMapping master={master}/></div></></div>}
 {page==='settings'&&settingsTab==='folders'&&<section className="folder-settings sc-body"><div className="section-title-help"><h2>Local workspace</h2><SectionHelp title="Local workspace"><p>Source files and detailed reconciliation results remain in the browser session. Refreshing or closing the page clears unsaved report data.</p><p>Core preferences and supported settings may be saved centrally for the credit union. Browser folder permissions remain device-specific. Export evidence before ending a session.</p></SectionHelp></div><p>Workspace: {cuName}</p>{settingsStatus&&<p role="status">{settingsStatus}</p>}</section>}
 {page==='platform'&&account.isPlatformOwner===true&&platformTab==='module-builder'&&<ModuleBuilder key={folderScope} unions={unions.filter(u=>isServerTenant(u.id)&&u.active!==false)} tenantId={activeCU}
  onTenant={setActiveCU} modules={customModules} ready={!centralTenant||settingsReady} canEdit={canAdminMapping&&coreSystem==='xp2'}
  onSave={async modules=>{await persistPreference('custom-modules',modules);setCustomConfig(prev=>prev.scope===folderScope?{scope:folderScope,modules}:prev);}}/>}
 {customModule&&<CustomModuleWorkspace key={folderScope+':'+customModule.id+':'+customModule.published.version}
  module={customModule} tenantId={activeCU} tenantName={cuName} candidates={candidates} outputFolder={outputFolder}
  canRun={settingsReady&&unions.some(u=>u.id===activeCU&&['admin','reconciler'].includes(u.membership_role))} aiEnabled={aiEnabled}
  result={customRun(customModule)} onResult={run=>setCustomResults(prev=>({...prev,[folderScope]:{...prev[folderScope],[customModule.id]:run}}))}
  onBack={()=>navigateSection('overview')}/>}
 {page==='exceptions'&&publishedModules.some(m=>customRun(m)?.ok===false)&&<section className="folder-settings"><h2>Custom module exceptions</h2>
  {publishedModules.filter(m=>customRun(m)?.ok===false).map(m=><p key={m.id}><button type="button" onClick={()=>navigateSection(m.id)}>{m.published.name}</button> · {customRun(m).date} · difference {(customRun(m).difference/100).toFixed(2)}</p>)}
 </section>}
 {page==='history'&&<OutputPdfHistory outputFolder={outputFolder} scope={folderScope} onConfigure={()=>{setJumpToFolder(true);setPage('settings');}}/>}
 {page==='audit'&&<section className="activity"><h2>Session activity <span>{activity.length} runs</span></h2><p>Session activity is kept separately from PDF Balancing History.</p>{activity.map(a=><div className="activity-row" key={a.id}><span>{new Date(a.timestamp).toLocaleString()}</span><span>{a.mode==='demo'?'SYNTHETIC DEMO':'IMPORTED FILES'}</span><strong>{a.issues} exceptions / {a.checks} checks</strong></div>)}</section>}
 <footer>ABACUS React · Local processing · {PARSER_VERSION}</footer></main></div>
  <input ref={folderInput} type="file" webkitdirectory="" multiple hidden onChange={e=>{
  const selected=Array.from(e.target.files||[]);
  e.target.value='';
  if(!selected.length)return;
  const first=selected[0].webkitRelativePath||'';
  setSessionFolderName(first.split('/')[0]||'Selected folder');
  setFolder(null);
  setFolderConnection('ready');
  setFolderPreferenceStatus('Folder selected for this browser session. Files are loaded locally. This browser cannot preserve folder access across logins; choose this folder again next session, or use Chrome/Edge on macOS for remembered access.');
  stageFiles(selected);
}}/>
 {importModule&&<dialog ref={importDialog} className="module-import-dialog" aria-label="Module folder import" onCancel={()=>setImportModule(null)}>
 <div className="dialog-head"><h2>{navigation.find(n=>n[2]===importModule)?.[1]} — Folder Import</h2><button type="button" onClick={()=>setImportModule(null)}>Close</button></div>
 <p>Input folder: {folder?.name||sessionFolderName||backendFolderName||'Not selected'}. Scanning retains the existing automatic loading behavior; review dates and source contents before using results.</p>
 <div className="module-import-actions"><button type="button" onClick={chooseFolder}>Choose input folder</button><button type="button" disabled={!folder||busy} onClick={()=>checkFolder()}>Scan input folder</button></div>
 {folderStatus&&<p role="status">{folderStatus}</p>}
 <h3>Expected reports</h3><ul>{moduleImportRoles(importModule).map(role=><li key={role}>{defs.find(d=>d[0]===role)?.[1]||role}: {files[role]?.name||'Not loaded'}</li>)}</ul>
 <div className="table-scroll"><table><thead><tr><th>FILE</th><th>ROLE</th></tr></thead><tbody>{candidates.filter(c=>!c.role||moduleImportRoles(importModule).includes(c.role)).map(c=><tr key={c.index}><td>{c.file.name}</td><td><select disabled={sourceDates.enabled} aria-label={'Role for '+c.file.name} value={c.role} onChange={e=>{setDatesConfirmed(false);setCandidates(p=>p.map(x=>x.index===c.index?{...x,role:e.target.value}:x));}}><option value="">Ignore / unresolved</option>{defs.filter(([key])=>moduleImportRoles(importModule).includes(key)).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></td></tr>)}</tbody></table></div>
 <button type="button" className="primary" disabled={busy||coreSystem!=='xp2'} onClick={()=>{if(importCandidates(importModule))setImportModule(null);}}>Load module files</button>
 </dialog>}
 {modal&&<dialog ref={reviewDialog} onCancel={()=>{setModal(null);setSearch('');}}><div className="dialog-head"><h2>{modal?.type==='gl-view'?'GL account balances':modal==='review'?'Review extracted GL balances':modal==='mapping'?'Institution mapping profile':modal.title}</h2><button aria-label="Close dialog" onClick={()=>{setModal(null);setSearch('');}}>✕</button></div>{modal?.type==='gl-view'?<><p>{review?.accountCount||review?.records?.length||0} extracted GL accounts from {files.gl?.name}. View only — balancing approval is automatic.</p><input aria-label="Search GL accounts" placeholder="Search account number" value={search} onChange={e=>setSearch(e.target.value)}/><div className="table-scroll" style={{maxHeight:'55vh',overflowY:'auto'}}><table><thead><tr><th>GL ACCOUNT</th><th>BALANCE</th></tr></thead><tbody>{(review?.records||[]).filter(r=>String(r.account).includes(search.trim())).map((r,i)=><tr key={r.account+'-'+i}><td>{r.account}</td><td>{money(r.cents/100)}</td></tr>)}</tbody></table></div></>:modal==='mapping'?<><p>The active master account mapping is used for balancing.</p><pre>{JSON.stringify(master,null,2)}</pre></>:<pre>{modal.text}</pre>}</dialog>}
 </div>;
}
async function migrateInitialSettings(account){
 const old='local-browser:local-demo',next='user:'+account.id+':local-demo';
 for(const name of ['core-system','sign-convention']){
  const existing=await getSetting(next,name);
  if(existing!==undefined)continue;
  let value=await getSetting(old,name);
  if(name==='core-system'&&!value){try{value=localStorage.getItem('abacus-core-system');}catch{}}
  if(value!==undefined&&value!==null&&value!=='')await saveSetting(next,name,value);
 }
 const {recallFolder,rememberFolder}=await import('./folder-preferences.mjs');
 const saved=await recallFolder(old);
 if(saved&&!(await recallFolder(next)))await rememberFolder(saved,next);
}
function AuthGate(){
 const [account,setAccount]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{let live=true;accountAPI('logout',{}).then(()=>{if(live)setLoading(false);}).catch(()=>{if(live)setError('Unable to end the previous session. Reload to retry.');});return()=>{live=false;};},[]);
 async function onContinue(user,firstAccount){
  if(firstAccount){try{await migrateInitialSettings(user);}catch(e){console.warn('Existing local preference migration was unavailable:',e);}}
  setAccount(user);
 }
 async function onLogout(){setError('');try{await accountAPI('logout',{});setAccount(null);}catch(e){setError(e.message);}}
 if(loading)return <div className="abacus-login"><p role="status">{error||"Preparing secure login…"}</p>{error&&<button onClick={()=>window.location.reload()}>Retry</button>}</div>;
 if(!account)return <Login onContinue={onContinue}/>;
 if(account.mustChangePassword)return <main className="abacus-login"><section className="abacus-login-card"><h1>Password change required</h1><p>Choose a new password before opening ABACUS.</p><ChangePassword required onDone={()=>setAccount(null)}/><button type="button" onClick={onLogout}>Log out</button>{error&&<p role="alert">{error}</p>}</section></main>;
 return <>{error&&<div role="alert" className="error">{error}</div>}<App key={account.id} account={account} onLogout={onLogout} onPasswordChanged={()=>setAccount(null)}/></>;
}
createRoot(document.getElementById('root')).render(<AuthGate/>);
