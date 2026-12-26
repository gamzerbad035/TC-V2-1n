// Explicit, sandbox-only connectivity check. Opens no browser and supplies no identity.
if (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'feat/cooperative-verification') process.exit(0);
const key=process.env.PREMBLY_SANDBOX_SECRET_KEY?.trim();
const workflow_id=process.env.PREMBLY_SANDBOX_WORKFLOW_ID?.trim();
if(!key?.startsWith('test_sk_')||!workflow_id?.startsWith('wf_'))throw Error('Prembly sandbox configuration missing');
const headers={'X-API-Key':key,'Content-Type':'application/json'};
const base='https://api.prembly.com/api/v1/workflows/sessions/';
async function request(path,body) {
 const r=await fetch(base+path,{headers,redirect:'error',method:body?'POST':'GET',body:body&&JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 console.info('Prembly sandbox HTTP',r.status);
 const result=await r.json();
 if(!r.ok||result.status!==true||!result.data) throw Error('Prembly sandbox request failed');
 return result.data;
}
const start=await request('initiate/',{workflow_id,first_name:'Test',last_name:'Applicant',email:'sandbox@example.com'});
const link=new URL(start.session_url||start.link);
console.info('Prembly sandbox host',link.protocol,link.hostname,'id format',typeof start.session_id,String(start.session_id).length, 'keys',Object.keys(start).filter(k=>/^[a-z_]+$/.test(k)).join(','));
if(!/^[-a-zA-Z0-9_]{1,180}$/.test(start.session_id))throw Error('Unexpected sandbox identifier');
const status=await request(encodeURIComponent(start.session_id)+'/');
console.info('Prembly sandbox status schema',Object.keys(status).filter(k=>/^[a-z_]+$/.test(k)).join(','),'state',/^[a-z_]+$/.test(status.status)?status.status:'unknown');
