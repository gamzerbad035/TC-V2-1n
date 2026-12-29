import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

const {outputFiles} = await build({
  stdin: {
    contents:`
      import {CooperativeReports} from "./components/cooperative/cooperative-reports";
      import {renderToStaticMarkup} from "react-dom/server";
      export {summary,previousPeriod,presets} from "./lib/reporting/records";
      export const render = props=>renderToStaticMarkup(<CooperativeReports {...props}/>);
    `,resolveDir:process.cwd(),loader:"tsx"
  },
  platform:"node",bundle:true,format:"esm",write:false,jsx:"automatic",
  banner:{js:'import {createRequire} from "node:module"; const require=createRequire(process.cwd()+"/package.json");'},
  plugins:[{name:"ui",setup(b){
    const mocks={
      "@/components/shared/navigation-link":'export default ({prefetch,...props})=><a {...props}/>',
      "./export-button":'export const ExportButton=({title})=><button>{title}</button>',
      "./cooperative-reports.css":""
    };
    b.onResolve({filter:/.*/},args=>Object.hasOwn(mocks,args.path)?{path:args.path,namespace:"test"}:null);
    b.onLoad({filter:/.*/,namespace:"test"},args=>({contents:mocks[args.path],loader:"tsx",resolveDir:process.cwd()}));
  }}]
});
const {summary,previousPeriod,presets,render}=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].text).toString("base64"));
const blank=()=>({mode:"live",members:[],entries:[],loans:[],balances:new Map()});
const period={from:"2026-01-01",to:"2026-12-29"};
const props={name:"Cedar Cooperative",period,today:period.to};
export function example(){
  const data=blank();
  const monthly=[12,18,13,21,28,19,30,23,31,28,36,42];
  monthly.forEach((n,i)=>{
    const created_at=new Date(Date.UTC(2026,i,10)).toISOString();
    for(let j=0;j<n;j++){
      data.members.push({status:j%5===0?"pending":j%11===0?"suspended":"active",created_at,full_name:"Private Name"});
      const entry={scope:"member",status:"completed",date:new Date(Date.UTC(2026,i,1+(j*3+i)%25)).toISOString()};
      data.entries.push({...entry,type:"deposit",amount:7800},{...entry,type:"loan_repayment",amount:2900},
        {...entry,type:"transfer",savings:"deposit",amount:4700});
      if(j%4===0)data.entries.push({...entry,type:"transfer",savings:"withdraw",amount:5200});
    }
    data.loans.push({status:i<8?"active":i<10?"overdue":i===10?"defaulted":"disbursed",balance:15000+(i%5)*1200,created_at});
  });
  return render({...props,data:summary(data,period,props.today)});
}
test("charts render from aggregates without private names, including empty and test modes",()=>{
  const html=example();
  for(const title of ["Member payments","Savings activity","Membership growth","Outstanding loans","Activity by weekday","Status mix","Figures behind the charts"])assert.ok(html.includes(title));
  assert.doesNotMatch(html,/Private Name|NaN|Infinity/);
  assert.match(html,/role="slider"/);
  const empty=render({...props,data:summary({...blank(),mode:"test"},period,props.today)});
  assert.match(empty,/No members registered/);
  assert.match(empty,/Test mode/);
  assert.doesNotMatch(empty,/NaN|Infinity|role="slider"/);
});
test("Lagos boundaries, equal comparison periods and current loan exposure reconcile",()=>{
  assert.equal(presets("2024-03-01")[0].from,"2024-02-01");
  assert.equal(previousPeriod({from:"",to:""},"2024-03-01"),null);
  const range={from:"2026-01-01",to:"2026-01-03"};
  const date="2025-12-31T23:00:00Z",before="2025-12-31T22:59:59Z";
  const entry={scope:"member",status:"completed",type:"deposit",date,amount:0.1};
  const loan={status:"active",balance:25.05,created_at:date};
  const data={...blank(),members:[{created_at:before,status:"active"},{created_at:date,status:"active"}],
    entries:[entry,{...entry,amount:0.2},{...entry,date:before,amount:70},{...entry,scope:"operating",amount:100}],
    loans:[loan,{...loan,status:"overdue",balance:10.01},{...loan,status:"pending"},{...loan,created_at:before}]};
  const result=summary(data,range,range.to);
  assert.deepEqual(result.previous,{from:"2025-12-29",to:"2025-12-31",registrations:1,deposits:70,repayments:0});
  assert.deepEqual(result.trend.map(r=>[r.date,r.deposits,r.registrationsToDate,r.applications]),[
    ["2026-01-01",0.3,1,3],["2026-01-02",0,1,0],["2026-01-03",0,1,0],
  ]);
  assert.equal(result.weekdays[3].count,2);
  assert.equal(result.stats.outstanding,35.06);
  assert.deepEqual(result.exposure,[{status:"active",count:1,amount:25.05},{status:"overdue",count:1,amount:10.01}]);
  assert.equal(result.stats.open,2);
  assert.equal(result.applications,3);
});
