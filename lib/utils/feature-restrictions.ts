import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from "./subscription"

export type FeatureKey =
  | "member_management"
  | "member_details"
  | "add_members"
  | "savings_tracking"
  | "loan_management"
  | "financial_reports"
  | "sms_notifications"
  | "advanced_reports"
  | "role_based_access"
  | "data_export"
  | "guarantor_management"
  | "contribution_tracking"
  | "multi_branch"
  | "custom_reports"
  | "api_access"
  | "custom_branding"
  | "bank_integration"
  | "audit_logs"
  | "unlimited_products"

export interface FeatureAccess {
  hasAccess: boolean
  reason?: string
  upgradeRequired?: boolean
  currentLimit?: number
  requiredTier?: string
}

export interface OrganizationLimits {
  currentMemberCount: number
  currentAdminCount: number
  currentSmsCount?: number
}

/**
 * Check if an organization has access to a specific feature based on their subscription plan
 */
export function canAccessFeature(
  subscriptionPlan: SubscriptionPlan,
  feature: FeatureKey,
  limits?: OrganizationLimits,
): FeatureAccess {
  const plan = SUBSCRIPTION_PLANS[subscriptionPlan]
  const tier = plan?.tier || "trial"

  console.log("[v0] Checking feature access:", { subscriptionPlan, feature, tier, limits })

  switch (feature) {
    case "member_management":
      return { hasAccess: true } // All plans have basic member management

    case "member_details":
      // Basic plan has limited member details view
      if (tier === "trial" || tier === "basic") {
        return {
          hasAccess: true,
          reason: "Limited member information available on Basic plan",
        }
      }
      return { hasAccess: true }

    case "add_members":
      if (limits && plan.maxMembers !== null) {
        const canAdd = limits.currentMemberCount < plan.maxMembers
        return {
          hasAccess: canAdd,
          reason: canAdd ? undefined : `Member limit reached (${plan.maxMembers} maximum)`,
          currentLimit: plan.maxMembers,
          upgradeRequired: !canAdd,
          requiredTier: "standard",
        }
      }
      return { hasAccess: true }

    case "savings_tracking":
      return { hasAccess: true } // All plans

    case "loan_management":
      if (tier === "trial") {
        return {
          hasAccess: false,
          reason: "Loan management not available on trial",
          upgradeRequired: true,
          requiredTier: "basic",
        }
      }
      return { hasAccess: true }

    case "financial_reports":
      return { hasAccess: true } // All plans have some reports

    case "sms_notifications":
      if (tier === "trial" || tier === "basic") {
        return {
          hasAccess: false,
          reason: "SMS notifications available on Standard plan and above",
          upgradeRequired: true,
          requiredTier: "standard",
        }
      }
      return { hasAccess: true }

    case "advanced_reports":
      if (tier === "trial" || tier === "basic") {
        return {
          hasAccess: false,
          reason: "Advanced reporting available on Standard plan and above",
          upgradeRequired: true,
          requiredTier: "standard",
        }
      }
      return { hasAccess: true }

    case "role_based_access":
      if (tier === "trial" || tier === "basic") {
        return {
          hasAccess: false,
          reason: "Role-based access available on Standard plan and above",
          upgradeRequired: true,
          requiredTier: "standard",
        }
      }
      return { hasAccess: true }

    case "data_export":
      if (tier === "trial" || tier === "basic") {
        return {
          hasAccess: false,
          reason: "Data export available on Standard plan and above",
          upgradeRequired: true,
          requiredTier: "standard",
        }
      }
      return { hasAccess: true }

    case "guarantor_management":
      if (tier === "trial" || tier === "basic") {
        return {
          hasAccess: false,
          reason: "Guarantor management available on Standard plan and above",
          upgradeRequired: true,
          requiredTier: "standard",
        }
      }
      return { hasAccess: true }

    case "contribution_tracking":
      if (tier === "trial" || tier === "basic") {
        return {
          hasAccess: false,
          reason: "Contribution tracking available on Standard plan and above",
          upgradeRequired: true,
          requiredTier: "standard",
        }
      }
      return { hasAccess: true }

    case "unlimited_products":
      if (tier === "trial" || tier === "basic") {
        return {
          hasAccess: false,
          reason: "Unlimited savings & loan products available on Standard plan and above",
          upgradeRequired: true,
          requiredTier: "standard",
        }
      }
      return { hasAccess: true }

    case "multi_branch":
      if (tier !== "premium") {
        return {
          hasAccess: false,
          reason: "Multi-branch management available on Premium plan only",
          upgradeRequired: true,
          requiredTier: "premium",
        }
      }
      return { hasAccess: true }

    case "custom_reports":
      if (tier !== "premium") {
        return {
          hasAccess: false,
          reason: "Custom reports available on Premium plan only",
          upgradeRequired: true,
          requiredTier: "premium",
        }
      }
      return { hasAccess: true }

    case "api_access":
      if (tier !== "premium") {
        return {
          hasAccess: false,
          reason: "API access available on Premium plan only",
          upgradeRequired: true,
          requiredTier: "premium",
        }
      }
      return { hasAccess: true }

    case "custom_branding":
      if (tier !== "premium") {
        return {
          hasAccess: false,
          reason: "Custom branding available on Premium plan only",
          upgradeRequired: true,
          requiredTier: "premium",
        }
      }
      return { hasAccess: true }

    case "bank_integration":
      if (tier !== "premium") {
        return {
          hasAccess: false,
          reason: "Bank integration available on Premium plan only",
          upgradeRequired: true,
          requiredTier: "premium",
        }
      }
      return { hasAccess: true }

    case "audit_logs":
      if (tier === "trial" || tier === "basic") {
        return {
          hasAccess: false,
          reason: "Activity audit logs available on Standard plan and above",
          upgradeRequired: true,
          requiredTier: "standard",
        }
      }
      return { hasAccess: true }

    default:
      return { hasAccess: true }
  }
}

