import { staffOwner } from "@/lib/staff-owner";
import { recordAdminEvent } from "@/lib/console/server";
import { hasPremium } from "@/lib/premium";
import { branchData } from "@/lib/premium-server";
import { createAdminClient } from "@/lib/supabase/server";
import { loadRecords, readRows } from "@/lib/reporting/load";
import { activity, schedule, metrics, type Metric } from "@/lib/reporting/premium";
import { day, period } from "@/lib/reporting/records";
import { workbook,excelType } from "@/lib/reporting/workbook";
import {walletMode} from "@/lib/cooperative-wallet";
export const dynamic="force-dynamic";
export async function GET(req:Request){
  const headers={"Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff"};
  const error=(error:string,status=400)=>Response.json({error},{status,headers});
  try {
    const actor=await staffOwner();
    if(!actor||!hasPremium(actor.organization))return error("Premium owner access required.",403);
    const org=actor.organizationId,q=new URL(req.url).searchParams;
    let range;
    try{range=period(q.get("from")||"",q.get("to")||day(Date.now()));
      if(range.to>day(Date.now())||(range.from&&range.from<"1900-01-01"))throw Error();
    }catch{return error("Choose a valid period up to today.")}
    const branch=q.get("branch")||"",kind=q.get("kind");
    let scope="All branches",rows:(string|number)[][],mode:string;
    if(kind==="activity"){
      const fields=Array.from(new Set(q.getAll("field")));
      if(!fields.length||fields.some(k=>!Object.hasOwn(metrics,k)))return error("Choose valid metrics.");
      const {branches,assignments}=await branchData(org);
      if(branch){
        scope=branch==="unassigned"?"Unassigned":branches.find(b=>b.id===branch)?.name??"";
        if(!scope)return error("Unknown branch.");
      }
      const data=await loadRecords(org,{loans:true});mode=data.mode;
      rows=[["Metric","Value"],...activity(data,range,fields as Metric[],assignments,branch)];
    }else if(kind==="schedule"&&!branch){
      mode=await walletMode(org);
      const entries=await readRows<Parameters<typeof schedule>[0][number]>(createAdminClient(),org,"coop_operations","seq,created_at,debit,credit,amount,financial_mode","seq");
      rows=schedule(entries,range,mode);
    }else return error("Choose a report.");
    const note=kind==="activity"?"Members grouped by current branch. Dates use registration, posting or loan origination.":"External operations register only. Credits reduce closing balances. Review against bank evidence and required filing forms.";
    const title=kind==="activity"?"Member activity":"Regulatory review · trial balance";
    const meta=[[title,actor.organization.name],["Scope",scope],["Mode",mode],["From (Lagos)",range.from||"Beginning"],["Through (Lagos)",range.to],["Basis",note]];
    if(q.get("format")==="xlsx"){
      const bytes=workbook([...meta,[],...rows]);
      await recordAdminEvent(req,actor,"premium.report_export","success",{kind,branch,mode,...range});
      return new Response(bytes,{headers:{...headers,"Content-Type":excelType,"Content-Disposition":'attachment; filename="CoovantaOS-'+kind+'-'+range.to+'.xlsx"'}});
    }
    return Response.json({rows,meta},{headers});
  }catch{return error("Could not reconcile the report. Refresh and retry.",503)}
}