"use client";

import { MemberAccountEmail } from "@/components/cooperative/member-account-email";
import type { Member } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Mail,
  Phone,
  User,
  Search,
  Eye,
  CheckCircle,
  XCircle,
  MoreHorizontal,
  Wallet,
  Calendar,
  Building2,
  Trash2,
  UserX,
  Edit,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface MembersListProps {
  members: Member[];
  organizationId: string;
}

export function MembersList({ members, organizationId }: MembersListProps) {
  const router = useRouter();
  const [emailAction, setEmailAction] = useState<{
    member: Member;
    action: "resend_account" | "password_reset";
  } | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [suspendDialogOpen, setSuspendDialogOpen] = useState(false);
  const [memberToAction, setMemberToAction] = useState<Member | null>(null);

  const handleApprove = async (memberId: string) => {
    setLoading(memberId);

    try {
      const res = await fetch(`/api/cooperative/members/${memberId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId }),
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.error || "Failed to approve member");
        return;
      }

      router.refresh();
    } catch (error) {
      console.error("Error approving member:", error);
      alert("Failed to approve member");
    } finally {
      setLoading(null);
    }
  };

  const handleReject = async (memberId: string) => {
    if (!confirm("Are you sure you want to reject this member?")) return;

    setLoading(memberId);

    try {
      const res = await fetch(`/api/cooperative/members/${memberId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId }),
      });

      if (!res.ok) {
        const data = await res.json();
        alert(data.error || "Failed to reject member");
        return;
      }

      router.refresh();
    } catch (error) {
      console.error("Error rejecting member:", error);
      alert("Failed to reject member");
    } finally {
      setLoading(null);
    }
  };

  const handleDelete = async () => {
    if (!memberToAction) return;
    setLoading(memberToAction.id);

    try {
      const res = await fetch(`/api/cooperative/members/${memberToAction.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId }),
      });

      if (!res.ok) {
        const data = await res.json();
        alert(data.error || "Failed to delete member");
        return;
      }

      setDeleteDialogOpen(false);
      setMemberToAction(null);
      router.refresh();
    } catch (error) {
      console.error("Error deleting member:", error);
      alert("Failed to delete member");
    } finally {
      setLoading(null);
    }
  };

  const handleSuspend = async () => {
    if (!memberToAction) return;
    setLoading(memberToAction.id);

    try {
      const res = await fetch(
        `/api/cooperative/members/${memberToAction.id}/suspend`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ organizationId }),
        },
      );

      if (!res.ok) {
        const data = await res.json();
        alert(data.error || "Failed to suspend member");
        return;
      }

      setSuspendDialogOpen(false);
      setMemberToAction(null);
      router.refresh();
    } catch (error) {
      console.error("Error suspending member:", error);
      alert("Failed to suspend member");
    } finally {
      setLoading(null);
    }
  };

  const viewMemberDetails = (member: Member) => {
    setSelectedMember(member);
    setViewDialogOpen(true);
  };

  const filteredMembers = members.filter((member) => {
    const matchesSearch =
      member.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      member.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      member.member_id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      member.phone?.includes(searchQuery);

    const matchesStatus =
      filterStatus === "all" || member.status === filterStatus;

    return matchesSearch && matchesStatus;
  });

  const statusCounts = {
    all: members.length,
    pending: members.filter((m) => m.status === "pending").length,
    active: members.filter((m) => m.status === "active").length,
    suspended: members.filter((m) => m.status === "suspended").length,
    inactive: members.filter((m) => m.status === "inactive").length,
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0);
  };

  if (members.length === 0) {
    return (
      <div className="text-center py-12">
        <User className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
        <h3 className="text-lg font-medium mb-2">No members yet</h3>
        <p className="text-sm text-muted-foreground mb-4">
          Add your first member to get started
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search and Filter */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, email, member ID, or phone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          {(["all", "pending", "active", "suspended", "inactive"] as const).map(
            (status) => (
              <Button
                key={status}
                variant={filterStatus === status ? "default" : "outline"}
                size="sm"
                onClick={() => setFilterStatus(status)}
                className="capitalize"
              >
                {status} ({statusCounts[status] || 0})
              </Button>
            ),
          )}
        </div>
      </div>

      {/* Members List */}
      <div className="space-y-3">
        {filteredMembers.map((member) => (
          <div
            key={member.id}
            className="rounded-lg border border-border bg-card p-4 hover:border-primary/50 transition-colors"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-4 flex-1">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 shrink-0">
                  <span className="text-lg font-semibold text-primary">
                    {member.full_name?.charAt(0) ||
                      member.first_name?.charAt(0) ||
                      "M"}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-foreground">
                      {member.full_name ||
                        `${member.first_name} ${member.last_name}`}
                    </h3>
                    {member.member_id && (
                      <Badge variant="outline" className="font-mono text-xs">
                        {member.member_id}
                      </Badge>
                    )}
                    <Badge
                      variant={
                        member.status === "active"
                          ? "default"
                          : member.status === "pending"
                            ? "secondary"
                            : member.status === "suspended"
                              ? "destructive"
                              : "outline"
                      }
                      className={
                        member.status === "active"
                          ? "bg-green-100 text-green-700"
                          : member.status === "pending"
                            ? "bg-yellow-100 text-yellow-700"
                            : member.status === "suspended"
                              ? "bg-red-100 text-red-700"
                              : ""
                      }
                    >
                      {member.status}
                    </Badge>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    <div className="flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5" />
                      <span className="truncate">{member.email}</span>
                    </div>
                    {member.phone && (
                      <div className="flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5" />
                        {member.phone}
                      </div>
                    )}
                    <div className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      Joined {new Date(member.created_at).toLocaleDateString()}
                    </div>
                  </div>

                  {member.status === "active" && (
                    <div className="mt-2 flex gap-4 text-xs">
                      <span className="text-green-600">
                        <Wallet className="h-3 w-3 inline mr-1" />
                        Contributions:{" "}
                        {formatCurrency(member.total_contributions || 0)}
                      </span>
                      <span className="text-blue-600">
                        <Building2 className="h-3 w-3 inline mr-1" />
                        Loans: {formatCurrency(member.total_loans || 0)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {member.status === "pending" && (
                  <>
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => handleApprove(member.id)}
                      disabled={loading === member.id}
                      className="bg-green-600 hover:bg-green-700"
                    >
                      <CheckCircle className="h-4 w-4 mr-1" />
                      {loading === member.id ? "..." : "Approve"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleReject(member.id)}
                      disabled={loading === member.id}
                      className="text-red-600 hover:text-red-700"
                    >
                      <XCircle className="h-4 w-4" />
                    </Button>
                  </>
                )}

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon">
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => viewMemberDetails(member)}>
                      <Eye className="h-4 w-4 mr-2" />
                      View Details
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() =>
                        router.push(`/auth/cooperative/members/${member.id}`)
                      }
                    >
                      <Edit className="h-4 w-4 mr-2" />
                      Edit Profile
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() =>
                        setEmailAction({ member, action: "resend_account" })
                      }
                    >
                      <Mail className="mr-2 h-4 w-4" />
                      Resend setup / verification email
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() =>
                        setEmailAction({ member, action: "password_reset" })
                      }
                    >
                      <Mail className="mr-2 h-4 w-4" />
                      Send password reset
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {member.status !== "suspended" && (
                      <DropdownMenuItem
                        onClick={() => {
                          setMemberToAction(member);
                          setSuspendDialogOpen(true);
                        }}
                        className="text-orange-600"
                      >
                        <UserX className="h-4 w-4 mr-2" />
                        Suspend Member
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      onClick={() => {
                        setMemberToAction(member);
                        setDeleteDialogOpen(true);
                      }}
                      className="text-red-600"
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Delete Member
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredMembers.length === 0 && (
        <div className="text-center py-8">
          <Search className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">
            No members found matching your search
          </p>
        </div>
      )}

      {/* Member Details Dialog */}
      {emailAction && (
        <MemberAccountEmail
          key={emailAction.member.id + emailAction.action}
          member={emailAction.member}
          action={emailAction.action}
          onClose={() => setEmailAction(null)}
        />
      )}
      <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Member Details</DialogTitle>
            <DialogDescription>View member information</DialogDescription>
          </DialogHeader>
          {selectedMember && (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
                  <span className="text-2xl font-semibold text-primary">
                    {selectedMember.full_name?.charAt(0) || "M"}
                  </span>
                </div>
                <div>
                  <h3 className="text-lg font-semibold">
                    {selectedMember.full_name}
                  </h3>
                  <p className="text-sm text-muted-foreground font-mono">
                    {selectedMember.member_id}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Email</p>
                  <p className="font-medium">{selectedMember.email}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Phone</p>
                  <p className="font-medium">{selectedMember.phone || "N/A"}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Status</p>
                  <Badge>{selectedMember.status}</Badge>
                </div>
                <div>
                  <p className="text-muted-foreground">Join Date</p>
                  <p className="font-medium">
                    {new Date(selectedMember.created_at).toLocaleDateString()}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Total Contributions</p>
                  <p className="font-medium text-green-600">
                    {formatCurrency(selectedMember.total_contributions || 0)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Total Loans</p>
                  <p className="font-medium text-blue-600">
                    {formatCurrency(selectedMember.total_loans || 0)}
                  </p>
                </div>
              </div>

              {selectedMember.address && (
                <div>
                  <p className="text-muted-foreground text-sm">Address</p>
                  <p className="font-medium">{selectedMember.address}</p>
                </div>
              )}

              {selectedMember.occupation && (
                <div>
                  <p className="text-muted-foreground text-sm">Occupation</p>
                  <p className="font-medium">{selectedMember.occupation}</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Member</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete {memberToAction?.full_name}? This
              action cannot be undone and will remove all their data including
              wallet and loan history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={suspendDialogOpen} onOpenChange={setSuspendDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Suspend Member</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to suspend {memberToAction?.full_name}? They
              will not be able to access their account until reactivated.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleSuspend}
              className="bg-orange-600 hover:bg-orange-700"
            >
              Suspend
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
