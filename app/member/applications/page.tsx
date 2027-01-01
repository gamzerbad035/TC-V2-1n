"use client";
import WorkspaceLink from "@/components/shared/navigation-link";

import { ServiceApplicationDetails } from "@/components/member/service-application-details";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MemberNav, MemberPageLoading } from "@/components/member/member-nav";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, Clock, CheckCircle2, XCircle } from "lucide-react";

export default function MemberApplicationsPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [member, setMember] = useState<any>(null);
  const [organization, setOrganization] = useState<any>(null);
  const [applications, setApplications] = useState<any[]>([]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setError("");
    try {
      const res = await fetch("/api/member/applications", {
        credentials: "include",
      });
      if (res.status === 401) {
        router.push("/member/login");
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.member || !data.organization)
        throw Error(data.error || "Applications unavailable");
      setMember(data.member);
      setOrganization(data.organization);
      setApplications(data.applications || []);
    } catch (error) {
      setError("Your applications could not be loaded. Please retry.");
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
        return <Badge className="bg-green-100 text-green-700">Approved</Badge>;
      case "pending":
        return <Badge className="bg-yellow-100 text-yellow-700">Pending</Badge>;
      case "rejected":
        return <Badge className="bg-red-100 text-red-700">Rejected</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "approved":
        return <CheckCircle2 className="h-5 w-5 text-green-500" />;
      case "pending":
        return <Clock className="h-5 w-5 text-yellow-500" />;
      case "rejected":
        return <XCircle className="h-5 w-5 text-red-500" />;
      default:
        return <FileText className="h-5 w-5 text-gray-500" />;
    }
  };

  if (loading) return <MemberPageLoading label="Loading applications" />;

  if (!member)
    return (
      <div className="min-h-screen bg-slate-50"><MemberNav member={null}/><main role="alert" className="mx-auto max-w-md p-8">
        <h1 className="text-xl font-semibold">
          Applications could not be loaded
        </h1>
        <p className="mt-3">{error}</p>
        <button className="mr-2 mt-3 inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm font-medium text-blue-800 hover:bg-blue-50" onClick={fetchData}>
          Try again
        </button>
      </main></div>
    );

  const pendingApps = applications.filter((a) => a.status === "pending");
  const approvedApps = applications.filter((a) => a.status === "approved");
  const rejectedApps = applications.filter((a) => a.status === "rejected");

  return (
    <div className="min-h-screen bg-background">
      <MemberNav member={member} organization={organization} />

      <main className="container mx-auto px-4 py-6 md:py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-foreground md:text-3xl">
            My applications
          </h1>
          <p className="text-sm text-muted-foreground">
            Check the status of requests sent to your cooperative.
          </p>
          <WorkspaceLink
            className="mr-2 mt-3 inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm font-medium text-blue-800 hover:bg-blue-50"
            href="/member/services"
          >
            Services and savings →
          </WorkspaceLink>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-200 p-4 text-sm"
          >
            {error}{" "}
            <button className="mr-2 mt-3 inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm font-medium text-blue-800 hover:bg-blue-50" onClick={fetchData}>
              Retry
            </button>
          </div>
        )}
        {/* Summary */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-6 max-sm:[&_[data-slot=card-header]]:px-2">
          <Card>
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs">Pending</CardDescription>
              <CardTitle className="text-2xl text-yellow-600">
                {pendingApps.length}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs">Approved</CardDescription>
              <CardTitle className="text-2xl text-green-600">
                {approvedApps.length}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs">Rejected</CardDescription>
              <CardTitle className="text-2xl text-red-600">
                {rejectedApps.length}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <Tabs defaultValue="all">
          <TabsList className="mb-4">
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="pending">Pending</TabsTrigger>
            <TabsTrigger value="approved">Approved</TabsTrigger>
            <TabsTrigger value="rejected">Rejected</TabsTrigger>
          </TabsList>

          <TabsContent value="all">
            <ApplicationsList
              applications={applications}
              getStatusBadge={getStatusBadge}
              getStatusIcon={getStatusIcon}
            />
          </TabsContent>
          <TabsContent value="pending">
            <ApplicationsList
              applications={pendingApps}
              getStatusBadge={getStatusBadge}
              getStatusIcon={getStatusIcon}
            />
          </TabsContent>
          <TabsContent value="approved">
            <ApplicationsList
              applications={approvedApps}
              getStatusBadge={getStatusBadge}
              getStatusIcon={getStatusIcon}
            />
          </TabsContent>
          <TabsContent value="rejected">
            <ApplicationsList
              applications={rejectedApps}
              getStatusBadge={getStatusBadge}
              getStatusIcon={getStatusIcon}
            />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function ApplicationsList({
  applications,
  getStatusBadge,
  getStatusIcon,
}: any) {
  if (applications.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-medium">No applications found</h3>
          <p className="text-sm text-muted-foreground">
            Your applications will appear here
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {applications.map((app: any) => (
        <Card key={`${app.type || "application"}-${app.id}`}>
          <CardContent className="p-4">
            <div className="flex items-start gap-4">
              <div className="p-2 bg-muted rounded-full">
                {getStatusIcon(app.status)}
              </div>
              <div className="flex-1">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold">
                      {app.cooperative_services?.service_name ||
                        app.loan_types?.name ||
                        "Application"}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Applied:{" "}
                      {new Date(
                        app.application_date || app.created_at,
                      ).toLocaleDateString()}
                    </p>
                  </div>
                  {getStatusBadge(app.status)}
                </div>
                {app.purpose && (
                  <p className="mt-3 text-sm whitespace-pre-wrap">
                    {app.purpose}
                  </p>
                )}
                {app.type === "loan" && (
                  <WorkspaceLink
                    className="mr-2 mt-3 inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm font-medium text-blue-800 hover:bg-blue-50"
                    href={"/member/loans?loan=" + encodeURIComponent(app.id)}
                  >
                    View loan details →
                  </WorkspaceLink>
                )}
                {app.type === "service" && (
                  <div className="mt-3">
                    <ServiceApplicationDetails
                      details={app.application_details}
                    />
                  </div>
                )}
                {app.additional_notes && (
                  <p className="mt-2 text-sm">{app.additional_notes}</p>
                )}
                {app.admin_notes && (
                  <p className="mt-2 text-sm">Review note: {app.admin_notes}</p>
                )}
                {app.notes && (
                  <p className="text-sm mt-2 p-2 bg-muted rounded">
                    {app.notes}
                  </p>
                )}
                {app.rejection_reason && (
                  <p className="text-sm mt-2 p-2 bg-red-50 text-red-700 rounded">
                    Reason: {app.rejection_reason}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
