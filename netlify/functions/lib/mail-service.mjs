import nodemailer from 'nodemailer';
const env=key=>globalThis.Netlify?.env?.get(key)??process.env[key];
const email=v=>typeof v==='string'&&/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(v)&&!(/[\r\n]/.test(v));
export function readMailConfig(get=env){
 const host=get('SMTP_HOST'),port=Number(get('SMTP_PORT')),user=get('SMTP_USER'),pass=get('SMTP_PASSWORD'),from=get('SMTP_FROM');
 if(!host||!/^[a-z0-9.-]+$/i.test(host)||![465,587].includes(port)||!email(user)||!email(from)||!pass||pass==='REPLACE_WITH_SMTP_PASSWORD'||get('SMTP_REQUIRE_TLS')!=='true')throw Error('SMTP not configured securely');
 return {host,port,user,pass,from};
}
export function mailStatus(get=env){
 try{const {host,port,from}=readMailConfig(get);return {configured:true,host,port,from,tls:true};}catch{return {configured:false};}
}
export async function runMailTest(action,{get=env,createTransport=nodemailer.createTransport}={}){
 if(!['verify','send'].includes(action))throw Error('Invalid action');
 const c=readMailConfig(get);
 const transport=createTransport({host:c.host,port:c.port,secure:c.port===465,requireTLS:c.port===587,auth:{user:c.user,pass:c.pass},tls:{rejectUnauthorized:true,minVersion:'TLSv1.2'},connectionTimeout:8000,greetingTimeout:8000,socketTimeout:12000,logger:false,debug:false,disableFileAccess:true,disableUrlAccess:true});
 try{
  if(action==='verify'){await transport.verify();return {ok:true,message:'SMTP connection, encryption and authentication verified.'};}
  const info=await transport.sendMail({from:c.from,to:c.user,subject:'ABACUS SMTP test',text:'ABACUS email service test. No financial or member information is included.'});
  if(!info.accepted?.length||info.rejected?.length)throw Error('SMTP recipient not accepted');
  return {ok:true,message:'SMTP server accepted the test message. Check the configured mailbox.'};
 }finally{transport.close();}
}

 // Only return fixed diagnostic strings; never return raw SMTP responses, credentials, or stack traces.
export function describeMailError(error){
 const code=error?.code, command=error?.command, status=error?.responseCode;
 if(code==='EAUTH'||[534,535].includes(status))return 'SMTP authentication rejected. Verify the mailbox username and password, and whether authenticated SMTP is enabled.';
 if(['ENOTFOUND','EAI_AGAIN','EDNS'].includes(code))return 'SMTP DNS lookup failed. Verify the mail server hostname.';
 if(['ETLS','EREQUIRETLS','CERT_HAS_EXPIRED','ERR_TLS_CERT_ALTNAME_INVALID','DEPTH_ZERO_SELF_SIGNED_CERT','SELF_SIGNED_CERT_IN_CHAIN','UNABLE_TO_VERIFY_LEAF_SIGNATURE','UNABLE_TO_GET_ISSUER_CERT_LOCALLY'].includes(code)||command==='STARTTLS')return 'SMTP TLS negotiation or certificate validation failed. Verify the server certificate and STARTTLS support. TLS verification remains enabled.';
 if(code==='ETIMEDOUT'||code==='ESOCKET'&&command==='CONN')return 'SMTP connection timed out or was interrupted. Check outbound TCP port access from Netlify and mail server firewall rules.';
 if(code==='ECONNREFUSED'||code==='ECONNECTION')return 'SMTP connection could not be established. Verify hostname, port, and mail server firewall.';
 if(code==='EENVELOPE'||[550,551,553].includes(status))return 'SMTP rejected the sender or recipient. Verify mailbox and sender authorization.';
 if(code==='EMESSAGE')return 'SMTP rejected the message. Check the mail server submission policy.';
 return 'SMTP test failed for an unclassified reason. Ask the mail administrator to check server logs.';
}

// Internal-only delivery; the caller must resolve the recipient from an enrolled account.
export async function sendLoginCode(recipient,code,{get=env,createTransport=nodemailer.createTransport}={}){
 if(!email(recipient)||!/^\d{6}$/.test(code))throw Error('Invalid login message');
 const c=readMailConfig(get);
 const transport=createTransport({host:c.host,port:c.port,secure:c.port===465,requireTLS:c.port===587,auth:{user:c.user,pass:c.pass},tls:{rejectUnauthorized:true,minVersion:'TLSv1.2'},connectionTimeout:8000,greetingTimeout:8000,socketTimeout:12000,logger:false,debug:false,disableFileAccess:true,disableUrlAccess:true});
 try{const info=await transport.sendMail({from:c.from,to:recipient,subject:'Your ABACUS login code',text:'Your ABACUS login code is: '+code+'\n\nIt expires in 5 minutes and can only be used once. If you did not request it, ignore this email.'});if(!info.accepted?.length||info.rejected?.length)throw Error('Delivery rejected');}finally{transport.close();}
}
