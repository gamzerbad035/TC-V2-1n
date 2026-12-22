"use client";
import { Input } from "@/components/ui/input";
import { memberMoney } from "@/lib/member-dashboard";
import { SectionLoading } from "@/components/shared/page-loading";

import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Users, TrendingUp, AlertCircle, Filter, Download } from "lucide-react";
import { toast } from "sonner";

interface Enrollment {
  id: string;
  member_id: string;
  savings_program_id: string;
  enrolled_amount?: number | null;
  contribution_amount: number;
  contribution_frequency: string;
  total_contributed: number;
  status: string;
  next_contribution_date: string;
  enrollment_date: string;
  members: {
    id: string;
    member_id: string;
    first_name: string;
    last_name: string;
    full_name: string;
    email: string;
    phone: string;
  };
  savings_programs: {
    id: string;
    name: string;
    description: string;
    target_amount: number;
    status: string;
  };
}

interface Stats {
  enrollments: Enrollment[];
  byStatus: {
    active: Enrollment[];
    paused: Enrollment[];
    completed: Enrollment[];
    cancelled: Enrollment[];
  };
  totalEnrollments: number;
  activeEnrollments: number;
}

export function EnrollmentsManager() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, search] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("recent");

  useEffect(() => {
    fetchEnrollments();
  }, []);

  const fetchEnrollments = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetch("/api/cooperative/savings-programs/enrollments", {
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok)
        throw Error(
          data.error || "Enrolments could not be loaded. Please retry.",
        );
      setStats({
        enrollments: data.enrollments || [],
        byStatus: data.byStatus || {
          active: [],
          paused: [],
          completed: [],
          cancelled: [],
        },
        totalEnrollments: data.totalEnrollments || 0,
        activeEnrollments: data.activeEnrollments || 0,
      });
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Enrolments could not be loaded. Please retry.",
      );
    } finally {
      setLoading(false);
    }
  };

  const getFilteredEnrollments = () => {
    if (!stats?.enrollments) return [];

    let filtered = stats.enrollments.filter((row) =>
      [row.members.full_name, row.members.member_id, row.savings_programs.name]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
    );

    // Filter by status
    if (statusFilter !== "all") {
      filtered = filtered.filter((e) => e.status === statusFilter);
    }

    // Sort
    if (sortBy === "recent") {
      filtered.sort(
        (a, b) =>
          new Date(b.enrollment_date).getTime() -
          new Date(a.enrollment_date).getTime(),
      );
    } else if (sortBy === "contribution") {
      filtered.sort(
        (a, b) =>
          Number(b.enrolled_amount ?? -1) - Number(a.enrolled_amount ?? -1),
      );
    } else if (sortBy === "contributed") {
      filtered.sort((a, b) => b.total_contributed - a.total_contributed);
    }

    return filtered;
  };

  const exportEnrollments = () => {
    const enrollments = getFilteredEnrollments();
    const csv = [
      [
        "Member ID",
        "Name",
        "Email",
        "Programme",
        "Current balance (NGN)",
        "Total Contributed",
        "Status",
        "Date joined",
      ],
      ...enrollments.map((e) => [
        e.members.member_id,
        e.members.full_name,
        e.members.email,
        e.savings_programs.name,
        e.enrolled_amount ?? "Unavailable",
        e.total_contributed,
        e.status,
        e.enrollment_date
          ? new Date(e.enrollment_date).toLocaleDateString("en-GB", {
              timeZone: "Africa/Lagos",
            })
          : "",
      ]),
    ]
      .map((row) =>
        row
          .map((cell) => {
            const value = String(cell ?? "").replaceAll('"', '""');
            return '"' + (/^\s*[=+@-]/.test(value) ? "'" : "") + value + '"';
          })
          .join(","),
      )
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `savings-enrollments-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const enrollments = getFilteredEnrollments();

  if (loading) return <SectionLoading label="Loading enrolments" />;

  if (loadError)
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>
          {loadError}
          <Button
            type="button"
            variant="outline"
            onClick={fetchEnrollments}
            className="ml-3"
          >
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total enrolments
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats?.totalEnrollments || 0}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {stats?.activeEnrollments || 0}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Paused
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">
              {stats?.byStatus?.paused?.length || 0}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Cancelled
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              {stats?.byStatus?.cancelled?.length || 0}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters and Controls */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Member enrolments
            </CardTitle>
            <Button size="sm" variant="outline" onClick={exportEnrollments}>
              <Download className="h-4 w-4 mr-2" />
              Export
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            value={query}
            onChange={(e) => search(e.target.value)}
            aria-label="Find an enrolment"
            placeholder="Member name, ID or programme"
          />
          <div className="flex flex-wrap gap-4">
            <div className="flex-1">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="paused">Paused</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex-1">
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger>
                  <TrendingUp className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="recent">Most Recent</SelectItem>
                  <SelectItem value="contribution">Highest balance</SelectItem>
                  <SelectItem value="contributed">Most Contributed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {enrollments.length === 0 ? (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                No enrolments match the selected filters.
              </AlertDescription>
            </Alert>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Member</TableHead>
                    <TableHead>Programme</TableHead>
                    <TableHead className="text-right">
                      Total contributed
                    </TableHead>
                    <TableHead className="text-right">
                      Current balance
                    </TableHead>
                    <TableHead>Date joined</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {enrollments.map((enrollment) => (
                    <TableRow key={enrollment.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium">
                            {enrollment.members.full_name}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {enrollment.members.member_id}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>{enrollment.savings_programs.name}</TableCell>
                      <TableCell className="text-right">
                        {memberMoney(enrollment.total_contributed)}
                      </TableCell>
                      <TableCell className="text-right font-semibold">
                        {memberMoney(enrollment.enrolled_amount)}
                      </TableCell>
                      <TableCell>
                        {enrollment.enrollment_date
                          ? new Date(
                              enrollment.enrollment_date,
                            ).toLocaleDateString("en-GB", {
                              timeZone: "Africa/Lagos",
                            })
                          : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            enrollment.status === "active"
                              ? "default"
                              : enrollment.status === "paused" ||
                                  enrollment.status === "completed"
                                ? "secondary"
                                : "destructive"
                          }
                        >
                          {enrollment.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
