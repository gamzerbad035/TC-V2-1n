"use client";
import { useEffect,useState } from "react";
import type { Brand } from "@/lib/premium";

export function PortalMark({area,name}:{area:"Member"|"Cooperative";name:string}) {
  const [brand,set]=useState<Brand|null>(null);
  useEffect(()=>{
    let current=true;
    async function refresh(){
      try{
        const r=await fetch("/api/portal/brand",{cache:"no-store"});
        if(!r.ok)return;
        const {brand}=await r.json();
        if(current)set(brand);
      }catch{/* The portal remains available with the default mark. */}
    }
    void refresh();
    window.addEventListener("cooperative-brand",refresh);
    return ()=>{current=false;window.removeEventListener("cooperative-brand",refresh)};
  },[]);
  return <>
    <img src={brand?.logo||"/coovantaos-mark.png"} alt="" width={38} height={38} className="size-10 shrink-0 rounded-lg object-contain" />
    <span className="min-w-0">
      {brand?<span className="block max-w-[140px] truncate text-sm" title={name}>{name}</span>:<>Coovanta<span className="text-[#0055e7]">OS</span></>}
      <span className="block text-[10px] font-medium uppercase tracking-[.18em] text-slate-500">{area}</span>
      {brand&&<span className="mt-1 block h-1 w-12 rounded-full" style={{backgroundColor:brand.accent}}/>}
    </span>
  </>
}