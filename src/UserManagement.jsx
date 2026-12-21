import React,{useEffect,useRef,useState} from 'react';
import {accountAPI} from './Login.jsx';
import {tenantAPI} from './tenant-api.mjs';
import './user-actions.css';
import UserAction from './UserAction.jsx';
import {visiblePlatformUser} from './platform-readiness.mjs';

export default function UserManagement({selectedCU,initialScope='all'}){
 const addDialog=useRef(null),accessDialog=useRef(null);
 const emailDialog=useRef(null),confirmEditDialog=useRef(null),[emailUser,setEmailUser]=useState(null),[loginEmail,setLoginEmail]=useState(''),[emailOwnerPassword,setEmailOwnerPassword]=useState('');
 const [emailReady,setEmailReady]=useState(false),[displayName,setDisplayName]=useState(''),[ownerConfirm,setOwnerConfirm]=useState(''),[editName,setEditName]=useState(''),[scope,setScope]=useState(initialScope);
 const [users,setUsers]=useState([]),[creditUnions,setCreditUnions]=useState([]),[username,setUsername]=useState(''),[password,setPassword]=useState('');
 const [institutionRole,setInstitutionRole]=useState('reconciler'),[creditUnionId,setCreditUnionId]=useState('');
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[showPassword,setShowPassword]=useState(false);
 const [accessUser,setAccessUser]=useState(null),[accessCU,setAccessCU]=useState(''),[accessRole,setAccessRole]=useState('reconciler');
 const [currentUserId,setCurrentUserId]=useState(null);
 const [owner,setOwner]=useState(false),[editRole,setEditRole]=useState('user');
 async function refresh(){
  try{
   const [accounts,tenants,current,status]=await Promise.all([accountAPI('users'),tenantAPI('tenants'),accountAPI('me'),accountAPI('status')]);
   setEmailReady(status.emailEnrollmentReady===true);
   setOwner(current?.user?.isPlatformOwner===true);
   setCurrentUserId(current?.user?.id==null?null:String(current.user.id));
   setUsers(accounts.users);setCreditUnions(tenants.tenants.filter(t=>t.active));
   setCreditUnionId(old=>tenants.tenants.some(t=>t.id===old&&t.active)?old:'');
  }catch(e){setError(e.message);}
 }
 useEffect(()=>{refresh();},[]);
 function openAdd(){setUsername('');setPassword('');setDisplayName('');setOwnerConfirm('');setInstitutionRole('reconciler');setCreditUnionId(creditUnions.some(u=>u.id===selectedCU)?selectedCU:'');setError('');setShowPassword(false);addDialog.current?.showModal();}
 async function add(e){
  e.preventDefault();if(busy)return;if(!creditUnionId){setError('Select a credit union before creating a user.');return;}
  setBusy(true);setError('');setMessage('');
  try{
   await accountAPI('create-user',{username:username.trim(),password,role:'user',creditUnionId,institutionRole,displayName:displayName.trim(),...(emailReady?{emailOnly:true,ownerPassword:ownerConfirm}:{})});
   setPassword('');setUsername('');setOwnerConfirm('');setShowPassword(false);addDialog.current?.close();setMessage(emailReady?'Email login account created. The user can request a sign-in code at the login screen.':'User account created and assigned to the selected credit union.');
   await refresh();
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 function editAccess(user){
  if(!user.active)return;
  if(currentUserId!=null&&String(user.id)===currentUserId){setError('You cannot change your own institution access. Ask another authorized credit union administrator.');return;}
  setAccessUser(user);setError('');setMessage('');
  const existing=user.credit_unions?.find(c=>creditUnions.some(u=>u.id===c.id));
  const selected=existing?.id||creditUnions[0]?.id||'';
  setAccessCU(selected);
  setAccessRole(existing?.role||'reconciler');
  accessDialog.current?.showModal();
 }
 async function saveAccess(e){
  e.preventDefault();if(busy||!accessUser||!accessCU)return;
  if(currentUserId!=null&&String(accessUser.id)===currentUserId){setError('Self-assignment is not permitted. Ask another authorized credit union administrator.');return;}
  setBusy(true);setError('');setMessage('');
  try{
   await tenantAPI('assign-user',{body:{tenantId:accessCU,userId:accessUser.id,role:accessRole}});
   accessDialog.current?.close();
   setMessage('Institution access saved for '+accessUser.username+'.');
   await refresh();
  }catch(e){setError('Institution access was NOT saved: '+e.message);}
  finally{setBusy(false);}
 }
 function openEmail(user){setEmailUser(user);setEditName(user.display_name||user.username);setLoginEmail(user.login_email||'');setEditRole(user.isPlatformOwner?'owner':user.role);setEmailOwnerPassword('');setError('');emailDialog.current?.showModal();}
 async function saveEmail(e){
  e.preventDefault();if(busy||!emailUser)return;
  const roleChanged=!emailUser.isPlatformOwner&&editRole!==emailUser.role;
  const emailChanged=loginEmail.trim().toLowerCase()!==(emailUser.login_email||'').toLowerCase();
  setError('');
  if(roleChanged||emailChanged){setEmailOwnerPassword('');confirmEditDialog.current?.showModal();return;}
  if(editName.trim()===(emailUser.display_name||emailUser.username)){emailDialog.current?.close();return;}
  setBusy(true);
  try{
   await accountAPI('set-display-name',{id:emailUser.id,displayName:editName.trim()});
   emailDialog.current?.close();setMessage('User name updated.');await refresh();
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 async function confirmSensitiveEdit(e){
  e.preventDefault();if(busy||!emailUser||!emailOwnerPassword)return;setBusy(true);setError('');
  try{
   const roleChanged=!emailUser.isPlatformOwner&&editRole!==emailUser.role;
   const result=await accountAPI('set-login-email',{id:emailUser.id,email:loginEmail.trim(),displayName:editName.trim(),password:emailOwnerPassword,...(roleChanged?{role:editRole}:{})});
   setEmailOwnerPassword('');if(result.reauthenticationRequired){window.location.reload();return;}
   confirmEditDialog.current?.close();emailDialog.current?.close();setMessage(roleChanged?'User profile and platform role updated. Affected sessions revoked.':'User profile updated. Affected sessions revoked.');await refresh();
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 function cancelSensitiveEdit(){if(busy)return;setEmailOwnerPassword('');setError('');confirmEditDialog.current?.close();}
 function editInstitutionFromProfile(){
  if(!emailUser||busy)return;
  if((editName!==(emailUser.display_name||emailUser.username)||loginEmail!==(emailUser.login_email||'')||editRole!==(emailUser.isPlatformOwner?'owner':emailUser.role))&&!window.confirm('Discard unsaved profile changes and edit institution access?'))return;
  setEmailOwnerPassword('');emailDialog.current?.close();editAccess(emailUser);
 }
 async function remove(user){
  if(busy)return;
  if(!window.confirm('Remove '+user.username+' from ABACUS? This disables their login and all credit union assignments. Reconciliation and audit history will be retained.'))return;
  setBusy(true);setError('');setMessage('');
  try{
   await accountAPI('delete-user',{id:user.id});
   setMessage('User removed. Their login and institution access have been revoked; historical records remain.');
   await refresh();
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 async function change(user){
  setBusy(true);setError('');setMessage('');
  try{
   await accountAPI('set-active',{id:user.id,active:!user.active});
   setMessage('Account updated.');await refresh();
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 return <section className="folder-settings" aria-label="User management">
 <div className="section-title-help"><h2>User Management</h2>
  <button className="tenant-add-icon" type="button" title="Add user" aria-label="Add user" onClick={openAdd} disabled={busy||!creditUnions.length}>
   <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>
  </button>
 </div>
 {!creditUnions.length&&<p role="status">Add an active credit union in Credit Union Management before creating users.</p>}
 <label>Show users <select value={scope} onChange={e=>setScope(e.target.value)}><option value="all">All users</option><option value="unassigned">No credit union assignment</option>{creditUnions.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
 <div className="table-scroll"><table><thead><tr><th>USER</th><th>EMAIL / SIGN-IN</th><th>PLATFORM ROLE</th><th>ASSIGNED CREDIT UNIONS</th><th>STATUS</th><th>ACTIONS</th></tr></thead>
 <tbody>{users.filter(u=>visiblePlatformUser(u,scope)).map(u=><tr key={u.id}><td>{u.display_name||u.username}</td><td>{u.login_email||u.username}<small style={{display:'block'}}>{u.email_only?'Email code':u.role==='admin'?'Administrator · password':u.login_email?'Email code when enabled':'Password · email not enrolled'}</small></td><td>{u.isPlatformOwner?'Owner':u.role==='admin'?'Platform administrator':'User'}</td>
 <td>{u.credit_unions?.length?u.credit_unions.map(c=>c.name+' ('+c.role+')').join(', '):<strong>Not assigned — administrator setup required</strong>}</td>
 <td>{u.active?'Active':'Disabled'}</td><td><div className="user-row-actions">
 <UserAction icon="institution" label="Edit institution access" disabled={busy||!u.active||!creditUnions.length||(currentUserId!=null&&String(u.id)===currentUserId)} tooltip={currentUserId!=null&&String(u.id)===currentUserId?'Another authorized institution admin must change your access':'Edit institution access'} onClick={()=>editAccess(u)}/>
 {owner&&u.active&&<UserAction icon="edit" label="Edit user profile" disabled={busy} onClick={()=>openEmail(u)}/>}
 <UserAction icon={u.active?'disable':'enable'} label={u.active?'Disable user':'Enable user'} disabled={busy} onClick={()=>change(u)}/>
 <UserAction icon="delete" label={'Delete user '+u.username} tooltip={u.role==='admin'?'Administrators must be deactivated or transferred before removal':'Delete user'} disabled={busy||u.role==='admin'} onClick={()=>remove(u)}/>
 </div></td></tr>)}</tbody></table></div>
 <dialog ref={emailDialog} className="tenant-add-dialog"><h2>Edit User</h2><form className="tenant-add-form" onSubmit={saveEmail}><label>User Name<input required maxLength={150} value={editName} onChange={e=>setEditName(e.target.value)}/></label><label>User Email<input type="email" required={emailUser?.email_only} value={loginEmail} onChange={e=>setLoginEmail(e.target.value)}/></label><label>Platform role<select aria-label="Platform role" value={editRole} disabled={busy||emailUser?.isPlatformOwner||String(emailUser?.id)===currentUserId||emailUser?.email_only} onChange={e=>setEditRole(e.target.value)}><option value="user">User</option><option value="admin">Platform administrator</option><option value="owner" disabled>Owner</option></select></label>{emailUser?.isPlatformOwner?<p>Platform ownership is protected and cannot be changed here.</p>:emailUser?.email_only?<p>Email-only users may be assigned credit union administrator access, but platform administrators require password sign-in.</p>:<p>Platform administrators have elevated platform access. Changing this role requires owner confirmation.</p>}<div><strong>Credit union access</strong><p>{emailUser?.credit_unions?.length?emailUser.credit_unions.map(c=>c.name+' ('+c.role+')').join(', '):'No credit union assignment'}</p><button type="button" disabled={busy||!creditUnions.length||String(emailUser?.id)===currentUserId} onClick={editInstitutionFromProfile}>Edit credit union role</button></div><p>Confirm the mailbox belongs to this user before changing their sign-in email.</p>{error&&<p role="alert">{error}</p>}<button type="button" disabled={busy} onClick={()=>{setEmailOwnerPassword('');emailDialog.current?.close();}}>Cancel</button><button type="submit" disabled={busy||!editName.trim()}>Save user</button></form></dialog>
 <dialog ref={confirmEditDialog} className="tenant-add-dialog" aria-labelledby="confirm-sensitive-edit" onCancel={e=>{e.preventDefault();cancelSensitiveEdit();}}>
  <h2 id="confirm-sensitive-edit">Confirm security change</h2><p>Changing the sign-in email or platform role requires owner confirmation and revokes the affected user's sessions.</p>
  <form className="tenant-add-form" onSubmit={confirmSensitiveEdit}>
   <label>Owner password<input type="password" required autoComplete="current-password" value={emailOwnerPassword} onChange={e=>setEmailOwnerPassword(e.target.value)}/></label>
   {error&&<p role="alert">{error}</p>}
   <div className="tenant-add-actions"><button type="button" disabled={busy} onClick={cancelSensitiveEdit}>Cancel</button><button type="submit" className="primary" disabled={busy||!emailOwnerPassword}>{busy?'Saving…':'Confirm and save'}</button></div>
  </form>
 </dialog>
 <dialog ref={addDialog} className="tenant-add-dialog" aria-labelledby="add-user-title" onCancel={e=>{if(busy)e.preventDefault();}}>
  <div className="dialog-head"><h2 id="add-user-title">Add User</h2><button type="button" aria-label="Close add user dialog" disabled={busy} onClick={()=>{setOwnerConfirm('');setPassword('');addDialog.current?.close();}}>✕</button></div>
  <form className="tenant-add-form" onSubmit={add}>
   <label htmlFor="new-user-username">User Email</label>
   <input id="new-user-username" type="email" autoFocus required minLength={3} maxLength={100} autoComplete="off" value={username} onChange={e=>setUsername(e.target.value)} placeholder="user@creditunion.org"/>
   <label>User Name<input required maxLength={150} value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="First and last name"/></label>
   {emailReady?<><label>Confirm platform owner password<input type="password" required autoComplete="current-password" value={ownerConfirm} onChange={e=>setOwnerConfirm(e.target.value)}/></label><p>The user signs in using an email code. No temporary password is issued. Confirm the mailbox belongs to this user before creating the account.</p></>:<><p role="status">Email enrollment is not configured. A temporary password is required until email sign-in is available.</p><label htmlFor="new-user-password">Temporary Password (12+ characters)</label>
   <div className="user-password-row"><input id="new-user-password" type={showPassword?'text':'password'} required minLength={12} maxLength={256} value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password"/>
    <button type="button" aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword} onClick={()=>setShowPassword(v=>!v)}>{showPassword?'Hide':'Show'}</button>
   </div></>}
   <label htmlFor="new-user-credit-union">Credit Union</label>
   <select id="new-user-credit-union" required value={creditUnionId} onChange={e=>setCreditUnionId(e.target.value)}><option value="">Select credit union</option>{creditUnions.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select>
   <label htmlFor="new-user-institution-role">Institution Role</label>
   <select id="new-user-institution-role" value={institutionRole} onChange={e=>setInstitutionRole(e.target.value)}><option value="reconciler">Reconciler</option><option value="reviewer">Reviewer</option><option value="admin">Credit union admin</option></select>
   <p className="user-dialog-note">The user will be assigned to the selected credit union. No password is displayed in the user list.</p>
   {error&&<p role="alert" className="error">{error}</p>}
   <div className="tenant-add-actions"><button type="button" disabled={busy} onClick={()=>{setOwnerConfirm('');setPassword('');addDialog.current?.close();}}>Cancel</button><button className="primary" type="submit" disabled={busy||!creditUnions.length||!creditUnionId||!username.trim()||!displayName.trim()||(emailReady?ownerConfirm.length<12:password.length<12)}>{busy?'Creating…':'Create User'}</button></div>
  </form>
 </dialog>
 <dialog ref={accessDialog} className="tenant-add-dialog" aria-labelledby="edit-access-title" onCancel={e=>{if(busy)e.preventDefault();}}>
  <div className="dialog-head"><h2 id="edit-access-title">Edit institution access</h2><button type="button" aria-label="Close institution access dialog" disabled={busy} onClick={()=>accessDialog.current?.close()}>✕</button></div>
  <form className="tenant-add-form" onSubmit={saveAccess}>
   <p><strong>User:</strong> {accessUser?.username}</p>
   <label htmlFor="edit-access-cu">Credit Union</label>
   <select id="edit-access-cu" required value={accessCU} onChange={e=>{setAccessCU(e.target.value);setAccessRole(accessUser?.credit_unions?.find(c=>c.id===e.target.value)?.role||'reconciler');}}>
    <option value="">Select credit union</option>{creditUnions.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
   </select>
   <label htmlFor="edit-access-role">Institution Role</label>
   <select id="edit-access-role" value={accessRole} onChange={e=>setAccessRole(e.target.value)}>
    <option value="reconciler">Reconciler</option><option value="reviewer">Reviewer</option><option value="admin">Credit union admin</option>
   </select>
   <p className="user-dialog-note">Only a platform administrator can assign institution access. The selected role applies only to this credit union; it does not change the user's platform role.</p>
   {error&&<p className="error" role="alert">{error}</p>}
   <div className="tenant-add-actions"><button type="button" disabled={busy} onClick={()=>accessDialog.current?.close()}>Cancel</button><button type="submit" className="primary" disabled={busy||!accessCU}>{busy?'Saving…':'Save institution access'}</button></div>
  </form>
 </dialog>

 {error&&<p role="alert" className="error">{error}</p>}{message&&<p role="status">{message}</p>}
 </section>;
}
