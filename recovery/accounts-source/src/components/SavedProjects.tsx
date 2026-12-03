import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/auth';
type Project = {id:string;name:string;niche:string;description:string;version:number;updatedAt:number};
export function SavedProjects() {
  const [projects,setProjects]=useState<Project[]>([]);
  const [selected,setSelected]=useState<Project|null>(null);
  const [name,setName]=useState('');const [niche,setNiche]=useState('');const [description,setDescription]=useState('');
  const [busy,setBusy]=useState(false);const [ready,setReady]=useState(false);const [message,setMessage]=useState('');const [error,setError]=useState('');
  async function load() {const data=await apiRequest<{projects:Project[]}>('/api/projects');setProjects(data.projects);setReady(true);}
  useEffect(()=>{void load().catch(()=>setError('Unable to load saved projects. Reload to try again.'));},[]);
  function choose(project:Project|null){setSelected(project);setName(project?.name||'');setNiche(project?.niche||'');setDescription(project?.description||'');setMessage('');setError('');}
  async function save(event:React.FormEvent){event.preventDefault();if(busy)return;setBusy(true);setError('');setMessage('');try{
    const result=await apiRequest<{project:Project}>(selected?`/api/projects/${selected.id}`:'/api/projects',{method:selected?'PUT':'POST',body:JSON.stringify({name,niche,description,...(selected?{version:selected.version}:{})})});
    choose(result.project);setMessage('Project saved on the server.');await load();
  }catch(e){setError(e instanceof Error?e.message:'Unable to save project.');}finally{setBusy(false);}}
  return <section className="mb-8 rounded-xl border border-border bg-card p-6">
    <div className="flex items-center justify-between gap-4"><h2 className="text-xl font-semibold">Your saved projects</h2><button type="button" className="rounded-lg border px-3 py-2" onClick={()=>choose(null)} disabled={busy}>New project</button></div>
    <p className="mt-2 text-sm text-muted-foreground">Save your channel idea and brief privately. This does not create a YouTube channel or generate a video.</p>
    <div className="mt-5 grid gap-6 md:grid-cols-2"><div>{!ready?<p>Loading projects…</p>:projects.length===0?<p className="text-sm text-muted-foreground">No saved projects yet. Create your first brief.</p>:<ul className="space-y-2">{projects.map(p=><li key={p.id}><button type="button" disabled={busy} className={'w-full rounded-lg border p-3 text-left '+(selected?.id===p.id?'border-primary':'border-border')} onClick={()=>choose(p)}><strong>{p.name}</strong><span className="block text-sm text-muted-foreground">{p.niche||'Niche not set'} · v{p.version}</span></button></li>)}</ul>}</div>
    <form onSubmit={save} className="space-y-3">
      <label className="block text-sm">Project name<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)} className="mt-1 w-full rounded-lg border bg-background p-2"/></label>
      <label className="block text-sm">Niche<input maxLength={200} value={niche} onChange={e=>setNiche(e.target.value)} className="mt-1 w-full rounded-lg border bg-background p-2"/></label>
      <label className="block text-sm">Channel brief<textarea maxLength={5000} rows={4} value={description} onChange={e=>setDescription(e.target.value)} className="mt-1 w-full rounded-lg border bg-background p-2"/></label>
      <button disabled={busy||!ready} className="rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground">{busy?'Saving…':selected?'Save changes':'Create project'}</button>
      {message&&<p role="status" className="text-sm text-primary">{message}</p>}{error&&<p role="alert" className="text-sm text-red-400">{error}</p>}
    </form></div>
  </section>;
}
