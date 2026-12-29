"use client";
import {useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {planName,lagosDate} from "@/lib/platform-billing";

export type Adjustment={id:string;organization_id:string;old_plan:string;new_plan:string;created_at:string;notified_at:string|null;reason:string};
type Account={id:string;cooperative_id:string;subscription_plan:string|null;subscription_end_date:string|null;billing:string;scheduled_subscription_plan?:string|null};

export function PlanAdjustment({account:o,history}:{account:Account;history:Adjustment[]}){
  const router=useRouter(), requestId=useRef("");
  const [busy,wait]=useState(false),[notice,show]=useState(""),[target,choose]=useState("");
  const [confirmed,confirm]=useState(""),[reason,explain]=useState(""),[saved,complete]=useState(false);
  const [tier,cycle]=(o.subscription_plan||"").split("_");
  const tiers=["basic","standard","premium"];
  const eligible=o.billing==="Active"&&tiers.includes(tier)&&!!cycle&&!o.scheduled_subscription_plan;
  async function apply(retry?:string){
    if(busy)return;
    wait(true);show("");
    try{
      requestId.current ||= crypto.randomUUID();
      const r=await fetch("/api/super_admin/organizations/"+o.id+"/plan",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(retry?{retry}:{id:requestId.current,old:o.subscription_plan,end:o.subscription_end_date,
          target,reason,code:confirmed.trim()})});
      const result=await r.json();
      if(!r.ok)throw Error(result.error);
      if(!retry)complete(true);
      show((retry?"":"Plan updated. ")+(result.sent?"Owner email accepted for delivery.":"Owner email unconfirmed. Check delivery below."));
      router.refresh();
    }catch(err){show(err instanceof Error?err.message:"Refresh to check the account before trying again.")}
    finally{wait(false)}
  }
  return <div className="space-y-3 rounded-xl border bg-white p-4">
    <h3 className="font-semibold">Administrative plan changes</h3>
    {eligible&&!saved?<details>
      <summary className="cursor-pointer font-medium text-blue-700">Upgrade or downgrade</summary>
      <form className="mt-4 grid max-w-xl gap-4" onSubmit={e=>{e.preventDefault();void apply()}}>
        <p>Change access immediately for the rest of this term, ending {lagosDate(o.subscription_end_date)}. No payment or refund. The primary administrator will receive an email.</p>
        <label>New plan
          <select className="mt-1 block w-full rounded-lg border p-2" required value={target} onChange={e=>choose(e.target.value)}>
            <option value="">Select a plan</option>
            {tiers.filter(t=>t!==tier).map(t=><option key={t} value={t+"_"+cycle}>{planName(t+"_"+cycle)}</option>)}
          </select>
        </label>
        {target&&tiers.indexOf(target.split("_")[0])<tiers.indexOf(tier)&&<p className="rounded-lg bg-amber-50 p-3 text-amber-950">Higher-tier tools will become unavailable immediately. Existing records stay in place. {target.startsWith("basic")?"Basic allows 100 members and one owner seat.":"Standard allows 500 members and five seats."}</p>}
        <label>Internal reason
          <textarea required minLength={8} maxLength={500} className="mt-1 block w-full rounded-lg border p-2" value={reason} onChange={e=>explain(e.target.value)}/>
        </label>
        <label>Type <strong>{o.cooperative_id}</strong> to confirm
          <input required autoComplete="off" className="mt-1 block w-full rounded-lg border p-2" value={confirmed} onChange={e=>confirm(e.target.value)}/>
        </label>
        <button disabled={busy||!target||reason.trim().length<8||confirmed.trim()!==o.cooperative_id} className="w-fit rounded-lg bg-blue-700 px-4 py-2 font-medium text-white disabled:opacity-50">Apply change and notify owner</button>
      </form>
    </details>:!saved&&<p>Changes require an active paid term without a scheduled plan. Trial conversions and renewals use verified checkout.</p>}
    {notice&&<p role="status" className="rounded-lg bg-blue-50 p-3">{notice}</p>}
    {history.map(item=><div key={item.id} className="border-t pt-3">
      <strong>{planName(item.old_plan)} → {planName(item.new_plan)}</strong> · {lagosDate(item.created_at)}
      <p className="break-words py-1 text-slate-600">{item.reason}</p>
      {item.notified_at?"Owner notified":<button className="text-blue-700" disabled={busy} onClick={()=>apply(item.id)}>Check or retry owner email</button>}
    </div>)}
  </div>
}
