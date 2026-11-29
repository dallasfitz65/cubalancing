import React,{useState} from 'react';
import {RULE_CATALOG,RULE_SOURCE_NOTICE} from './reconciliation-rules.mjs';
import {MODULES} from './module-registry.mjs';

export default function Help(){
 const [selected,setSelected]=useState('atm');
 const current=RULE_CATALOG.find(x=>x.module===selected);
 return <section className="abacus-help">
 <h1>ABACUS Help &amp; Balancing Rules</h1>
 <article className="folder-settings"><h2>Daily balancing workflow</h2><ol><li>Sign in and confirm the credit union and core processor.</li><li>Review Settings: GL mapping, GL sign convention, input and output folders.</li><li>Allow the input folder scan and automatic supported checks; resolve missing or duplicate source roles.</li><li>Review Overview: PASS means configured checks passed, FAIL means discrepancies or incomplete verification, and NOT RUN means no completed result.</li><li>Review Exceptions and save supporting evidence. Open PDF and Balancing History provide access to locally saved consolidated reports when available.</li></ol><p>Automatic browser-session processing is not an unattended server service. A successful check does not certify all settlement or GL coverage.</p></article>
 <article className="folder-settings"><h2>Module source reference</h2><p>Recognized source roles, not certified native file layouts. Availability depends on the selected core and enabled modules. Cash shares the Shares, Loans &amp; Cash permission.</p><div className="table-scroll"><table><thead><tr><th>Module</th><th>Source roles</th></tr></thead><tbody>{MODULES.map(m=><tr key={m.id}><td>{m.label}</td><td>{m.roles.join(' · ')}</td></tr>)}</tbody></table></div><p>Credit Card, Loan Participation and Mortgage Servicing use normalized CSV controls. Mortgage controls distinguish escrow from principal; native vendor formats and independent settlement confirmation require validation. DataSafe and Portico production adapters remain unvalidated.</p></article>
 <p>Operating guidance adapted from the five supplied XP2/Wisdom balancing procedures. Rules are configurable design controls, not verified source-file field mappings or authorization to automatically post GL adjustments.</p>
 <label htmlFor="help-rule-select"><strong>Choose balancing module</strong></label>
 <select id="help-rule-select" value={selected} onChange={e=>setSelected(e.target.value)}>{RULE_CATALOG.map(m=><option key={m.module} value={m.module}>{m.label}</option>)}</select>
 <article className="folder-settings"><h2>{current.label} balancing</h2><p><strong>Required sources:</strong> {current.sources.join(' · ')}</p><p><strong>Implementation:</strong> {current.status==='partial'?'Procedure reference; implemented controls cover only part of this procedure':'Procedure reference; normalized CSV checks may exist, but these complete procedure controls are not certified'}</p>
 {current.checks.map(c=><div key={c.id} className="abacus-help-rule"><h3>{c.name}</h3><p><code>{c.id}</code> — {c.formula}</p>{c.groupBy&&<p><strong>Separate by:</strong> {c.groupBy.join(', ')}</p>}<ul>{c.guards.map(g=><li key={g}>{g}</li>)}</ul></div>)}</article>
 <article className="folder-settings"><h2>Reporting, administration and security</h2><p>Overview summarizes current-session results. Consolidated PDFs are saved to the configured local output folder when available; authorized tenant run metadata and activity may be stored centrally. Platform owners manage credit unions, users, enabled modules, AI integrations and audit activity. Local rules-based AI is not an independently verified settlement or accounting authority.</p><p>Do not upload raw member reports to unapproved services or treat planned enterprise integrations as operational.</p></article>
 <article className="folder-settings" aria-label="Central Settings Migration help">
  <h2>Central Settings Migration — legacy setup</h2>
  <p>This is an optional, one-time administrative utility for credit unions moving from ABACUS settings stored in an older browser session to centrally stored credit-union settings. It is not required for normal balancing or for newly configured credit unions.</p>
  <ul>
   <li><strong>Core processing system:</strong> copies a missing legacy XP2, DataSafe, or Portico selection.</li>
   <li><strong>GL sign convention:</strong> copies a missing balance sign setting.</li>
   <li><strong>Input folder:</strong> copies a remembered folder reference within the same browser and device when the selected credit union does not already have one. You may need to reconnect folder permission.</li>
   <li><strong>Existing central settings:</strong> are never overwritten by this utility.</li>
  </ul>
  <p><strong>Not transferred:</strong> passwords, user accounts, financial source files, balancing results, and actual folder contents. The folder permission stays browser/device-specific.</p>
  <p><strong>When to use:</strong> only if an existing credit union was configured in an older local ABACUS session and the new centralized settings are missing. Select the correct credit union under Platform, then use <strong>Import Existing Local Settings</strong>. Run it on the original browser/device where the old preferences were stored. Do not use it for routine setup or as a general financial-data import.</p>
 </article>
 <h2>Accounting and security rules</h2><ul><li>Explained outstanding transactions remain open until an actual reversal, posting or settlement proves clearance.</li><li>Compare item counts and signed amounts; split by transaction category, processing date and settlement window.</li><li>Prove GL clearing balance with signed line-level outstanding items, not just a balancing plug.</li><li>Match first by reliable IDs; report duplicate, unmatched or ambiguous candidates instead of guessing.</li><li>Record source file hash, processing cutoff, rule version and outcome for any future durable audit record.</li><li>Do not double count ATM activity that is part of a combined EFT settlement.</li><li>Keep credit-union financial files on an approved local device/server. Client-side folder permission cannot be bypassed by an in-browser scheduler.</li></ul>
 <p className="abacus-help-source">{RULE_SOURCE_NOTICE}</p>
 </section>;
}
