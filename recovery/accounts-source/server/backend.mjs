import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, createHash, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdirSync, chmodSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
const scrypt = promisify(scryptCallback);
const hash = value => createHash('sha256').update(value).digest('hex');
const COOKIE = 'tg_session';
const fault = (status, message) => Object.assign(new Error(message), { status });
export function createBackend({ file = process.env.TG_DATABASE_PATH || './data/tube-generator.sqlite', origin = process.env.TG_PUBLIC_URL, production = process.env.NODE_ENV === 'production', signupEnabled = process.env.TG_SIGNUP_ENABLED === 'true' || (!production && process.env.TG_SIGNUP_ENABLED !== 'false'), now = () => Date.now() } = {}) {
  if (production && !origin) throw new Error('TG_PUBLIC_URL is required in production.');
  if (origin && production && new URL(origin).protocol !== 'https:') throw new Error('TG_PUBLIC_URL must use HTTPS in production.');
  const expectedOrigin = origin ? new URL(origin).origin : null;
  if (file !== ':memory:') { file = resolve(file); mkdirSync(dirname(file), { recursive: true, mode: 0o700 }); }
  const db = new DatabaseSync(file);
  if (file !== ':memory:') chmodSync(file, 0o600);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),name TEXT NOT NULL,niche TEXT NOT NULL,description TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS projects_owner ON projects(user_id);
    CREATE TABLE IF NOT EXISTS rate_limits(bucket TEXT PRIMARY KEY,count INTEGER NOT NULL,expires_at INTEGER NOT NULL);`);
  function rateLimit(key, max) {
    db.prepare('DELETE FROM rate_limits WHERE expires_at <= ?').run(now());
    const bucket = hash(key);
    const row = db.prepare('INSERT INTO rate_limits(bucket,count,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count').get(bucket, now()+15*60*1000);
    if (row.count > max) throw fault(429, 'Too many attempts. Please try again in 15 minutes.');
  }
  function session(request) {
    const token = /(?:^|;\s*)tg_session=([a-f0-9]{64})(?:;|$)/.exec(request.headers.get('cookie') || '')?.[1];
    if (!token) return null;
    return db.prepare('SELECT u.id,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?').get(hash(token),now()) || null;
  }
  function cookie(token, age = 604800) { return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${production ? '; Secure' : ''}`; }
  function issue(user) {
    db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(now());
    const token = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(token),user.id,now()+604800000);
    return cookie(token);
  }
  async function body(request) {
    if (!request.headers.get('content-type')?.startsWith('application/json')) throw fault(415,'Use application/json.');
    const reader=request.body?.getReader(); let size=0; const chunks=[];
    if(reader) { while(true) { const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>16384){await reader.cancel();throw fault(413,'Request is too large.');}chunks.push(value); } }
    try { const value=JSON.parse(Buffer.concat(chunks).toString());if(!value||typeof value!=='object'||Array.isArray(value))throw 0;return value; }catch{throw fault(400,'Provide a valid JSON object.');}
  }
  const cleanProject = row => ({id:row.id,name:row.name,niche:row.niche,description:row.description,version:row.version,createdAt:row.created_at,updatedAt:row.updated_at});
  function fields(b) {
    const text=(key,max,required=false)=>{if(typeof b[key]!=='string'||b[key].length>max||(required&&!b[key].trim()))throw fault(400,`Invalid ${key}.`);return b[key].trim();};
    return {name:text('name',120,true),niche:text('niche',200),description:text('description',5000)};
  }
  function json(status,data,headers={}) { return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}}); }
  return { close:()=>db.close(), async handle(request) {
    const url=new URL(request.url);const path=url.pathname;const method=request.method;
    try {
      if(!['GET','HEAD'].includes(method)) {
        const source=request.headers.get('origin');
        if(!source || source !== (expectedOrigin || url.origin))throw fault(403,'Request origin rejected.');
      }
      if(path==='/api/health'&&method==='GET')return json(200,{ok:true,stage:'accounts-and-projects'});
      if(path==='/api/auth/session'&&method==='GET') {const user=session(request);return user?json(200,{user}):json(401,{error:'Sign in to continue.'});}
      if(['/api/auth/signup','/api/auth/login'].includes(path)&&method==='POST') {
        const b=await body(request);const email=typeof b.email==='string'?b.email.trim().toLowerCase():'';
        rateLimit('auth-global',200);rateLimit('auth:'+email,10);
        if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)throw fault(400,'Enter a valid email address.');
        if(typeof b.password!=='string'||b.password.length<12||Buffer.byteLength(b.password)>1024)throw fault(400,'Use a password of at least 12 characters (maximum 1024 bytes).');
        if(path.endsWith('signup')) {
          if(!signupEnabled)throw fault(403,'Registration is currently closed.');
          const salt=randomBytes(16).toString('hex');const derived=await scrypt(b.password,salt,64);
          const user={id:randomUUID(),email};
          try{db.prepare('INSERT INTO users VALUES(?,?,?,?)').run(user.id,email,`${salt}:${derived.toString('hex')}`,now());}
          catch(e){if(String(e.message).includes('UNIQUE'))throw fault(409,'Unable to register this address. Try signing in.');throw e;}
          return json(201,{user},{'Set-Cookie':issue(user)});
        }
        const row=db.prepare('SELECT * FROM users WHERE email=?').get(email);
        const [salt,stored]=(row?.password_hash || `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
        const derived=await scrypt(b.password,salt,64);
        if(!timingSafeEqual(derived,Buffer.from(stored,'hex'))||!row)throw fault(401,'Email or password is incorrect.');
        const user={id:row.id,email:row.email};return json(200,{user},{'Set-Cookie':issue(user)});
      }
      if(path==='/api/auth/logout'&&method==='POST') {
        const token=/(?:^|;\s*)tg_session=([a-f0-9]{64})(?:;|$)/.exec(request.headers.get('cookie')||'')?.[1];
        if(token)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(token));
        return json(200,{ok:true},{'Set-Cookie':cookie('',0)});
      }
      if(path==='/api/projects'||/^\/api\/projects\/[a-zA-Z0-9-]+$/.test(path)) {
        const user=session(request);if(!user)throw fault(401,'Sign in to continue.');
        const id=path.split('/')[3];
        if(!id&&method==='GET')return json(200,{projects:db.prepare('SELECT * FROM projects WHERE user_id=? ORDER BY updated_at DESC,id').all(user.id).map(cleanProject)});
        if(!id&&method==='POST') {
          rateLimit('projects:'+user.id,60);
          const b=fields(await body(request));const projectId=randomUUID();
          db.exec('BEGIN IMMEDIATE');
          try {
            if(db.prepare('SELECT count(*) AS count FROM projects WHERE user_id=?').get(user.id).count>=100)throw fault(409,'Project limit reached (100).');
            db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,1,?,?)').run(projectId,user.id,b.name,b.niche,b.description,now(),now());db.exec('COMMIT');
          }catch(e){db.exec('ROLLBACK');throw e;}
          return json(201,{project:cleanProject(db.prepare('SELECT * FROM projects WHERE id=? AND user_id=?').get(projectId,user.id))});
        }
        const row=id?db.prepare('SELECT * FROM projects WHERE id=? AND user_id=?').get(id,user.id):null;
        if(!row)throw fault(404,'Project not found.');
        if(method==='GET')return json(200,{project:cleanProject(row)});
        if(method==='PUT') {
          const b=await body(request);const values=fields(b);
          if(!Number.isSafeInteger(b.version)||b.version<1)throw fault(400,'A valid project version is required.');
          const result=db.prepare('UPDATE projects SET name=?,niche=?,description=?,version=version+1,updated_at=? WHERE id=? AND user_id=? AND version=?').run(values.name,values.niche,values.description,now(),id,user.id,b.version);
          if(!result.changes)throw fault(409,'This project changed. Reload before saving.');
          return json(200,{project:cleanProject(db.prepare('SELECT * FROM projects WHERE id=? AND user_id=?').get(id,user.id))});
        }
        throw fault(405,'Method not allowed.');
      }
      return json(404,{error:'Route not found.'});
    }catch(e){if(!e.status)console.error('Backend request failed:',e);return json(e.status||500,{error:e.status?e.message:'The request could not be completed.'},e.status===429?{'Retry-After':'900'}:{});}
  }};
}
let singleton;
export function handleApi(request){singleton ||= createBackend();return singleton.handle(request);}
