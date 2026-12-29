"use client";
import { useState } from "react";
import { ChartColumn, ChartLine, ChevronLeft, ChevronRight } from "lucide-react";
import { money, type summary } from "@/lib/reporting/records";

export type Report = ReturnType<typeof summary>;
type Point = Report["trend"][number];
type Series = { key: Exclude<keyof Point,"date">; name: string; color: string };
const blue = "#175be9", green = "#008676", violet = "#7653d7", orange = "#d58119";
const palette = [blue,green,violet,orange,"#ca4462","#5289ae"];
const compact = new Intl.NumberFormat("en-NG",{notation:"compact",maximumFractionDigits:2});
function label(value: string) {
  if(value.length===4) return value;
  return new Date(value).toLocaleDateString("en-GB", {
    timeZone:"UTC",month:"short",...(value.length===7?{year:"2-digit"}:{day:"numeric"}),
  });
}
function Empty({children}:{children:React.ReactNode}){
  return <p className="cr-empty">{children}</p>;
}

export function TrendChart({title,subtitle,rows,series,amounts=false,area=false,empty}:{
  title:string; subtitle:string; rows:Point[]; series:Series[]; amounts?:boolean; area?:boolean; empty:string;
}){
  const [lines,setLines]=useState(area);
  const [selected,select]=useState(rows.length-1);
  const index=Math.max(0,Math.min(selected,rows.length-1));
  const n=rows.length;
  const max=rows.reduce((m,row)=>Math.max(m,...series.map(s=>row[s.key])),0);
  const unit=Math.pow(10,Math.floor(Math.log10((max||1)/4)));
  const step=Math.max(amounts?0.01:1,Math.ceil(max/4/unit)*unit);
  const ceiling=4*step;
  const x=(i:number)=>100*(i+.5)/n;
  const amount=(v:number)=>amounts?money(v):v.toLocaleString("en-NG");
  const marker=(i:number)=>i===0?0:i===n-1?100:x(i);
  const labels=Array.from(new Set([0,Math.floor((n-1)/3),Math.round(2*(n-1)/3),n-1])).filter(i=>i>=0);
  const current=rows[index];
  const description=current?[current.date,...series.map(s=>s.name+" "+amount(current[s.key]))].join(", "):"";
  return <section className="cr-panel">
    <div className="cr-between">
      <h2>{title}</h2>
      {max>0&&<div className="cr-segment cr-actions" role="group" aria-label={title+" chart style"}>
        {[false,true].map(line=>{
          const Icon=line?ChartLine:ChartColumn;
          return <button type="button" key={String(line)} aria-label={line?"Line graph":"Bar chart"}
            title={line?"Line graph":"Bar chart"} aria-pressed={lines===line} onClick={()=>setLines(line)}><Icon size={16}/></button>
        })}
      </div>}
    </div>
    <p className="cr-note">{subtitle}</p>
    {!max?<Empty>{empty}</Empty>:<>
      <div className="cr-legend">{series.map(s=><span key={s.key}><i style={{background:s.color}}/>{s.name}</span>)}</div>
      <div className="cr-plot" role="group" aria-label={title}>
        {[0,1,2,3,4].map(i=><div className="cr-rule" style={{bottom:i*25+"%"}} key={i}>
          <span>{amounts&&i?"₦":""}{compact.format(i*step)}</span>
        </div>)}
        {lines&&n>1?<svg viewBox="0 0 100 100" preserveAspectRatio="none" className="cr-lines" aria-hidden="true">
          {series.map(s=>{
            const path=rows.map((row,i)=>(i?"L":"M")+x(i)+" "+(100-100*row[s.key]/ceiling)).join(" ");
            return <g key={s.key}>
              <path fill={s.color} fillOpacity=".075" d={path+" L"+x(n-1)+" 100 L"+x(0)+" 100 Z"}/>
              <path fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" d={path}/>
            </g>
          })}
        </svg>:<div className="cr-columns" aria-hidden="true">
          {rows.map(row=><div key={row.date}>{series.map(s=><i key={s.key} style={{
            background:s.color,height:(100*row[s.key]/ceiling)+"%",minHeight:row[s.key]?2:0
          }}/>)}</div>)}
        </div>}
        <div className="cr-guide" style={{left:x(index)+"%"}} aria-hidden="true">
          {lines&&n>1&&series.map(s=><i key={s.key} style={{bottom:(100*current[s.key]/ceiling)+"%",background:s.color}}/>)}
        </div>
        {labels.map(i=><span key={i} className="cr-tick" style={{
          left:(n===1?50:marker(i))+"%",transform:n===1||i!==0&&i!==n-1?"translateX(-50%)":i===0?"none":"translateX(-100%)"
        }}>{label(rows[i].date)}</span>)}
        {n>1&&<div className="cr-picker cr-actions" tabIndex={0} role="slider" aria-label={title+" period"}
          aria-valuemin={1} aria-valuemax={n} aria-valuenow={index+1} aria-valuetext={description}
          onKeyDown={e=>{
            const target:Record<string,number>={ArrowLeft:index-1,ArrowDown:index-1,ArrowRight:index+1,ArrowUp:index+1,Home:0,End:n-1};
            if(Object.hasOwn(target,e.key)){e.preventDefault();select(Math.max(0,Math.min(n-1,target[e.key])))}
          }}
          onPointerMove={e=>{if(e.pointerType==="mouse"||e.buttons===1){
            const rect=e.currentTarget.getBoundingClientRect();
            select(Math.max(0,Math.min(n-1,Math.floor(n*(e.clientX-rect.left)/rect.width))));
          }}}
          onClick={e=>{
            const rect=e.currentTarget.getBoundingClientRect();
            select(Math.max(0,Math.min(n-1,Math.floor(n*(e.clientX-rect.left)/rect.width))));
          }}/>}
      </div>
      <div className="cr-inspect">
        <div className="cr-inline">
          {n>1&&<button type="button" className="cr-actions" aria-label={"Earlier period for "+title} disabled={!index} onClick={()=>select(index-1)}><ChevronLeft size={16}/></button>}
          <strong>{current.date.length===10?label(current.date)+" "+current.date.slice(0,4):label(current.date)}</strong>
          {n>1&&<button type="button" className="cr-actions" aria-label={"Later period for "+title} disabled={index===n-1} onClick={()=>select(index+1)}><ChevronRight size={16}/></button>}
        </div>
        {series.map(s=><span key={s.key}><i style={{background:s.color}}/>{s.name} <b>{amount(current[s.key])}</b></span>)}
      </div>
    </>}
  </section>
}

