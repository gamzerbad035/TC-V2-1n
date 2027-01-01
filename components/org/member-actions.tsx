"use client";
import {ApplicationReview} from "./application-review"
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Mail, Trash2, UserX } from "lucide-react";
import { toast } from "sonner";
import { usePortalHref } from "@/components/auth/portal-host";
import { MemberAccountEmail } from "@/components/cooperative/member-account-email";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";

const decisions = {
  approve: [
    "Approve",
    "This records your manual identity approval and activates membership. The member can then request a personal deposit number if eligible.",
  ],
  reject: ["Reject", "This will mark the application as rejected."],
  reactivate:["Reactivate","Restore member sign-in. Previous sessions remain closed. The member may need to verify their identity again."],
  suspend: ["Suspend", "This will block account access until reactivation."],
  archive: [
    "Archive",
    "This stops sign-in, closes the current identity check and moves this membership to Inactive. Financial records and history are retained.",
  ],
  delete: [
    "Delete",
    "Only unused profiles can be permanently deleted. Payment and identity records are protected. Deletion cannot be undone.",
  ],
};
type Decision = keyof typeof decisions;
export function MemberActions({
  member,
  status,
  organizationId,
}: {
  member: { id: string; full_name: string; email: string };
  status: string;
  organizationId: string;
}) {
  const router = useRouter(),
    href = usePortalHref();
  const [email, setEmail] = useState<
    "resend_account" | "password_reset" | null
  >(null);
  const [action, select] = useState<Decision | null>(null);
  const [busy, setBusy] = useState(false),
    [refreshing, transition] = useTransition();
  const [error, setError] = useState("");
  const disabled = busy || refreshing;
  const [reason,setReason]=useState("")
  const [reviewed,setReviewed]=useState(false),[verified,setVerified]=useState(false)
  const changeAccess=action==="reject"||action==="suspend"||action==="reactivate"
  function ask(next: Decision | null) {
    setError("");
    setReason("");select(next);
  }
  async function confirm() {
    if (!action || disabled) return;
    setBusy(true);
    setError("");
    try {
      const remove = action === "delete" || action === "archive";
      const response = await fetch(
        `/api/cooperative/members/${member.id}${remove ? "" : "/" + action}`,
        {
          method: remove ? "DELETE" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ organizationId,reviewed,...(changeAccess?{reason:reason.trim()}:{}), ...(remove ? {archive:action==="archive"} : {}) }),
        },
      );
      const data = await response.json();
      if (response.status===409 && data.canArchive && action==="delete" && status!=="inactive") {
        select("archive");
        setError(data.error+" No changes were made. You can archive this membership instead.");
        return;
      }
      if (!response.ok || !data.success)
        throw Error(data.error || "The request could not be completed.");
      ask(null);
      toast.success(action==="archive" ? "Member archived" : remove ? "Member deleted" : "Membership updated");
      transition(() => {
        if (remove) router.replace(href("/auth/cooperative/members"));
        router.refresh();
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {["pending","active","suspended"].includes(status)&&<ApplicationReview key={member.id} id={member.id} org={organizationId} pending={status==="pending"} onReview={(ok,done)=>{setReviewed(ok);setVerified(done)}}/>}
      {status === "pending" && (
        <div className="flex flex-wrap items-center gap-2">
          <Button disabled={disabled||!reviewed||!verified} onClick={() => ask("approve")}>
            Approve member
          </Button>
          <Button
            variant="outline"
            disabled={disabled||!reviewed}
            onClick={() => ask("reject")}
          >
            Reject
          </Button>
        </div>
      )}
      {status === "suspended" && (
        <Button disabled={disabled} onClick={() => ask("reactivate")}>
          Reactivate member
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="ml-auto" disabled={disabled}>
            Account actions <ChevronDown size={16} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-w-[90vw]">
          <DropdownMenuItem
            disabled={!member.email}
            onSelect={() => setEmail("resend_account")}
          >
            <Mail size={16} />
            Resend setup or verification email
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!member.email}
            onSelect={() => setEmail("password_reset")}
          >
            <Mail size={16} />
            Send password reset
          </DropdownMenuItem>
          <DropdownMenuSeparator />

          {["active","approved"].includes(status) && (
            <DropdownMenuItem onSelect={() => ask("suspend")}>
              <UserX size={16} />
              Suspend member
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            className="text-red-700"
            onSelect={() => ask("delete")}
          >
            <Trash2 size={16} />
            Delete member
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {email && (
        <MemberAccountEmail
          member={member}
          action={email}
          onClose={() => setEmail(null)}
        />
      )}
      <AlertDialog
        open={!!action}
        onOpenChange={(v) => {
          if (!v && !disabled) ask(null);
        }}
      >
        {action && (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="break-words">
                {decisions[action][0]} {member.full_name}?
              </AlertDialogTitle>
              <AlertDialogDescription>
                {decisions[action][1]}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {changeAccess && <label className="grid gap-2 text-sm">Reason for this change<textarea className="rounded-lg border p-3" maxLength={400} placeholder="Enter at least 5 characters. Omit sensitive details." value={reason} onChange={e=>setReason(e.target.value)}/></label>}
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={disabled}>Cancel</AlertDialogCancel>
              <Button
                disabled={disabled || (changeAccess && reason.trim().length<5)}
                variant={action === "approve" || action==="reactivate" ? "default" : "destructive"}
                onClick={confirm}
              >
                {disabled ? "Saving…" : decisions[action][0]}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </div>
  );
}
