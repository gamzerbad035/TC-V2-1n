import {accounts,type Account} from "@/lib/operations/model";
import {day,within,summary,type Period,type Records} from "./records";
export const metrics={
  registrations:"Members registered",active:"Currently active among registrations",
  deposits:"Completed deposits (NGN)",repayments:"Loan repayments (NGN)",
  open:"Open loans originated",outstanding:"Outstanding today on those loans (NGN)",
  completed:"Posted member entries",pending:"Pending member entries"
};
export type Metric=keyof typeof metrics;
export function activity(data:Records,range:Period,fields:Metric[],branches:Map<string,string>,branch?:string){
  const people=data.members.filter(m=>!branch||(branches.get(m.id)??"unassigned")===branch);
  const ids=new Set(people.map(m=>m.id)),codes=new Set(people.map(m=>m.member_id));
  const stats=summary({...data,members:people,loans:data.loans.filter(l=>ids.has(l.member_id)),
    entries:data.entries.filter(e=>!branch||(e.scope==="member"&&codes.has(e.code)))},range).stats;
  return fields.map(key=>[metrics[key],stats[key]]);
}
type Posting={created_at:string;financial_mode:string;debit:Account|null;credit:Account|null;amount:number};
export function schedule(events:Posting[],range:Period,mode:string){
  const line=()=>({opening:0,debit:0,credit:0});
  const values=new Map(Object.keys(accounts).map(k=>[k,line()]));
  for(const event of events){
    if(event.financial_mode!==mode||(!event.debit&&!event.credit))continue;
    const date=day(event.created_at);
    if(range.to&&date>range.to)continue;
    const debit=values.get(event.debit??""),credit=values.get(event.credit??"");
    const amount=Number(event.amount);
    if(!debit||!credit||!Number.isSafeInteger(amount)||amount<=0)throw Error("Invalid ledger");
    if(range.from && date<range.from){debit.opening+=amount;credit.opening-=amount;}
    else if(within(event.created_at,range)){debit.debit+=amount;credit.credit+=amount}
  }
  const total=line();
  const rows=Array.from(values,([key,v])=>{
    total.opening+=v.opening;total.debit+=v.debit;total.credit+=v.credit;
    return [accounts[key as Account],v.opening/100,v.debit/100,v.credit/100,(v.opening+v.debit-v.credit)/100];
  });
  if(total.opening!==0||total.debit!==total.credit||!Number.isSafeInteger(total.debit)||
    rows.some(row=>row.slice(1).some(x=>!Number.isSafeInteger(Math.round(Number(x)*100)))))throw Error("Unbalanced register");
  return [["Account (NGN)","Opening","Debits","Credits","Closing"],...rows,["Total",0,total.debit/100,total.credit/100,0]];
}
