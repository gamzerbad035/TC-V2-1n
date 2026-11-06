"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

export function MemberAccountEmail({
  member,
  action,
  onClose,
}: {
  member: { id: string; full_name: string; email: string };
  action: "resend_account" | "password_reset";
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [delivery, setDelivery] = useState("");
  async function checkDelivery() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(
        `/api/cooperative/members/${member.id}/email-status`,
        { cache: "no-store" },
      );
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setDelivery(d.message);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Delivery tracking unavailable.",
      );
    } finally {
      setBusy(false);
    }
  }
  const setup = action === "resend_account";
  async function send() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/cooperative/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: member.id, kind: "member", action, reason }),
      });
      const data = await response.json();
      if (!response.ok)
        throw Error(data.error || "The email could not be sent.");
      setNotice(data.message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {setup ? "Resend account setup email" : "Send password reset"}
          </DialogTitle>
          <DialogDescription>
            Send a secure email to {member.full_name} at {member.email}. The
            member completes the steps themselves. This does not change their
            membership status.
          </DialogDescription>
        </DialogHeader>
        {notice ? (
          <>
            <p role="status" className="text-sm text-emerald-700">
              {notice}
            </p>
            {delivery && (
              <p role="status" className="text-sm text-muted-foreground">
                {delivery}
              </p>
            )}
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <Button variant="outline" disabled={busy} onClick={checkDelivery}>
              {busy ? "Checking…" : "Check delivery status"}
            </Button>
            <Button onClick={onClose}>Done</Button>
          </>
        ) : (
          <>
            <Label htmlFor="member-email-reason">Reason for sending</Label>
            <Textarea
              id="member-email-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              minLength={10}
              maxLength={1000}
              disabled={busy}
              placeholder="For example: Member requested a new setup invitation"
            />
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <Button disabled={busy || reason.trim().length < 10} onClick={send}>
              {busy
                ? "Sending…"
                : setup
                  ? "Send account email"
                  : "Send reset email"}
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
