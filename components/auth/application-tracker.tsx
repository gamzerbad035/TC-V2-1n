"use client";
import {useState} from "react";
import {useTurnstile} from "@/components/auth/turnstile";
import {draftFields} from "@/lib/application-draft";

export async function progress(email:string, value?:unknown,stage?:number){
  const body=value?{action:"save",email,snapshot:draftFields(value),stage}:{action:"track",email};
  const r=await fetch("/api/cooperative/registration-progress",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const result=await r.json();
  if(!r.ok) throw Error(result.error||"Please try again.");
  return result;
}

export function ApplicationTracker({draft,stage,initial="",onSent}:{draft?:unknown;stage?:number;initial?:string;onSent?:()=>void}){
  const bot=useTurnstile("signup");
  const [email,edit]=useState(initial), [code,enter]=useState(""),[sent,setSent]=useState(false);
  const [busy,wait]=useState(false), [message,show]=useState(""),[done,finish]=useState(false);
  const [result,setResult]=useState<{stage:number;snapshot:Record<string,string>;open:boolean;expires:string}|null>(null);
  async function submit(e:React.FormEvent){
    e.preventDefault();
    if(busy)return;
    wait(true); show("");
    try{
      const r=await fetch("/api/cooperative/registration-email",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({email,action:sent?"verify":"send",code,turnstileToken:bot.token})});
      const data=await r.json();
      if(!r.ok) throw Error(data.error||"Please retry.");
      if(!sent){onSent?.();setSent(true);bot.reset();return;}
      const loaded=await progress(email,draft,stage);
      if(loaded.registered){window.location.assign("/auth/registration-status");return;}
      if(draft)show("Draft saved for 14 days. Use Track application with this email to return.");
      else setResult(loaded);
      finish(true);
    }catch(err){show(err instanceof Error?err.message:"Please try again.");if(!sent)bot.reset();}
    finally{wait(false);}
  }
  return <form className="space-y-4 text-sm" onSubmit={submit}>
    {draft?<p>Save your plan and basic cooperative details for 14 days. This replaces the draft for this email. You’ll re-enter contact and legal details, upload documents and verify again.</p>
      :<p>Verify the administrator email you used to save or submit your application.</p>}
    {!done&&<>
      <label className="block font-medium">Administrator email
        <input className="mt-1 block w-full rounded-lg border p-3" type="email" required disabled={sent||busy} value={email} onChange={e=>edit(e.target.value)}/>
      </label>
      {sent?<label className="block">Enter the six-digit email code within 10 minutes
        <input autoFocus required className="mt-2 block w-full rounded-lg border p-3 tracking-widest" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>enter(e.target.value)}/>
      </label>:bot.field}
      <div className="flex flex-wrap gap-4">
        <button className="rounded-lg bg-blue-700 px-4 py-3 font-medium text-white disabled:opacity-50" disabled={busy||(!sent&&!bot.ready)}>{busy?"Please wait…":!sent?"Send email code":draft?"Verify and save":"Check application"}</button>
        {sent&&<button type="button" disabled={busy} onClick={()=>{setSent(false);enter("");show("");bot.reset()}}>Change email or resend</button>}
      </div>
    </>}
    {message&&<p role="status" className="rounded-lg bg-blue-50 p-3">{message}</p>}
    {result&&<div className="space-y-3 rounded-lg bg-blue-50 p-4">
      <strong>{result.snapshot.orgName||"New cooperative"}</strong>
      <p>Draft · Step {result.stage} of 5 · {result.snapshot.selectedPlan?.replace("_"," ")}</p>
      <p>Saved until {new Date(result.expires).toLocaleDateString("en-GB")}. Review your plan and profile, then re-enter private details and documents.</p>
      {result.open?<a className="inline-block font-semibold text-blue-700" href="/auth/register-org?resume=1">Resume application →</a>:<p>New registrations are currently paused.</p>}
    </div>}
  </form>
}
