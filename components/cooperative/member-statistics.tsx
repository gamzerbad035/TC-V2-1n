"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Users,
  UserCheck,
  UserX,
  UserMinus,
  TrendingUp,
  AlertCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription";
import type { SubscriptionPlan } from "@/lib/utils/subscription";

interface MemberStatisticsProps {
  stats: {
    totalRegistered: number;
    activeMembers: number;
    pendingMembers: number;
    suspendedMembers: number;
    inactiveMembers: number;
    membersLeft: number;
    maxMembers: number | null;
    percentageUsed: number;
    subscriptionPlan: SubscriptionPlan;
  };
}

export function MemberStatistics({ stats }: MemberStatisticsProps) {
  const planDetails = SUBSCRIPTION_PLANS[stats.subscriptionPlan];
  const isNearLimit = stats.maxMembers && stats.percentageUsed >= 80;
  const isAtLimit =
    stats.maxMembers && stats.totalRegistered >= stats.maxMembers;

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mb-6">
      {/* Total Registered Members */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Members</CardTitle>
          <Users className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.totalRegistered}</div>
          <p className="text-xs text-muted-foreground mt-1">
            {stats.maxMembers ? (
              <>
                {Math.max(0, stats.maxMembers - stats.totalRegistered)}{" "}
                remaining on {planDetails?.name || "current plan"}
              </>
            ) : (
              "Unlimited members on Premium plan"
            )}
          </p>
          {stats.maxMembers && (
            <div className="mt-3">
              <Progress value={stats.percentageUsed} className="h-2" />
              <p className="text-xs text-muted-foreground mt-1">
                {stats.percentageUsed}% of limit used
              </p>
            </div>
          )}
          {isAtLimit && (
            <Badge variant="destructive" className="mt-2">
              <AlertCircle className="h-3 w-3 mr-1" />
              Limit Reached
            </Badge>
          )}
          {isNearLimit && !isAtLimit && (
            <Badge
              variant="secondary"
              className="mt-2 bg-orange-100 text-orange-700"
            >
              <AlertCircle className="h-3 w-3 mr-1" />
              Near Limit
            </Badge>
          )}
        </CardContent>
      </Card>

      {/* Active Members */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Active Members</CardTitle>
          <UserCheck className="h-4 w-4 text-green-600" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-green-600">
            {stats.activeMembers}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {stats.totalRegistered > 0
              ? `${Math.round((stats.activeMembers / stats.totalRegistered) * 100)}% of total`
              : "No members yet"}
          </p>
          {stats.pendingMembers > 0 && (
            <div className="mt-2">
              <Badge
                variant="secondary"
                className="bg-yellow-100 text-yellow-700"
              >
                {stats.pendingMembers} pending approval
              </Badge>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Members Who Left */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">
            Inactive or suspended
          </CardTitle>
          <UserX className="h-4 w-4 text-red-600" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-red-600">
            {stats.membersLeft}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Inactive and suspended members
          </p>
          <div className="mt-2 space-y-1">
            {stats.inactiveMembers > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <UserMinus className="h-3 w-3 text-gray-500" />
                <span className="text-gray-600">
                  {stats.inactiveMembers} inactive
                </span>
              </div>
            )}
            {stats.suspendedMembers > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <UserX className="h-3 w-3 text-orange-500" />
                <span className="text-orange-600">
                  {stats.suspendedMembers} suspended
                </span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Growth & Retention */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Retention Rate</CardTitle>
          <TrendingUp className="h-4 w-4 text-blue-600" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-blue-600">
            {stats.totalRegistered > 0
              ? `${Math.round(((stats.totalRegistered - stats.membersLeft) / stats.totalRegistered) * 100)}%`
              : "N/A"}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Member retention percentage
          </p>
          <div className="mt-2">
            <p className="text-xs">
              <span className="font-medium">
                {stats.activeMembers + stats.pendingMembers}
              </span>{" "}
              active/pending
            </p>
            <p className="text-xs text-red-600">
              <span className="font-medium">{stats.membersLeft}</span> left or
              suspended
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
