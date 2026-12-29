"use client";
import { useRouter } from "next/navigation";
import { Copy, Globe2, LockKeyhole } from "lucide-react";
import { BASE_DOMAIN, validCooperativeSubdomain } from "@/lib/cooperative-domain-policy";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
export function CooperativePortalEditor({
  id,
  subdomain,
  status,
}: {
  id: string;
  subdomain: string;
  status: string;
}) {
  const router = useRouter();
  const [savedAddress, setSavedAddress] = useState(subdomain || "");
  const [editing, edit] = useState(false);
  const [confirmation, confirm] = useState("");
  const ready = ["active","approved"].includes(status);
  const address = savedAddress+"."+BASE_DOMAIN;
  const [value, setValue] = useState(subdomain || ""),
    [reason, setReason] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const valid = validCooperativeSubdomain(value) && savedAddress !== value &&
    reason.trim().length >= 10 && savedAddress && confirmation === savedAddress;
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!valid || busy) {
      setMessage("Enter a valid cooperative subdomain.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch(`/api/super_admin/organizations/${id}/portal`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subdomain: value, reason, previous: confirmation }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      edit(false);
      confirm("");
      setSavedAddress(value);
      router.refresh();
      setReason("");
      setMessage(
        "Cooperative address updated. Share the new address with its administrator.",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-5 rounded-2xl border bg-white p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Globe2 size={20} className="text-blue-700"/>Cooperative portal</h2>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
        <div className="min-w-0">
          <p className="mb-1 text-xs text-slate-600">{ready?"Current sign-in address":status==="pending"?"Reserved until approval":"Portal inactive"}</p>
          <p className="break-all font-medium">{savedAddress?address:"Address unavailable"}</p>
        </div>
        {savedAddress&&<Button variant="outline" onClick={async()=>{
          try{await navigator.clipboard.writeText("https://"+address);setMessage("Address copied.")}
          catch{setMessage("Select the address to copy it manually.")}
        }}><Copy size={16}/> Copy address</Button>}
      </div>
      <p className="flex items-start gap-2 text-sm leading-6 text-slate-600">
        <LockKeyhole className="mt-1 size-4 shrink-0"/>Only platform administrators can change this address. The previous address stays reserved. Members and staff will need the new link.
      </p>
      {!editing ? <Button variant="outline" disabled={!savedAddress} onClick={()=>{
        setValue(savedAddress);setReason("");confirm("");setMessage("");edit(true);
      }}>Change portal address</Button> : (
        <form onSubmit={save}>
          <fieldset disabled={busy} className="max-w-xl space-y-4">
            <div className="space-y-2">
              <Label htmlFor="portal-address">New subdomain</Label>
              <Input id="portal-address" autoComplete="off" required minLength={3} maxLength={40} value={value}
                onChange={e=>setValue(e.target.value.trim().toLowerCase())}/>
              <p className="break-all text-sm text-slate-600">{!validCooperativeSubdomain(value)
                ? "Choose an available name of 3–40 characters starting with a letter."
                : value===savedAddress ? "Enter a different subdomain." : "New address · "+value+"."+BASE_DOMAIN}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="portal-change-reason">Reason for the change</Label>
              <Input id="portal-change-reason" value={reason} onChange={e=>setReason(e.target.value)} required minLength={10} maxLength={1000}/>
              <p className="text-xs text-slate-600">Use at least 10 characters. This reason is recorded in the portal history.</p>
            </div>
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-sm">Saving will immediately replace the sign-in address.</p>
              <Label htmlFor="confirm-portal" className="block break-words">Type the current subdomain <strong>{savedAddress}</strong> to confirm</Label>
              <Input id="confirm-portal" className="bg-white" autoComplete="off" required value={confirmation} onChange={e=>confirm(e.target.value)}/>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={!valid||busy}>{busy?"Saving…":"Replace address"}</Button>
              <Button type="button" variant="outline" onClick={()=>{edit(false);setMessage("")}}>Cancel</Button>
            </div>
          </fieldset>
        </form>
      )}
      {message&&<p role="status" className="text-sm font-medium">{message}</p>}
    </section>
  );
}