/**
 * Get a list of restricted features for a subscription plan
 */
export function getRestrictedFeatures(subscriptionPlan: SubscriptionPlan): FeatureKey[] {
  const allFeatures: FeatureKey[] = [
    "member_management",
    "member_details",
    "add_members",
    "savings_tracking",
    "loan_management",
    "financial_reports",
    "sms_notifications",
    "advanced_reports",
    "role_based_access",
    "data_export",
    "guarantor_management",
    "contribution_tracking",
    "multi_branch",
    "custom_reports",
    "api_access",
    "custom_branding",
    "bank_integration",
    "audit_logs",
    "unlimited_products",
  ]

  return allFeatures.filter((feature) => !canAccessFeature(subscriptionPlan, feature).hasAccess)
}

/**
 * Check if organization can add more members
 */
export function canAddMember(
  subscriptionPlan: SubscriptionPlan,
  currentMemberCount: number,
): { canAdd: boolean; message?: string } {
  const plan = SUBSCRIPTION_PLANS[subscriptionPlan]

  if (plan.maxMembers === null) {
    return { canAdd: true }
  }

  if (currentMemberCount >= plan.maxMembers) {
    return {
      canAdd: false,
      message: `You've reached your member limit of ${plan.maxMembers}. Upgrade to add more members.`,
    }
  }

  return { canAdd: true }
}

/**
 * Check if organization can add more admins
 */
export function canAddAdmin(
  subscriptionPlan: SubscriptionPlan,
  currentAdminCount: number,
): { canAdd: boolean; message?: string } {
  const plan = SUBSCRIPTION_PLANS[subscriptionPlan]

  if (plan.maxAdmins === null) {
    return { canAdd: true }
  }

  if (currentAdminCount >= plan.maxAdmins) {
    return {
      canAdd: false,
      message: `You've reached your admin limit of ${plan.maxAdmins}. Upgrade to add more admins.`,
    }
  }

  return { canAdd: true }
}

/**
 * Get upgrade message for a restricted feature
 */
export function getUpgradeMessage(feature: FeatureKey, currentTier: string): string {
  const featureNames: Record<FeatureKey, string> = {
    member_management: "Member Management",
    member_details: "Detailed Member Information",
    add_members: "Add More Members",
    savings_tracking: "Savings Tracking",
    loan_management: "Loan Management",
    financial_reports: "Financial Reports",
    sms_notifications: "SMS Notifications",
    advanced_reports: "Advanced Reports & Analytics",
    role_based_access: "Role-Based Access Control",
    data_export: "Data Export (Excel, PDF)",
    guarantor_management: "Loan Guarantor Management",
    contribution_tracking: "Contribution Tracking",
    multi_branch: "Multi-Branch Management",
    custom_reports: "Custom Reports",
    api_access: "API Access",
    custom_branding: "Custom Branding",
    bank_integration: "Bank Integration",
    audit_logs: "Activity Audit Logs",
    unlimited_products: "Unlimited Products",
  }

  return `${featureNames[feature]} is not available on your current plan. Upgrade to unlock this feature.`
}
