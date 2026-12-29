const fields = ["selectedPlan","orgName","portalSubdomain","orgType","yearEstablished","primarySector","state","country","registrationType"] as const;

// Both client and server use the same allowlist. Never serialize the full form.
export function draftFields(value:unknown) {
  const out:Record<string,string> = {};
  if(value && typeof value==="object" && !Array.isArray(value)){
    for(const key of fields) {
      const v=(value as Record<string,unknown>)[key];
      if(typeof v==="string" && v.length<=200) out[key]=v.trim();
    }
  }
  return out;
}
