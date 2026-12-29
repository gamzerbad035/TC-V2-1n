import {crc32,deflateRawSync} from "node:zlib";
export const excelType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
// Minimal spreadsheet package. Keep every user-supplied string an inline string, never a formula.
const ns="http://schemas.openxmlformats.org/";
function archive(files:Record<string,string>){
  const local:Buffer[]=[],central:Buffer[]=[];
  let offset=0;
  for(const [name,text] of Object.entries(files)){
    const data=Buffer.from(text), compressed=deflateRawSync(data), path=Buffer.from(name);
    const header=Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);header.writeUInt16LE(8,8);
    header.writeUInt16LE(33,12);header.writeUInt32LE(crc32(data),14);
    header.writeUInt32LE(compressed.length,18);header.writeUInt32LE(data.length,22);
    header.writeUInt16LE(path.length,26);
    const dir=Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50);dir.writeUInt16LE(20,4);
    header.copy(dir,6,4);dir.writeUInt32LE(offset,42);
    local.push(header,path,compressed);central.push(dir,path);
    offset+=header.length+path.length+compressed.length;
  }
  const index=Buffer.concat(central),end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  for(const i of [8,10])end.writeUInt16LE(Object.keys(files).length,i);
  end.writeUInt32LE(index.length,12);end.writeUInt32LE(offset,16);
  return new Uint8Array(Buffer.concat([...local,index,end]));
}
function xml(v:string){
  return v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,"")
    .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}
export function workbook(rows:(string|number|null|undefined)[][]){
  if(rows.length>1048576)throw Error("Narrow the reporting period");
  const body=rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>{
    if(j>=26||String(v??"").length>32767)throw Error("Unsupported worksheet dimensions");
    const ref=String.fromCharCode(65+j)+(i+1);
    return '<c r="'+ref+'" '+(typeof v==="number"&&Number.isFinite(v)?'t="n"><v>'+v+'</v>':'t="inlineStr"><is><t xml:space="preserve">'+xml(String(v??""))+'</t></is>')+'</c>';
  }).join("")+'</row>').join("");
  const rel=(type:string,target:string)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+ns+'officeDocument/2006/relationships/'+type+'" Target="'+target+'"/></Relationships>';
  return archive({
    "[Content_Types].xml":'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels":rel("officeDocument","xl/workbook.xml"),
    "xl/_rels/workbook.xml.rels":rel("worksheet","worksheets/sheet1.xml"),
    "xl/workbook.xml":'<workbook xmlns="'+ns+'spreadsheetml/2006/main" xmlns:r="'+ns+'officeDocument/2006/relationships"><sheets><sheet name="CoovantaOS" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/worksheets/sheet1.xml":'<worksheet xmlns="'+ns+'spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="38" customWidth="1"/><col min="2" max="26" width="25" customWidth="1"/></cols><sheetData>'+body+'</sheetData></worksheet>'
  });
}