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
