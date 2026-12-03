import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createBackend} from '../server/backend.mjs';
const origin='http://localhost:8787';
function client(backend){let cookie='';return {get cookie(){return cookie;},async call(path,method='GET',body,headers={}) {const r=await backend.handle(new Request(origin+path,{method,headers:{origin,'content-type':'application/json',cookie,...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}));if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,body:await r.json(),headers:r.headers};}};}
const password='a long password for beta testing';
test('sessions, project ownership, version conflicts, persistence and logout revocation',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'tg-test-'));const file=join(dir,'store.sqlite');let backend=createBackend({file,origin});
 try{
 const a=client(backend),b=client(backend);
 assert.equal((await a.call('/api/projects')).status,401);
 assert.equal((await a.call('/api/auth/signup','POST',{email:'A@example.com',password:'short'})).status,400);
 const signup=await a.call('/api/auth/signup','POST',{email:'A@example.com',password});assert.equal(signup.status,201);assert.match(signup.headers.get('set-cookie'),/HttpOnly; SameSite=Lax/);
 assert.equal(signup.body.user.email,'a@example.com');assert.equal((await b.call('/api/auth/signup','POST',{email:'b@example.com',password})).status,201);
 assert.equal((await a.call('/api/auth/signup','POST',{email:'a@example.com',password})).status,409);
 const created=await a.call('/api/projects','POST',{name:'Channel One',niche:'Food',description:'Restaurant lessons'});assert.equal(created.status,201);const id=created.body.project.id;
 assert.equal((await b.call('/api/projects')).body.projects.length,0);
 assert.equal((await b.call('/api/projects/'+id)).status,404);
 assert.equal((await b.call('/api/projects/'+id,'PUT',{name:'Stolen',niche:'',description:'',version:1})).status,404);
 assert.equal((await a.call('/api/projects/'+id,'PUT',{name:'Updated',niche:'Food',description:'My brief',version:1})).body.project.version,2);
 assert.equal((await a.call('/api/projects/'+id,'PUT',{name:'Stale',niche:'',description:'',version:1})).status,409);
 const oldCookie=a.cookie;backend.close();backend=createBackend({file,origin});
 const restored=await backend.handle(new Request(origin+'/api/projects',{headers:{cookie:oldCookie}}));assert.equal((await restored.json()).projects[0].name,'Updated');
 const c=client(backend);assert.equal((await c.call('/api/auth/login','POST',{email:'a@example.com',password:'incorrect but long password'})).status,401);
 assert.equal((await c.call('/api/auth/login','POST',{email:'a@example.com',password})).status,200);
 const revoked=c.cookie;assert.equal((await c.call('/api/auth/logout','POST',{})).status,200);
 assert.equal((await backend.handle(new Request(origin+'/api/projects',{headers:{cookie:revoked}}))).status,401);
 assert.equal((await backend.handle(new Request(origin+'/api/projects',{headers:{cookie:oldCookie}}))).status,200);
 assert.equal(readFileSync(file).includes(Buffer.from(password)),false);
 }finally{backend.close();rmSync(dir,{recursive:true,force:true});}
});
test('rejects cross-site writes, missing origin, oversized body, malformed JSON and unauthenticated writes',async()=>{
 const backend=createBackend({file:':memory:',origin});try{
 const c=client(backend);
 assert.equal((await c.call('/api/auth/signup','POST',{email:'x@example.com',password},{origin:'https://evil.example'})).status,403);
 assert.equal((await backend.handle(new Request(origin+'/api/auth/logout',{method:'POST'}))).status,403);
 assert.equal((await c.call('/api/projects','POST',{name:'x',niche:'',description:''})).status,401);
 assert.equal((await c.call('/api/auth/signup','POST',{email:'x@example.com',password:'x'.repeat(20000)})).status,413);
 assert.equal((await backend.handle(new Request(origin+'/api/auth/login',{method:'POST',headers:{origin,'content-type':'application/json'},body:'{'}))).status,400);
 }finally{backend.close();}
});
test('session expiry, login rate limiting, production cookie and registration gate',async()=>{
 let time=Date.now();const backend=createBackend({file:':memory:',origin,now:()=>time});try{
 const c=client(backend);await c.call('/api/auth/signup','POST',{email:'expiry@example.com',password});time+=604800001;assert.equal((await c.call('/api/auth/session')).status,401);
 for(let i=0;i<10;i++)await c.call('/api/auth/login','POST',{email:'none@example.com',password});
 assert.equal((await c.call('/api/auth/login','POST',{email:'none@example.com',password})).status,429);
 }finally{backend.close();}
 assert.throws(()=>createBackend({file:':memory:',production:true}),/TG_PUBLIC_URL/);
 const prod=createBackend({file:':memory:',origin:'https://beta.example',production:true});try{const r=await prod.handle(new Request('https://beta.example/api/auth/signup',{method:'POST',headers:{origin:'https://beta.example','content-type':'application/json'},body:JSON.stringify({email:'prod@example.com',password})}));assert.equal(r.status,403);}finally{prod.close();}
 const secure=createBackend({file:':memory:',origin:'https://beta.example',production:true,signupEnabled:true});try{const r=await secure.handle(new Request('https://beta.example/api/auth/signup',{method:'POST',headers:{origin:'https://beta.example','content-type':'application/json'},body:JSON.stringify({email:'prod@example.com',password})}));assert.equal(r.status,201);assert.match(r.headers.get('set-cookie'),/; Secure/);}finally{secure.close();}
});
