"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
type Receipt = {
  id: string;
  reference: string;
  amount: number;
  provider_fee: number;
  mode: string;
  status: string;
  created_at: string;
};
const money = (v: number) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(
    v,
  );
export function BankTransferReceipts() {
  const router = useRouter();
  const [receipts, setReceipts] = useState<Receipt[]>([]),
    [selected, setSelected] = useState<Receipt | null>(null),
    [destination, setDestination] = useState(""),
    [note, setNote] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false),
    [members, setMembers] = useState<
      { id: string; full_name: string; member_id: string }[]
    >([]);
  async function load() {
    const r = await fetch("/api/cooperative/wallet/bank-receipts");
    const d = await r.json();
    if (!r.ok) throw Error(d.error);
    setReceipts(d.receipts);
    setLoaded(true);
  }
  useEffect(() => {
    load().catch(() => setMessage("Bank receipts could not be loaded."));
  }, []);
  async function open(r: Receipt) {
    setSelected(r);
    setDestination("");
    setNote("");
    setMessage("");
    try {
      const res = await fetch("/api/cooperative/members");
      const d = await res.json();
      if (!res.ok) throw Error();
      setMembers(
        (d.members || d || []).filter((m: any) => m.status === "active"),
      );
    } catch {
      setMessage(
        "Member list unavailable. Refresh before allocating a member payment.",
      );
    }
  }
  async function allocate() {
    if (!selected || !destination) return;
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/cooperative/wallet/bank-receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          receiptId: selected.id,
          memberId: destination === "operating" ? null : destination,
          note,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setSelected(null);
      await load();
      router.refresh();
      setMessage(
        "Receipt allocated. The destination wallet has been credited once.",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Allocation failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>Bank transfer receipts</CardTitle>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              load().catch(() => setMessage("Refresh failed. Try again."))
            }
          >
            Refresh receipts
          </Button>
        </div>
        <CardDescription>
          Latest 100 verified transfers. Unallocated money is held outside
          spendable wallet balances. Match the member’s reference and payment
          evidence before allocating.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {loaded && !receipts.length && (
          <p className="py-5 text-sm text-slate-500">
            No verified bank transfers yet.
          </p>
        )}
        {receipts.map((r) => (
          <div
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4"
          >
            <div className="min-w-0">
              <p className="break-all font-mono text-xs">{r.reference}</p>
              <p className="mt-1 text-xs text-slate-500">
                {new Date(r.created_at).toLocaleString()} · {r.mode}
              </p>
              <p className="mt-2 text-sm font-semibold">
                {money(Number(r.amount) - Number(r.provider_fee))}{" "}
                {r.status === "unallocated" ? "to credit" : "credited"}
              </p>
              <p className="text-xs text-slate-500">
                Received {money(Number(r.amount))} · Provider fee{" "}
                {money(Number(r.provider_fee))}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="secondary">{r.status}</Badge>
              {r.status === "unallocated" && r.mode === "live" && (
                <Button type="button" size="sm" onClick={() => open(r)}>
                  Allocate
                </Button>
              )}
            </div>
          </div>
        ))}
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
        <Dialog
          open={!!selected}
          onOpenChange={(v) => {
            if (!busy && !v) setSelected(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Allocate verified transfer</DialogTitle>
              <DialogDescription>
                This credits the selected wallet. Confirm ownership carefully;
                completed allocations cannot be edited here.
              </DialogDescription>
            </DialogHeader>
            <p className="break-all text-xs">
              Reference: {selected?.reference}
            </p>
            <Label htmlFor="receipt-destination">Credit destination</Label>
            <select
              id="receipt-destination"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="h-11 w-full rounded-md border bg-white px-3"
            >
              <option value="">Select destination</option>
              <option value="operating">Cooperative operating funds</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} · {m.member_id}
                </option>
              ))}
            </select>
            <Label htmlFor="receipt-note">How was ownership confirmed?</Label>
            <Input
              id="receipt-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Member ID, reference and reconciliation evidence"
              maxLength={500}
            />
            <Button
              type="button"
              disabled={busy || !destination || note.trim().length < 10}
              onClick={allocate}
            >
              {busy ? "Allocating…" : "Confirm allocation and credit wallet"}
            </Button>
            {message && (
              <p role="alert" className="text-sm">
                {message}
              </p>
            )}
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
