import React from 'react';
const paths={
 edit:<><path d="m15 5 4 4M4 20l4-1L20 7l-4-4L4 15z"/></>,
 institution:<><path d="M3 10 12 4l9 6M4 10h16M6 11v7m6-7v7m6-7v7M3 20h18"/></>,
 email:<><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></>,
 shield:<><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
 disable:<><circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/></>,
 enable:<><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></>,
 delete:<><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></>
};
export default function UserAction({icon,label,tooltip=label,disabled,onClick}){
 return <span className="user-action-wrap" title={tooltip}><button type="button" className={'user-action-icon user-action-'+icon} aria-label={label} disabled={disabled} onClick={onClick}><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[icon]}</svg></button></span>;
}
