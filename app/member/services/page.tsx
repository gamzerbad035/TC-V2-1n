"use client";
import WorkspaceLink from "@/components/shared/navigation-link";
import { ProductGallery } from "@/components/shared/product-gallery";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { MemberNav } from "@/components/member/member-nav";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Package,
  ArrowRight,
  AlertTriangle,
  Landmark,
  PiggyBank,
  Percent,
  Clock,
  CalendarDays,
  Users,
} from "lucide-react";

export default function MemberServicesPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [member, setMember] = useState<any>(null);
  const [organization, setOrganization] = useState<any>(null);
  const [services, setServices] = useState<any[]>([]);
  const [loanTypes, setLoanTypes] = useState<any[]>([]);
  const [savingsPrograms, setSavingsPrograms] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setError(null);
    try {
      const res = await fetch("/api/member/services", {
        credentials: "include",
      });
      if (res.status === 401) {
        router.push("/member/login");
        return;
      }
      const data = await res.json();
      if (!res.ok || data.error)
        throw new Error(data.error || "Offers unavailable");
      setMember(data.member);
      setOrganization(data.organization);
      setServices(data.services || []);
      setLoanTypes(data.loanTypes || []);
      setSavingsPrograms(data.savingsPrograms || []);
    } catch (error: any) {
      setError(error?.message || "Failed to load services");
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0);

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <Skeleton className="h-8 w-48 mb-8" />
          <div className="grid gap-6 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-48" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!member)
    return (
      <main className="mx-auto max-w-md p-8" role="alert">
        <h1 className="text-xl font-semibold">
          Cooperative offers could not be loaded
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {error || "Please retry."}
        </p>
        <Button className="mt-4" onClick={fetchData}>
          Try again
        </Button>
      </main>
    );

  const totalItems =
    services.length + loanTypes.length + savingsPrograms.length;

  return (
    <div className="min-h-screen bg-background">
      <MemberNav member={member} organization={organization} />

      <main className="container mx-auto px-4 py-6 md:py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-foreground md:text-3xl">
            Cooperative offers
          </h1>
          <p className="text-sm text-muted-foreground">
            Compare available services, loan terms and savings programmes.
          </p>
          <WorkspaceLink
            className="mt-2 inline-flex text-sm font-medium text-blue-700"
            href="/member/applications"
          >
            Track applications →
          </WorkspaceLink>
        </div>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Error Loading Services</AlertTitle>
            <AlertDescription className="flex items-center justify-between">
              <span>{error}</span>
              <Button
                size="sm"
                variant="outline"
                className="ml-4"
                onClick={fetchData}
              >
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {totalItems === 0 && !error ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium">No services available yet</h3>
              <p className="text-sm text-muted-foreground">
                Check back later for services, loan products, and savings
                programs from your cooperative.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Tabs
            defaultValue={
              services.length > 0
                ? "other-services"
                : loanTypes.length > 0
                  ? "loan-products"
                  : "savings-programs"
            }
          >
            <TabsList className="mb-4 grid h-auto w-full grid-cols-3 gap-1 rounded-xl bg-blue-50 p-1 [&_button]:h-auto [&_button]:min-w-0 [&_button]:py-2.5 [&_button]:text-xs [&_button]:data-[state=active]:bg-white [&_button]:data-[state=active]:text-blue-700 max-sm:[&_svg]:hidden max-sm:[&_[data-slot=badge]]:hidden">
              <TabsTrigger
                value="other-services"
                className="flex items-center gap-2"
              >
                <Package className="h-4 w-4" />
                Services
                {services.length > 0 && (
                  <Badge variant="secondary" className="ml-1 text-xs">
                    {services.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger
                value="loan-products"
                className="flex items-center gap-2"
              >
                <Landmark className="h-4 w-4" />
                Loans
                {loanTypes.length > 0 && (
                  <Badge variant="secondary" className="ml-1 text-xs">
                    {loanTypes.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger
                value="savings-programs"
                className="flex items-center gap-2"
              >
                <PiggyBank className="h-4 w-4" />
                Savings
                {savingsPrograms.length > 0 && (
                  <Badge variant="secondary" className="ml-1 text-xs">
                    {savingsPrograms.length}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>

            {/* Other Services Tab */}
            <TabsContent value="other-services">
              {services.length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center">
                    <Package className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                    <p className="text-muted-foreground">
                      No other services available at this time.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
                  {services.map((service) => (
                    <Card
                      key={service.id}
                      className="min-w-0 gap-4 rounded-[20px] border-slate-200 bg-white transition-shadow hover:shadow-md [&_[data-slot=card-content]]:mt-auto"
                    >
                      <div className="px-4">
                        <ProductGallery
                          images={service.images}
                          cover={service.image_url}
                          name={service.service_name}
                        />
                      </div>
                      <CardHeader className="pb-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <CardTitle className="text-lg">
                            {service.service_name}
                          </CardTitle>
                          <Badge variant="outline">{service.category}</Badge>
                        </div>
                        <CardDescription className="line-clamp-2">
                          {service.description}
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        {(Number(service.interest_rate) > 0 ||
                          Number(service.repayment_period_months) > 0) && (
                          <div className="mb-3 rounded-xl bg-blue-50 px-3 py-2 text-sm text-[#062363]">
                            {Number(service.interest_rate) > 0 && (
                              <p>Listed rate · {service.interest_rate}%</p>
                            )}
                            {Number(service.repayment_period_months) > 0 && (
                              <p>
                                Term · {service.repayment_period_months} months
                              </p>
                            )}
                          </div>
                        )}
                        {service.price ? (
                          <p className="text-lg font-semibold text-primary mb-3">
                            {formatCurrency(service.price)}
                          </p>
                        ) : null}
                        <Button asChild className="w-full">
                          <Link href={`/member/services/${service.id}/apply`}>
                            View and apply
                          </Link>
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            {/* Loan Products Tab */}
            <TabsContent value="loan-products">
              {loanTypes.length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center">
                    <Landmark className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                    <p className="text-muted-foreground">
                      No loan products available at this time.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
                  {loanTypes.map((loan) => (
                    <Card
                      key={loan.id}
                      className="min-w-0 gap-4 rounded-[20px] border-slate-200 bg-white transition-shadow hover:shadow-md [&_[data-slot=card-content]]:mt-auto"
                    >
                      <div className="px-4">
                        <ProductGallery name={loan.name} images={loan.images} />
                      </div>
                      <CardHeader className="pb-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <CardTitle className="text-lg">{loan.name}</CardTitle>
                          <Badge
                            variant={
                              loan.requires_approval ? "outline" : "secondary"
                            }
                          >
                            {loan.requires_approval
                              ? "Requires Approval"
                              : "Cooperative review"}
                          </Badge>
                        </div>
                        {loan.description && (
                          <CardDescription className="line-clamp-2">
                            {loan.description}
                          </CardDescription>
                        )}
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="grid gap-2 text-sm">
                          <div className="flex items-center gap-1 text-muted-foreground">
                            <Percent className="h-3.5 w-3.5" />
                            <span>
                              {loan.interest_rate}% per year ·{" "}
                              {loan.interest_type === "reducing"
                                ? "Reducing balance"
                                : "Flat rate"}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 text-muted-foreground">
                            <Clock className="h-3.5 w-3.5" />
                            <span>
                              {loan.processing_fee_percent || 0}% one-time fee ·{" "}
                              {loan.min_duration_months}–
                              {loan.max_duration_months} months
                            </span>
                          </div>
                        </div>
                        <div className="bg-muted rounded-lg p-3 text-sm space-y-1">
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">
                              Min amount
                            </span>
                            <span className="font-medium">
                              {formatCurrency(loan.min_amount)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">
                              Max amount
                            </span>
                            <span className="font-medium">
                              {formatCurrency(loan.max_amount)}
                            </span>
                          </div>
                        </div>
                        <Button asChild className="w-full">
                          <Link
                            href={`/member/loans?product=${encodeURIComponent(loan.id)}`}
                          >
                            View and apply
                            <ArrowRight className="ml-2 h-4 w-4" />
                          </Link>
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            {/* Savings Programs Tab */}
            <TabsContent value="savings-programs">
              {savingsPrograms.length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center">
                    <PiggyBank className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                    <p className="text-muted-foreground">
                      No savings programs available at this time.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
                  {savingsPrograms.map((program) => (
                    <Card
                      key={program.id}
                      className="min-w-0 gap-4 rounded-[20px] border-slate-200 bg-white transition-shadow hover:shadow-md [&_[data-slot=card-content]]:mt-auto"
                    >
                      <CardHeader className="pb-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <CardTitle className="text-lg">
                            {program.program_name}
                          </CardTitle>
                          <Badge variant="outline" className="capitalize">
                            {program.program_type || "Savings"}
                          </Badge>
                        </div>
                        {program.description && (
                          <CardDescription className="line-clamp-2">
                            {program.description}
                          </CardDescription>
                        )}
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="grid gap-2 text-sm">
                          {program.interest_rate ? (
                            <div className="flex items-center gap-1 text-muted-foreground">
                              <Percent className="h-3.5 w-3.5" />
                              <span>{program.interest_rate}% p.a.</span>
                            </div>
                          ) : null}
                          {program.duration_months ? (
                            <div className="flex items-center gap-1 text-muted-foreground">
                              <Clock className="h-3.5 w-3.5" />
                              <span>{program.duration_months} months</span>
                            </div>
                          ) : null}
                          {program.maturity_date ? (
                            <div className="flex items-center gap-1 text-muted-foreground">
                              <CalendarDays className="h-3.5 w-3.5" />
                              <span>
                                Matures{" "}
                                {new Date(
                                  program.maturity_date,
                                ).toLocaleDateString("en-NG", {
                                  month: "short",
                                  year: "numeric",
                                })}
                              </span>
                            </div>
                          ) : null}
                          {program.max_participants ? (
                            <div className="flex items-center gap-1 text-muted-foreground">
                              <Users className="h-3.5 w-3.5" />
                              <span>{program.max_participants} slots</span>
                            </div>
                          ) : null}
                        </div>
                        <div className="bg-muted rounded-lg p-3 text-sm space-y-1">
                          {program.min_contribution ? (
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">
                                Min contribution
                              </span>
                              <span className="font-medium">
                                {formatCurrency(program.min_contribution)}
                              </span>
                            </div>
                          ) : null}
                          {program.max_contribution ? (
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">
                                Max contribution
                              </span>
                              <span className="font-medium">
                                {formatCurrency(program.max_contribution)}
                              </span>
                            </div>
                          ) : null}
                          {program.target_amount ? (
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">
                                Target amount
                              </span>
                              <span className="font-medium">
                                {formatCurrency(program.target_amount)}
                              </span>
                            </div>
                          ) : null}
                        </div>
                        <Button asChild className="w-full">
                          <Link
                            href={`/member/savings?tab=programmes&programme=${encodeURIComponent(program.id)}`}
                          >
                            View programme
                            <ArrowRight className="ml-2 h-4 w-4" />
                          </Link>
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        )}
      </main>
    </div>
  );
}