export function ReportVisuals({data}:{data:Report}){
  const {trend,stats,exposure,weekdays}=data;
  const groups={Members:data.memberStatus,Loans:data.loanStatus,Transactions:data.entryStatus};
  const [view,setView]=useState<keyof typeof groups>("Members");
  const segments=groups[view];
  const count=segments.reduce((a,b)=>a+b.value,0);
  const largest=Math.max(...weekdays.map(d=>d.count));
  const interval=trend[0]?.date.length===4?"Yearly":trend[0]?.date.length===7?"Monthly":"Daily";
  const risk=exposure.filter(r=>["overdue","defaulted"].includes(r.status)).reduce((sum,r)=>sum+Math.round(r.amount*100),0)/100;
  const [growth,setGrowth]=useState(true);
  return <>
    <div className="cr-grid cr-main">
      <TrendChart title="Member payments" subtitle={interval+" · Completed member wallet entries"} rows={trend} amounts
        series={[{key:"deposits",name:"Net deposits",color:blue},{key:"repayments",name:"Loan repayments",color:green}]}
        empty="No completed deposits or loan repayments in this period."/>
      <section className="cr-panel">
        <div className="cr-between">
          <h2>Status mix</h2>
          <select className="cr-control cr-actions" aria-label="Status breakdown" value={view}
            onChange={e=>setView(e.target.value as keyof typeof groups)}>
            {Object.keys(groups).map(k=><option key={k}>{k}</option>)}
          </select>
        </div>
        <p className="cr-note">{view==="Transactions"?"Member wallet entries":view==="Loans"?"Loans created":"Members registered"} in this period</p>
        {!count?<Empty>No {view.toLowerCase()} in this period.</Empty>:<>
          <div className="cr-ring">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              {segments.map((s,i)=>{
                const pct=100*s.value/count;
                const start=segments.slice(0,i).reduce((a,b)=>a+b.value,0)*100/count;
                return <circle key={s.name} cx="60" cy="60" r="51" fill="none" strokeWidth="14" pathLength="100"
                  stroke={palette[i%palette.length]} strokeDasharray={String(pct-(count===s.value?0:Math.min(.65,pct/8)))+" 100"} strokeDashoffset={-start}/>
              })}
            </svg>
            <div><strong>{compact.format(count)}</strong><small>{view}</small></div>
          </div>
          <ul className="cr-status">{segments.map((s,i)=><li key={s.name}>
            <span><i style={{background:palette[i%palette.length]}}/>{s.name}</span>
            <span>{Number((100*s.value/count).toFixed(1))}%</span><b>{s.value.toLocaleString("en-NG")}</b>
          </li>)}</ul>
        </>}
      </section>
    </div>
    <div className="cr-grid">
      <TrendChart title="Savings activity" amounts rows={trend}
        subtitle={interval+" · Personal savings and programme movements"}
        series={[{key:"saved",name:"Added",color:green},{key:"released",name:"Released",color:orange}]}
        empty="No completed savings additions or releases in this period."/>
      <div className="cr-growth">
        <TrendChart key={String(growth)} title={growth?"Membership growth":"New activity"} rows={trend} area
          subtitle={growth?"Cumulative registrations within the selected dates":interval+" · Registrations and loan applications"}
          series={growth?[{key:"registrationsToDate",name:"Registered so far",color:violet}]:
            [{key:"registrations",name:"Registrations",color:violet},{key:"applications",name:"Loan applications",color:blue}]}
          empty={growth?"No members registered in this period.":"No registrations or loan applications in this period."}/>
        <button className="cr-text-button cr-actions" type="button" onClick={()=>setGrowth(v=>!v)}>
          {growth?"Compare registrations with loan applications":"Show cumulative registrations"}
        </button>
      </div>
    </div>
    <div className="cr-grid">
      <section className="cr-panel">
        <div className="cr-between"><h2>Outstanding loans</h2><span className="cr-badge">{stats.open} open</span></div>
        <p className="cr-note">Current balances on loans created in this period</p>
        {!stats.open?<Empty>No open loans were created in this period.</Empty>:<>
          <ul className="cr-exposure">{exposure.map(row=><li key={row.status}>
            <div className="cr-between"><span>{row.status} · {row.count}</span><b>{money(row.amount)}</b></div>
            <div className="cr-track"><div style={{width:(stats.outstanding>0?Math.min(100,100*row.amount/stats.outstanding):0)+"%",
              background:row.status==="defaulted"?"#be3658":row.status==="overdue"?orange:row.status==="active"?blue:green}}/></div>
          </li>)}</ul>
          <div className="cr-callout"><span>Overdue and defaulted balances</span><strong>{money(risk)}</strong></div>
        </>}
      </section>
      <section className="cr-panel">
        <div className="cr-between"><h2>Activity by weekday</h2><span className="cr-badge">{stats.completed.toLocaleString("en-NG")} completed</span></div>
        <p className="cr-note">Completed member wallet entries by day of the week · WAT</p>
        {!largest?<Empty>No completed member wallet entries in this period.</Empty>:
        <ul className="cr-week">{weekdays.map(d=><li key={d.name} title={d.name+" · "+d.count}>
          <b>{d.count.toLocaleString("en-NG")}</b>
          <div style={{height:(120*d.count/largest)+"px",background:d.count===largest?blue:"#9fbeff"}}/>
          <span>{d.name}</span>
        </li>)}</ul>}
      </section>
    </div>
  </>
}
