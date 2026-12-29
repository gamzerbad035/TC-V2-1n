"use client";
import { useState } from "react";
import { ArrowUpRight, Printer, Users, Landmark, ArrowDownLeft, Wallet, CalendarDays } from "lucide-react";
import Link from "@/components/shared/navigation-link";
import { ExportButton } from "./export-button";
import { money, presets, type Period } from "@/lib/reporting/records";
import { ReportVisuals, type Report } from "./report-charts";
import "./cooperative-reports.css";

const date = (iso:string) => new Date(iso).toLocaleDateString("en-GB",{
  day:"numeric",month:"short",year:"numeric",timeZone:"UTC",
});
function Comparison({now,before}:{now:number;before:number}){
  if(!before)return <small>{now?"No activity in prior period":"Unchanged from prior period"}</small>;
  const change = (now-before)*100/before;
  const value = Math.abs(change).toLocaleString("en-NG",{maximumFractionDigits:1});
  return <small><b className="cr-delta">{change>0?"+":change<0?"−":""}{value==="0"&&change?"<0.1":value}%</b> vs prior period</small>
}
export function CooperativeReports({data,period,name,today}:{
  data:Report;period:Period;name:string;today:string;
}){
  const [type,choose]=useState("summary");
  const {stats,previous,trend}=data;
  const net=(Math.round(data.savingsIn*100)-Math.round(data.savingsOut*100))/100;
  return <article className="cr" data-report="">
    <header className="cr-between">
      <div>
        <h1>Reports</h1>
        <p className="cr-note">{name} · {period.from?date(period.from):"Beginning"} – {date(period.to||today)} · WAT</p>
      </div>
      <div className="cr-inline cr-downloads cr-actions">
        <select aria-label="Export dataset" className="cr-control" value={type} onChange={e=>choose(e.target.value)}>
          <option value="summary">Summary</option>
          <option value="members">Member directory</option>
          <option value="loans">Loan records</option>
          <option value="member-transactions">Member transactions</option>
          <option value="transactions">All wallet entries</option>
          <option value="report">Full report</option>
        </select>
        <ExportButton type={type} period={period} mode={data.mode} title="CSV"/>
        <ExportButton type={type} period={period} mode={data.mode} excel title="Excel"/>
        <button type="button" className="cr-control" aria-label="Print report or save as PDF" title="Print or save as PDF" onClick={()=>window.print()}><Printer size={17}/></button>
      </div>
    </header>
    {data.mode==="test"&&<p className="cr-warning">Test mode · Wallet figures are simulated. Member registrations and loan records belong to the cooperative.</p>}
    <form method="get" className="cr-between cr-filter cr-actions">
      <nav className="cr-segment" aria-label="Quick date filters">
        {presets(today).map(p=><Link key={p.label} prefetch={false}
          aria-current={p.from===period.from&&p.to===period.to?"page":undefined}
          href={"/auth/cooperative/reports"+(p.from?"?from="+p.from+"&to="+p.to:"")}>{p.label}</Link>)}
      </nav>
      <div className="cr-inline cr-dates">
        {(["from","to"] as const).map(k=><label key={k}>
          {k==="from"?"From":"To"}
          <input name={k} className="cr-control" type="date" defaultValue={period[k]} min="1900-01-01" max={today}/>
        </label>)}
        <button className="cr-control" type="submit"><CalendarDays size={15}/> Apply</button>
      </div>
    </form>
    {previous&&<p className="cr-compare">Compared with {date(previous.from)} – {date(previous.to)} · Previous period of equal length</p>}
    <dl className="cr-metrics">
      {([
        {key:"deposits",label:"Member deposits",note:"Completed credits after fees",icon:ArrowDownLeft},
        {key:"repayments",label:"Loan repayments",note:"From member wallets",icon:Wallet},
        {key:"registrations",label:"Registrations",note:stats.active+" currently active",icon:Users},
        {key:"outstanding",label:"Outstanding now",note:stats.open+" open loans created in range",icon:Landmark},
      ] as const).map(({key,label,note,icon:Icon})=><div key={key}>
        <dt className="cr-between">{label}<Icon size={18}/></dt>
        <dd>{key==="registrations"?stats[key].toLocaleString("en-NG"):money(stats[key])}</dd>
        <dd>{note}</dd>
        {previous&&key!=="outstanding"&&<dd><Comparison now={stats[key]} before={previous[key]}/></dd>}
      </div>)}
    </dl>
    <div className="cr-totals">
      <div><span>Savings added</span><strong>{money(data.savingsIn)}</strong></div>
      <div><span>Savings released</span><strong>{money(data.savingsOut)}</strong></div>
      <div><span>Net savings movement</span><strong>{money(net)}</strong></div>
      <div><span>Loan applications</span><strong>{data.applications.toLocaleString("en-NG")}</strong></div>
    </div>
    <ReportVisuals data={data}/>
    <details className="cr-panel">
      <summary>Figures behind the charts</summary>
      <p className="cr-note">Wallet entries use posting dates. Registrations and loans use creation dates. Current loan balances and statuses can change after the selected dates.</p>
      <div className="cr-scroll" tabIndex={0} role="region" aria-label="Chart data">
        <table>
          <thead><tr>{["Period (WAT)","Deposits","Repayments","Savings added","Released","Registrations","Cumulative","Applications"].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>{trend.map(r=><tr key={r.date}><th scope="row">{r.date}</th>
            <td>{money(r.deposits)}</td><td>{money(r.repayments)}</td><td>{money(r.saved)}</td><td>{money(r.released)}</td>
            <td>{r.registrations}</td><td>{r.registrationsToDate}</td><td>{r.applications}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>
    <nav aria-label="Related records" className="cr-inline cr-links cr-actions">
      {[["Members","members"],["Loan applications","applications"],["Member transactions","deposits"],["Activity history","audit-logs"]].map(([t,path])=>
        <Link key={path} href={"/auth/cooperative/"+path}>{t}<ArrowUpRight size={15}/></Link>)}
    </nav>
  </article>
}
