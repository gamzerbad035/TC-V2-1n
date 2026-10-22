import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Building2, Users, Wallet, TrendingUp } from "lucide-react";
interface Group {
  name?: string;
  status: string;
  count: number;
  amount?: number;
}
export interface PlatformReportData {
  cooperatives: number;
  active_cooperatives: number;
  members: number;
  active_members: number;
  disbursed_principal: number;
  outstanding_balance: number;
  completed_deposits: number;
  completed_repayments: number;
  organization_status: Group[];
  loan_status: Group[];
  plans: Group[];
  transactions: Group[];
  generated_at: string;
}
const money = (v: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(v);
function Breakdown({
  title,
  rows,
  amount = false,
}: {
  title: string;
  rows: Group[];
  amount?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-xs text-slate-400">
                <th className="pb-3 font-medium">Category / status</th>
                <th className="pb-3 text-right font-medium">Count</th>
                {amount && (
                  <th className="pb-3 text-right font-medium">Amount · NGN</th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td className="py-4 pr-3">
                    <span className="capitalize">
                      {r.name?.replaceAll("_", " ") || r.status}
                    </span>
                    {r.name && (
                      <span className="mt-1 block text-xs capitalize text-slate-400">
                        {r.status}
                      </span>
                    )}
                  </td>
                  <td className="py-4 text-right font-medium tabular-nums">
                    {r.count.toLocaleString()}
                  </td>
                  {amount && (
                    <td className="whitespace-nowrap py-4 pl-3 text-right text-xs tabular-nums">
                      {money(Number(r.amount || 0))}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && (
            <p className="py-8 text-center text-xs text-slate-500">
              No records yet
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
export function PlatformReport({ data }: { data: PlatformReportData }) {
  const metrics = [
    {
      title: "Cooperatives",
      value: data.cooperatives.toLocaleString(),
      hint: `${data.active_cooperatives} active / approved`,
      icon: Building2,
    },
    {
      title: "Members",
      value: data.members.toLocaleString(),
      hint: `${data.active_members} active members`,
      icon: Users,
    },
    {
      title: "Disbursed principal",
      value: money(data.disbursed_principal),
      hint: `${money(data.outstanding_balance)} outstanding balance`,
      icon: TrendingUp,
    },
    {
      title: "Completed deposits",
      value: money(data.completed_deposits),
      hint: `${money(data.completed_repayments)} recorded repayments`,
      icon: Wallet,
    },
  ];
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((m) => (
          <Card key={m.title}>
            <CardContent className="p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-slate-500">{m.title}</p>
                <m.icon className="h-4 w-4 text-indigo-500" />
              </div>
              <p className="mt-4 break-words text-2xl font-semibold tracking-tight">
                {m.value}
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-400">{m.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Breakdown
          title="Cooperative registration status"
          rows={data.organization_status}
        />
        <Breakdown title="Subscription portfolio" rows={data.plans} />
        <Breakdown
          title="Loan portfolio by status"
          rows={data.loan_status}
          amount
        />
        <Breakdown
          title="Transaction ledger by type and status"
          rows={data.transactions}
          amount
        />
      </div>
      <p className="rounded-xl border bg-white p-4 text-xs leading-6 text-slate-500">
        All figures aggregate the full database at{" "}
        {new Intl.DateTimeFormat("en-GB", {
          dateStyle: "medium",
          timeStyle: "medium",
          timeZone: "Africa/Lagos",
        }).format(new Date(data.generated_at))}{" "}
        WAT. Loan principal excludes pending, approved and rejected
        applications. Transaction figures reflect recorded ledger entries and
        require reconciliation with payment-provider settlements.
      </p>
    </div>
  );
}
