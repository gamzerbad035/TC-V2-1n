"use client";
import { useState } from "react";
import {
  Dialog,
  DialogHeader,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
export function CorrectionDialog({ id, name }: { id: string; name: string }) {
  const [open, toggle] = useState(false),
    [message, edit] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const send = async () => {
    if (busy || message.trim().length < 10) return;
    wait(true);
    fail("");
    try {
      const res = await fetch("/api/super_admin/approvals/correction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId: id, message: message.trim() }),
      });
      if (!res.ok) {
        fail((await res.json()).error || "Delivery could not be confirmed.");
        return;
      }
      toggle(false);
      edit("");
      toast.success("Correction request sent. The application remains open.");
    } catch {
      fail("Delivery could not be confirmed.");
    } finally {
      wait(false);
    }
  };
  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          fail("");
          toggle(true);
        }}
      >
        Request correction
      </Button>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!busy) toggle(v);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request a correction</DialogTitle>
            <DialogDescription>
              This email goes to the primary administrator of {name}. The
              application stays open and no payment changes.
            </DialogDescription>
          </DialogHeader>
          <label className="space-y-2 text-sm">
            <span>What needs correcting?</span>
            <Textarea
              maxLength={800}
              rows={5}
              value={message}
              onChange={(e) => edit(e.target.value)}
              placeholder="Describe the discrepancy without including identity numbers or bank details."
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              disabled={busy}
              variant="outline"
              onClick={() => toggle(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={busy || message.trim().length < 10}
              onClick={send}
            >
              {busy ? "Sending…" : "Send correction email"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
