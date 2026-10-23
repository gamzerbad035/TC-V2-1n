"use client";
import Link from "next/link";
import { CooperativeProfileEditor } from "@/components/owner/cooperative-profile-editor";

import { MemberCapacity } from "@/components/owner/member-capacity";
import type { MemberUsage } from "@/lib/member-capacity";
import type { Organization } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Calendar,
  Mail,
  Phone,
  Pause,
  Play,
  Ban,
  Copy,
  Users,
  Briefcase,
  Trash2,
  AlertTriangle,
} from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface OrganizationsListProps {
  organizations: Organization[];
  memberUsage?: Record<string, MemberUsage>;
}

export function OrganizationsList({
  organizations,
  memberUsage = {},
}: OrganizationsListProps) {
  const [search, setSearch] = useState("");
  const filteredOrganizations = organizations.filter((org) =>
    [org.cooperative_id, org.name, org.email].some((value) =>
      value?.toLowerCase().includes(search.trim().toLowerCase()),
    ),
  );
  const [loading, setLoading] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleteReason, setDeleteReason] = useState("");
  const router = useRouter();

  const copyLink = (
    cooperativeId: string,
    orgId: string,
    type: "member" | "staff" | "id",
  ) => {
    const siteUrl =
      process.env.NEXT_PUBLIC_SITE_URL || "https://trustcoopapp.com";
    let textToCopy = "";

    if (type === "member") {
      textToCopy = `${siteUrl}/member/login`;
    } else if (type === "staff") {
      textToCopy = `${siteUrl}/staff/login`;
    } else {
      textToCopy = cooperativeId;
    }

    navigator.clipboard.writeText(textToCopy);
    setCopiedId(orgId);
    setCopiedType(type);
    setTimeout(() => {
      setCopiedId(null);
      setCopiedType(null);
    }, 2000);
  };

  const handlePause = async (orgId: string, currentStatus: string) => {
    if (
      !confirm(
        `Are you sure you want to ${currentStatus === "paused" ? "resume" : "pause"} this cooperative?`,
      )
    ) {
      return;
    }

    setLoading(orgId);

    try {
      const newStatus = currentStatus === "paused" ? "active" : "paused";
      const response = await fetch(
        `/api/super_admin/organizations/${orgId}/status`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: newStatus,
            previousStatus: currentStatus,
          }),
        },
      );
      const data = await response.json();
      if (!response.ok) throw Error(data.error);

      router.refresh();
    } catch (error) {
      console.error("Error updating organization:", error);
      alert("Failed to update organization status");
    } finally {
      setLoading(null);
    }
  };

  const handleSuspend = async (orgId: string, currentStatus: string) => {
    if (currentStatus === "suspended") {
      if (!confirm("Are you sure you want to reactivate this cooperative?"))
        return;
    } else {
      if (
        !confirm(
          "Are you sure you want to suspend this cooperative? This is a serious action.",
        )
      )
        return;
    }

    setLoading(orgId);

    try {
      const newStatus = currentStatus === "suspended" ? "active" : "suspended";
      const response = await fetch(
        `/api/super_admin/organizations/${orgId}/status`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: newStatus,
            previousStatus: currentStatus,
          }),
        },
      );
      const data = await response.json();
      if (!response.ok) throw Error(data.error);

      router.refresh();
    } catch (error) {
      console.error("Error updating organization:", error);
      alert("Failed to update organization status");
    } finally {
      setLoading(null);
    }
  };

  const handleDeleteClick = (org: Organization) => {
    setSelectedOrg(org);
    setDeleteConfirmation("");
    setDeleteReason("");
    setShowDeleteDialog(true);
  };

  const handleDeleteConfirm = async () => {
    if (!selectedOrg) return;
    if (deleteConfirmation !== "DELETE PERMANENTLY") {
      alert("Please type DELETE PERMANENTLY to confirm deletion");
      return;
    }

    setLoading(selectedOrg.id);

    try {
      const response = await fetch("/api/super_admin/organizations/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: selectedOrg.id,
          confirmationText: deleteConfirmation,
          deleteReason,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to delete cooperative");
      }

      alert(data.warning ? `${data.message}\n\n${data.warning}` : data.message);
      setShowDeleteDialog(false);
      setSelectedOrg(null);
      router.refresh();
    } catch (error) {
      console.error("Error deleting organization:", error);
      alert(
        error instanceof Error ? error.message : "Failed to delete cooperative",
      );
    } finally {
      setLoading(null);
    }
  };

  if (organizations.length === 0) {
    return (
      <p className="text-center text-sm text-muted-foreground">
        No organizations registered yet
      </p>
    );
  }

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL || "https://trustcoopapp.com";

  return (
    <>
      <div className="mb-5 flex gap-3">
        <Input
          aria-label="Search cooperatives"
          placeholder="Search by Cooperative ID, name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Button asChild variant="outline">
          <Link href="/auth/super_admin/support">Account support</Link>
        </Button>
      </div>
      {filteredOrganizations.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No matching cooperatives.
        </p>
      )}
      <div className="space-y-4">
        {filteredOrganizations.map((org) => {
          const memberLoginUrl = `${siteUrl}/member/login`;
          const staffLoginUrl = `${siteUrl}/staff/login`;

          return (
            <div
              key={org.id}
              className="rounded-lg border border-border p-4 hover:border-primary/50"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <h3 className="text-lg font-semibold text-foreground">
                      {org.name}
                    </h3>
                    <Badge
                      variant={
                        org.status === "active"
                          ? "default"
                          : org.status === "rejected"
                            ? "destructive"
                            : "secondary"
                      }
                    >
                      {org.status}
                    </Badge>
                    <Badge variant="outline">
                      {org.subscription_status || "pending"}
                    </Badge>
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">
                      Cooperative ID:
                    </span>
                    <code className="rounded bg-primary/10 px-2 py-1 text-sm font-bold text-primary">
                      {org.cooperative_id}
                    </code>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => copyLink(org.cooperative_id, org.id, "id")}
                      className="h-7 px-2"
                    >
                      <Copy className="h-3 w-3 mr-1" />
                      {copiedId === org.id && copiedType === "id"
                        ? "Copied!"
                        : "Copy ID"}
                    </Button>
                  </div>

                  <div className="mt-3 space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      Portal Access Links:
                    </p>

                    <div className="flex items-center gap-2 rounded-md bg-blue-50 dark:bg-blue-950/30 p-2">
                      <Users className="h-4 w-4 text-blue-600" />
                      <span className="text-xs text-blue-700 dark:text-blue-400">
                        Member Login:
                      </span>
                      <code className="flex-1 text-xs text-muted-foreground">
                        {memberLoginUrl}
                      </code>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          copyLink(org.cooperative_id, org.id, "member")
                        }
                        className="h-6 px-2 text-xs"
                      >
                        <Copy className="h-3 w-3 mr-1" />
                        {copiedId === org.id && copiedType === "member"
                          ? "Copied!"
                          : "Copy"}
                      </Button>
                    </div>

                    <div className="flex items-center gap-2 rounded-md bg-purple-50 dark:bg-purple-950/30 p-2">
                      <Briefcase className="h-4 w-4 text-purple-600" />
                      <span className="text-xs text-purple-700 dark:text-purple-400">
                        Staff Login:
                      </span>
                      <code className="flex-1 text-xs text-muted-foreground">
                        {staffLoginUrl}
                      </code>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          copyLink(org.cooperative_id, org.id, "staff")
                        }
                        className="h-6 px-2 text-xs"
                      >
                        <Copy className="h-3 w-3 mr-1" />
                        {copiedId === org.id && copiedType === "staff"
                          ? "Copied!"
                          : "Copy"}
                      </Button>
                    </div>

                    <p className="text-xs text-muted-foreground italic">
                      Members and staff use the Cooperative ID{" "}
                      <strong>{org.cooperative_id}</strong> to identify their
                      organization during login.
                    </p>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-4 text-sm text-muted-foreground">
                    {org.email && (
                      <div className="flex items-center gap-1">
                        <Mail className="h-4 w-4" />
                        {org.email}
                      </div>
                    )}
                    {org.phone && (
                      <div className="flex items-center gap-1">
                        <Phone className="h-4 w-4" />
                        {org.phone}
                      </div>
                    )}
                  </div>

                  <MemberCapacity
                    plan={org.subscription_plan || "trial"}
                    usage={memberUsage[org.id]}
                  />
                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      <span>
                        Plan:{" "}
                        <span className="font-medium">
                          {org.subscription_plan
                            ?.replace("_", " ")
                            .toUpperCase() || "ANNUAL"}
                        </span>
                      </span>
                    </div>
                    {org.subscription_end_date && (
                      <div>
                        Expires:{" "}
                        <span className="font-medium">
                          {new Date(
                            org.subscription_end_date,
                          ).toLocaleDateString()}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <Button asChild variant="outline">
                    <Link href={"/auth/super_admin/organizations/" + org.id}>
                      Manage profile & payments
                    </Link>
                  </Button>
                  <CooperativeProfileEditor organization={org} />
                  <div className="flex gap-2">
                    {org.status === "active" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handlePause(org.id, org.status)}
                        disabled={loading === org.id}
                      >
                        <Pause className="h-4 w-4 mr-1" />
                        Pause
                      </Button>
                    )}
                    {org.status === "paused" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handlePause(org.id, org.status)}
                        disabled={loading === org.id}
                      >
                        <Play className="h-4 w-4 mr-1" />
                        Resume
                      </Button>
                    )}

                    {(org.status === "active" || org.status === "paused") && (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleSuspend(org.id, org.status)}
                        disabled={loading === org.id}
                      >
                        <Ban className="h-4 w-4 mr-1" />
                        Suspend
                      </Button>
                    )}
                    {org.status === "suspended" && (
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => handleSuspend(org.id, org.status)}
                        disabled={loading === org.id}
                      >
                        Reactivate
                      </Button>
                    )}
                  </div>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleDeleteClick(org)}
                    disabled={loading === org.id}
                    className="bg-red-600 hover:bg-red-700"
                  >
                    <Trash2 className="h-4 w-4 mr-1" />
                    Delete Permanently
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="h-6 w-6" />
              Permanently Delete Cooperative
            </DialogTitle>
            <DialogDescription>
              This action cannot be undone. All data associated with this
              cooperative will be permanently deleted.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription className="text-sm">
                <strong>Warning:</strong> This will permanently delete:
                <ul className="list-disc list-inside mt-2 space-y-1">
                  <li>All members and their accounts</li>
                  <li>All staff and administrator accounts</li>
                  <li>All savings, loans, and share records</li>
                  <li>All wallet balances and transactions</li>
                  <li>All settings and configurations</li>
                  <li>All historical data and reports</li>
                </ul>
              </AlertDescription>
            </Alert>

            <div className="bg-muted p-4 rounded-lg space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Cooperative Name:</span>
                <span className="font-bold">{selectedOrg?.name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Cooperative ID:</span>
                <code className="font-mono font-bold text-destructive">
                  {selectedOrg?.cooperative_id}
                </code>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">
                  Registration Email:
                </span>
                <span>{selectedOrg?.email}</span>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="reason">Reason for Deletion (Optional)</Label>
              <Textarea
                id="reason"
                placeholder="e.g., Duplicate registration, Fraudulent activity, Request by organization..."
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="confirmation"
                className="text-destructive font-bold"
              >
                Type{" "}
                <code className="bg-destructive/10 px-2 py-1 rounded">
                  DELETE PERMANENTLY
                </code>{" "}
                to confirm
              </Label>
              <Input
                id="confirmation"
                placeholder="DELETE PERMANENTLY"
                value={deleteConfirmation}
                onChange={(e) => setDeleteConfirmation(e.target.value)}
                className="font-mono"
              />
              {deleteConfirmation &&
                deleteConfirmation !== "DELETE PERMANENTLY" && (
                  <p className="text-xs text-destructive">
                    Text must match exactly
                  </p>
                )}
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowDeleteDialog(false)}
              disabled={loading === selectedOrg?.id}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteConfirm}
              disabled={
                loading === selectedOrg?.id ||
                deleteConfirmation !== "DELETE PERMANENTLY"
              }
              className="bg-red-600 hover:bg-red-700"
            >
              {loading === selectedOrg?.id ? (
                <>Processing...</>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete Permanently
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
