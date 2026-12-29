"use client";
import {useEffect,useState,type FormEvent} from "react";
import {Building2,Palette,ChartColumn,KeyRound} from "lucide-react";
import type {Workspace,Brand} from "@/lib/premium";
import {metrics} from "@/lib/reporting/premium";
import {Button} from "@/components/ui/button";

const endpoint="/api/cooperative/premium";
const styles="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm";
const box="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6";
const muted="text-sm leading-6 text-slate-600";
const tabs=[["Branches",Building2],["Branding",Palette],["Reports",ChartColumn],["API access",KeyRound]] as const;
async function read(){
  const r=await fetch(endpoint,{cache:"no-store"});
  const data=await r.json();
  if(!r.ok)throw Error(data.error);
  return data as Workspace;
}
export function PremiumTools({name}:{name:string}){
  const [reportBranch,setReportBranch]=useState("");
  const [tab,select]=useState(0),[data,set]=useState<Workspace>(),[busy,setBusy]=useState(false),
    [error,fail]=useState(""),[notice,say]=useState(""),[secret,reveal]=useState("");
  useEffect(()=>{let live=true;read().then(d=>{if(live)set(d)}).catch(()=>{if(live)fail("Could not load your settings. Refresh to retry.")});return()=>{live=false}},[]);
  async function save(body:Record<string,unknown>){
    if(busy)return false;
    setBusy(true);fail("");say("");reveal("");
    try{
      const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const value=await r.json();
      if(!r.ok){fail(value.error||"Could not save changes.");return false}
      if(value.secret)reveal(value.secret);
      if(body.action==="brand"||body.action==="resetBrand")window.dispatchEvent(new Event("cooperative-brand"));
      say(body.action==="branch"&&!body.id
        ? "Branch created. Choose Assign members, then select the people who belong here."
        : "Changes saved.");
      set(await read());
      return true;
    }catch{fail("Connection interrupted. Refresh to check the saved settings before retrying.");return false}
    finally{setBusy(false)}
  }
  return <div className="mt-6 space-y-5">
    <div className="flex flex-wrap gap-2 print:hidden">
      {tabs.map(([title,Icon],i)=><button key={title} aria-pressed={tab===i} disabled={busy} onClick={()=>{setReportBranch("");select(i);fail("");say("");reveal("")}}
        className={"flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium "+(tab===i?"border-blue-700 bg-blue-700 text-white":"bg-white text-slate-700 hover:bg-blue-50")}>
        <Icon size={16}/>{title}</button>)}
    </div>
    {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice&&<p role="status" className="text-sm text-emerald-800">{notice}</p>}
    {!data&&!error&&<p role="status">Loading your settings…</p>}
    {data&&<fieldset className="min-w-0" disabled={busy}>
      {tab===0&&<Branches data={data} save={save} report={id=>{setReportBranch(id);select(2);fail("");say("")}}/>}
      {tab===1&&<Branding key={JSON.stringify(data.brand)} name={name} saved={data.brand} save={save}/>}
      {tab===2&&<Reports data={data} initialBranch={reportBranch}/>}
      {tab===3&&<section className={box}>
        <h2 className="text-xl font-semibold">Membership summary API</h2>
        <p className={muted}>Read total members, active members, active branches and the time of the summary. This integration cannot read individual profiles or move funds.</p>
        <div className="space-y-2 rounded-xl bg-slate-950 p-4 font-mono text-sm text-white">
          <p className="break-all">GET {window.location.origin}/api/v1/cooperative/summary</p>
          <p className="break-all">Authorization: Bearer &lt;your server key&gt;</p>
        </div>
        <p className={muted}>Use your cooperative subdomain. The JSON response contains members, activeMembers, activeBranches and asOf. Keep the key on your server. Each key expires after 90 days.</p>
        {data.key&&<p className="text-sm">Key ending in <b>{data.key.suffix}</b> · Expiry {new Date(data.key.expires_at).toLocaleDateString("en-GB")}</p>}
        {secret&&<div className="space-y-2 rounded-xl bg-amber-50 p-4 text-sm">
          <p>Copy this key now. You cannot view it again.</p>
          <input aria-label="New API key" className={styles} readOnly value={secret} onFocus={e=>e.currentTarget.select()}/>
          <Button variant="outline" onClick={()=>reveal("")}>Hide key</Button>
        </div>}
        <div className="flex flex-wrap gap-2">
          <Button onClick={()=>{if(!data.key||confirm("Replace the current key? Existing integrations will stop working immediately."))void save({action:"issueKey"})}}>{data.key?"Rotate key":"Create read-only key"}</Button>
          {data.key&&<Button variant="outline" onClick={()=>{if(confirm("Revoke this key and stop its access immediately?"))void save({action:"revokeKey"})}}>Revoke key</Button>}
        </div>
      </section>}
    </fieldset>}
  </div>
}
type Save=(input:Record<string,unknown>)=>Promise<boolean>;
function Branches({data,save,report}:{data:Workspace;save:Save;report:(id:string)=>void}){
  const [target,setTarget]=useState("");
  function assignTo(id:string){
    setTarget(id);choose("none");search("");show(25);
    document.getElementById("branch-members")?.focus();
  }
  const [query,search]=useState(""),[filter,choose]=useState(""),[limit,show]=useState(25);
  const matched=data.people.filter(p=>(!filter||(p.branch||"none")===filter)&&
    (p.full_name+" "+p.member_id).toLowerCase().includes(query.trim().toLowerCase()));
  const active=data.branches.filter(b=>b.active);
  const destination=active.find(b=>b.id===target);
  const counts=new Map<string,number>();
  for(const person of data.people)counts.set(person.branch,1+(counts.get(person.branch)||0));
  return <div className="grid gap-5 xl:grid-cols-[minmax(310px,2fr)_3fr]">
    <section className={box}>
      <h2 className="text-lg font-semibold">Branches and chapters</h2>
      <form className="flex gap-2" onSubmit={async e=>{
        e.preventDefault();const form=e.currentTarget;
        if(await save({action:"branch",name:new FormData(form).get("name")})) {
          form.reset();search("");choose("none");show(25);setTarget("");
        }
      }}>
        <input className={styles} aria-label="Branch name" placeholder="Branch name" name="name" minLength={2} maxLength={80} required/>
        <Button>Add branch</Button>
      </form>
      {!data.branches.length&&<p className={muted}>Add your first branch, then assign members from the directory.</p>}
      {data.branches.map(b=><div key={b.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <div><b className="break-all text-sm">{b.name}</b><p className={muted}>{b.active?(counts.get(b.id)||0)+" members":"Archived"}</p></div>
        <div className="flex flex-wrap gap-3 text-sm font-medium text-blue-700">
          {b.active&&<>
            <button onClick={()=>assignTo(b.id)}>Assign members</button>
            <button onClick={()=>report(b.id)}>Activity report</button>
          </>}
          <button onClick={()=>{const name=prompt("Branch name",b.name);if(name&&name!==b.name)void save({action:"branch",id:b.id,name})}}>Rename</button>
          <button onClick={()=>void save({action:"status",id:b.id,active:!b.active})}>{b.active?"Archive":"Restore"}</button>
        </div></div>)}
      <p className={muted}>A member belongs to one branch at a time. Move all members before archiving a branch. Branches group records for reporting and do not change staff access.</p>
    </section>
    <section className={box}>
      <h2 id="branch-members" tabIndex={-1} className="scroll-mt-24 text-lg font-semibold">Member assignments · {matched.length}</h2>
      {destination
        ? <div className="flex items-center justify-between gap-3 rounded-lg bg-blue-50 p-3 text-sm">
            <p>Assign unassigned members to <strong>{destination.name}</strong>. Each assignment saves immediately.</p>
            <Button variant="outline" onClick={()=>{setTarget("");choose("");search("");show(25)}}>Done</Button>
          </div>
        : <p className={muted}>Choose a branch next to a member to assign or move them. Changes save immediately.</p>}
      <div className="flex flex-wrap gap-2 sm:flex-nowrap">
        <input className={styles} aria-label="Search members" placeholder="Search name or ID" value={query} onChange={e=>{search(e.target.value);show(25)}}/>
        <select disabled={!!destination} aria-label="Filter by branch" className={styles} value={filter} onChange={e=>{choose(e.target.value);show(25)}}>
          <option value="">All branches</option><option value="none">Unassigned</option>
          {active.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>
      {!matched.length&&<p className={muted}>{!data.people.length?"Add or import members from Membership first.":filter==="none"&&!query?"All members have a branch.":"No matching members."}</p>}
      {matched.slice(0,limit).map(person=><div key={person.id} className="grid gap-2 border-t pt-3 sm:grid-cols-2">
        <div className="break-words text-sm">{person.full_name}<p className="text-xs text-slate-500">{person.member_id}</p></div>
        {destination&&!person.branch
          ? <Button aria-label={"Assign "+person.member_id+" to "+destination.name} onClick={()=>void save({action:"assign",member:person.id,branch:destination.id})}>Assign</Button>
          : <select className={styles} aria-label={"Branch for "+person.member_id} value={person.branch} onChange={e=>void save({action:"assign",member:person.id,branch:e.target.value||null})}>
          <option value="">Unassigned</option>{active.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
        </select>}
      </div>)}
      {limit<matched.length&&<Button variant="outline" onClick={()=>show(limit+25)}>Show more</Button>}
    </section>
  </div>
}
function Branding({saved,name,save}:{saved:Brand|null;name:string;save:Save}){
  const [logo,setLogo]=useState(saved?.logo??null),[accent,color]=useState(saved?.accent??"#0055e7"),[error,fail]=useState("");
  return <section className={box}>
    <h2 className="text-lg font-semibold">Portal branding</h2>
    <p className={muted}>Show your cooperative name, accent and logo in the member and cooperative navigation. Your logo will be public on this subdomain.</p>
    <div className="flex items-center gap-3 rounded-xl border p-4">
      <img className="size-14 object-contain" alt="" src={logo||"/coovantaos-mark.png"}/>
      <strong className="break-words border-b-4 pb-2" style={{borderColor:accent}}>{name}</strong>
    </div>
    <label className="block text-sm font-medium">Logo · PNG, JPEG or WebP up to 512 KB
      <input type="file" className="mt-2 block max-w-full" accept="image/png,image/jpeg,image/webp" onChange={e=>{
        const file=e.target.files?.[0]; if(!file)return;
        if(file.size>524288){fail("Use an image under 512 KB.");return}
        fail("Reading image…");const reader=new FileReader();
        reader.onload=()=>{setLogo(String(reader.result));fail("")};reader.onerror=()=>fail("Could not read this image.");reader.readAsDataURL(file);
      }}/>
    </label>
    {error&&<p role="status" className={muted}>{error}</p>}
    <label className="flex items-center gap-3 text-sm">Accent colour<input type="color" value={accent} onChange={e=>color(e.target.value)}/>{accent}</label>
    <div className="flex flex-wrap gap-3">
      <Button disabled={!!error} onClick={()=>void save({action:"brand",accent,logo})}>Save branding</Button>
      {logo&&<Button variant="outline" onClick={()=>{setLogo(null);fail("")}}>Remove logo</Button>}
      {saved&&<Button variant="outline" onClick={()=>{if(confirm("Restore the CoovantaOS mark and colours?"))void save({action:"resetBrand"})}}>Restore defaults</Button>}
    </div>
  </section>
}

type Report={rows:(string|number)[][];meta:string[][];query:string};
function Reports({data,initialBranch}:{data:Workspace;initialBranch:string}){
  const [kind,change]=useState("activity"),[result,set]=useState<Report>(),[error,fail]=useState(""),[pending,wait]=useState(false);
  async function run(event:FormEvent<HTMLFormElement>){
    event.preventDefault();wait(true);fail("");set(undefined);
    const query=new URLSearchParams();
    new FormData(event.currentTarget).forEach((v,k)=>query.append(k,String(v)));
    try{
      const r=await fetch(endpoint+"/reports?"+query,{cache:"no-store"});
      const body=await r.json();
      if(!r.ok){fail(body.error);return}
      set({...body,query:query.toString()});
    }catch{fail("Could not load the report.")}finally{wait(false)}
  }
  return <section className={box}>
    <h2 className="text-lg font-semibold">Report builder</h2>
    <form onSubmit={run} onChange={()=>set(undefined)} className="space-y-4 print:hidden">
      <fieldset disabled={pending} className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <label>Report<select className={styles} name="kind" value={kind} onChange={e=>change(e.target.value)}>
          <option value="activity">Member activity</option>
          <option value="schedule">Regulatory review</option>
        </select></label>
        {kind==="activity"&&<label>Current branch<select className={styles} name="branch" defaultValue={initialBranch}>
          <option value="">All branches</option><option value="unassigned">Unassigned</option>
          {data.branches.filter(b=>b.active).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
        </select></label>}
        <label>From<input type="date" name="from" className={styles}/></label>
        <label>Through<input type="date" name="to" className={styles}/></label>
        {kind==="activity"?<div className="col-span-full grid gap-3 sm:grid-cols-2">
          {Object.entries(metrics).map(([key,label])=><label key={key} className="flex items-center gap-2"><input type="checkbox" name="field" value={key} defaultChecked/>{label}</label>)}
        </div>:<p className={"col-span-full "+muted}>Prepare a cooperative-wide trial balance of external operations for review. Reconcile this schedule with bank statements and the filing form required by your registrar.</p>}
        <Button type="submit">{pending?"Preparing…":"Run report"}</Button>
      </fieldset>
    </form>
    {error&&<p role="alert" className="text-red-800">{error}</p>}
    {result&&<>
      <div className="flex flex-wrap gap-3 print:hidden">
        <Button asChild><a href={endpoint+"/reports?"+result.query+"&format=xlsx"}>Download Excel</a></Button>
        <Button variant="outline" onClick={()=>window.print()}>Print or save PDF</Button>
      </div>
      <dl className="space-y-1 rounded-xl bg-slate-50 p-4 text-sm">{result.meta.map(([label,value])=><div className="grid gap-1 sm:grid-cols-[200px_auto]" key={label}><dt className="font-semibold">{label}</dt><dd>{value}</dd></div>)}</dl>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead className="bg-blue-50"><tr>{result.rows[0].map(v=><th key={v} className="p-3">{v}</th>)}</tr></thead>
        <tbody>{result.rows.slice(1).map((row,i)=><tr key={i} className="border-b">{row.map((v,j)=><td key={j} className="p-3 tabular-nums">{typeof v==="number"?v.toLocaleString("en-NG",{minimumFractionDigits:kind==="schedule"||String(row[0]).includes("NGN")?2:0}):v}</td>)}</tr>)}</tbody>
      </table></div>
    </>}
  </section>
}
