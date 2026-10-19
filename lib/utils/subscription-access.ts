import { SubscriptionPlan, Organization } from "@/lib/types";
import { SUBSCRIPTION_PLANS } from "./subscription";

/**
 * Subscription-based feature access control
 * This utility provides granular control over features based on subscription tiers
 */

export interface FeatureAccess {
  canAccess: boolean;
  reason?: string;
  upgradeRequired?: string;
}

export interface SubscriptionLimits {
  maxMembers: number | null;
  maxAdmins: number | null;
  hasAdvancedReporting: boolean;
  hasSMSNotifications: boolean;
  smsLimit: number | null;
  hasRoleBasedAccess: boolean;
  hasAuditTrail: boolean;
  hasDataExport: boolean;
  hasMultiBranch: boolean;
  hasCustomReports: boolean;
  hasAPIAccess: boolean;
  hasCustomBranding: boolean;
  hasPrioritySupport: boolean;
  hasDedicatedManager: boolean;
  hasTrainingSessions: boolean;
}

/**
 * Get subscription limits based on plan
 */
export function getSubscriptionLimits(
  plan: SubscriptionPlan,
): SubscriptionLimits {
  const planConfig = SUBSCRIPTION_PLANS[plan];
  const tier = planConfig?.tier || "trial";

  return {
    maxMembers: planConfig ? planConfig.maxMembers : 10,
    maxAdmins: planConfig ? planConfig.maxAdmins : 1,
    hasAdvancedReporting: tier === "standard" || tier === "premium",
    hasSMSNotifications: tier === "standard" || tier === "premium",
    smsLimit: tier === "standard" ? 500 : tier === "premium" ? null : 0,
    hasRoleBasedAccess: tier === "standard" || tier === "premium",
    hasAuditTrail: true,
    hasDataExport: tier === "standard" || tier === "premium",
    hasMultiBranch: tier === "premium",
    hasCustomReports: tier === "premium",
    hasAPIAccess: tier === "premium",
    hasCustomBranding: tier === "premium",
    hasPrioritySupport: tier === "standard" || tier === "premium",
    hasDedicatedManager: tier === "premium",
    hasTrainingSessions: tier === "premium",
  };
}

/**
 * Check if organization can add more members
 */
export function canAddMember(
  organization: Organization,
  currentMemberCount: number,
): FeatureAccess {
  const plan = organization.subscription_plan || "trial";
  const limits = getSubscriptionLimits(plan);

  if (limits.maxMembers === null) {
    return { canAccess: true };
  }

  if (currentMemberCount >= limits.maxMembers) {
    return {
      canAccess: false,
      reason: `Your ${SUBSCRIPTION_PLANS[plan].name} plan is limited to ${limits.maxMembers} members`,
      upgradeRequired: "standard",
    };
  }

  return { canAccess: true };
}

/**
 * Check if organization can add more admins
 */
export function canAddAdmin(
  organization: Organization,
  currentAdminCount: number,
): FeatureAccess {
  const plan = organization.subscription_plan || "trial";
  const limits = getSubscriptionLimits(plan);

  if (limits.maxAdmins === null) {
    return { canAccess: true };
  }

  if (currentAdminCount >= limits.maxAdmins) {
    return {
      canAccess: false,
      reason: `Your ${SUBSCRIPTION_PLANS[plan].name} plan is limited to ${limits.maxAdmins} admin user(s)`,
      upgradeRequired: "standard",
    };
  }

  return { canAccess: true };
}

/**
 * Check if organization has access to advanced reporting
 */
export function canAccessAdvancedReporting(
  organization: Organization,
): FeatureAccess {
  const plan = organization.subscription_plan || "trial";
  const limits = getSubscriptionLimits(plan);

  if (!limits.hasAdvancedReporting) {
    return {
      canAccess: false,
      reason:
        "Advanced reporting is only available on Standard and Premium plans",
      upgradeRequired: "standard",
    };
  }

  return { canAccess: true };
}

/**
 * Check if organization can send SMS notifications
 */
export function canSendSMS(
  organization: Organization,
  currentMonthSMSCount: number = 0,
): FeatureAccess {
  const plan = organization.subscription_plan || "trial";
  const limits = getSubscriptionLimits(plan);

  if (!limits.hasSMSNotifications) {
    return {
      canAccess: false,
      reason:
        "SMS notifications are only available on Standard and Premium plans",
      upgradeRequired: "standard",
    };
  }

  if (limits.smsLimit !== null && currentMonthSMSCount >= limits.smsLimit) {
    return {
      canAccess: false,
      reason: `You've reached your SMS limit of ${limits.smsLimit} messages this month`,
      upgradeRequired: "premium",
    };
  }

  return { canAccess: true };
}

/**
 * Check if organization has role-based access control
 */
export function hasRoleBasedAccess(organization: Organization): FeatureAccess {
  const plan = organization.subscription_plan || "trial";
  const limits = getSubscriptionLimits(plan);

  if (!limits.hasRoleBasedAccess) {
    return {
      canAccess: false,
      reason:
        "Role-based access control is only available on Standard and Premium plans",
      upgradeRequired: "standard",
    };
  }

  return { canAccess: true };
}

/**
 * Check if organization has audit trail feature
 */
export function hasAuditTrail(organization: Organization): FeatureAccess {
  const plan = organization.subscription_plan || "trial";
  const limits = getSubscriptionLimits(plan);

  if (!limits.hasAuditTrail) {
    return {
      canAccess: false,
      reason: "Audit trail is only available on Standard and Premium plans",
      upgradeRequired: "standard",
    };
  }

  return { canAccess: true };
}

/**
 * Check if organization can export data
 */
export function canExportData(organization: Organization): FeatureAccess {
  const plan = organization.subscription_plan || "trial";
  const limits = getSubscriptionLimits(plan);

  if (!limits.hasDataExport) {
    return {
      canAccess: false,
      reason: "Data export is only available on Standard and Premium plans",
      upgradeRequired: "standard",
    };
  }

  return { canAccess: true };
}

/**
 * Check if organization can use multi-branch feature
 */
export function canUseMultiBranch(organization: Organization): FeatureAccess {
  const plan = organization.subscription_plan || "trial";
  const limits = getSubscriptionLimits(plan);

  if (!limits.hasMultiBranch) {
    return {
      canAccess: false,
      reason: "Multi-branch management is only available on the Premium plan",
      upgradeRequired: "premium",
    };
  }

  return { canAccess: true };
}

/**
 * Check if organization can create custom reports
 */
export function canCreateCustomReports(
  organization: Organization,
): FeatureAccess {
  const plan = organization.subscription_plan || "trial";
  const limits = getSubscriptionLimits(plan);

  if (!limits.hasCustomReports) {
    return {
      canAccess: false,
      reason: "Custom reports are only available on the Premium plan",
      upgradeRequired: "premium",
    };
  }

  return { canAccess: true };
}

/**
 * Check if organization has API access
 */
export function hasAPIAccess(organization: Organization): FeatureAccess {
  const plan = organization.subscription_plan || "trial";
  const limits = getSubscriptionLimits(plan);

  if (!limits.hasAPIAccess) {
    return {
      canAccess: false,
      reason: "API access is only available on the Premium plan",
      upgradeRequired: "premium",
    };
  }

  return { canAccess: true };
}

/**
 * Check if subscription is active and valid
 * Returns detailed status information for handling expired trials
 */
export interface SubscriptionValidationResult {
  isValid: boolean;
  status: "valid" | "expired" | "cancelled" | "missing_end_date" | "unknown";
  daysRemaining?: number;
  shouldUpdateStatus?: boolean;
}

export function isSubscriptionValid(organization: Organization): boolean {
  const result = validateSubscriptionStatus(organization);
  return result.isValid;
}

/**
 * Detailed subscription validation with status information
 */
export function validateSubscriptionStatus(
  organization: Organization,
): SubscriptionValidationResult {
  const now = new Date();

  // Trial status - MUST have a valid end date
  if (organization.subscription_status === "trial") {
    // CRITICAL: If no end date is set, trial is INVALID (prevents indefinite access)
    if (!organization.subscription_end_date) {
      console.warn(
        "[v0] Trial organization missing subscription_end_date:",
        organization.id,
      );
      return {
        isValid: false,
        status: "missing_end_date",
        shouldUpdateStatus: true,
      };
    }

    const endDate = new Date(organization.subscription_end_date);
    const daysRemaining = Math.ceil(
      (endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
    );

    if (!Number.isFinite(endDate.getTime()) || endDate <= now) {
      // Trial has expired - mark for status update
      return {
        isValid: false,
        status: "expired",
        daysRemaining: daysRemaining,
        shouldUpdateStatus: true,
      };
    }

    return {
      isValid: true,
      status: "valid",
      daysRemaining: daysRemaining,
    };
  }

  // Active subscriptions must have a valid end date
  if (organization.subscription_status === "active") {
    if (!organization.subscription_end_date) {
      return {
        isValid: false,
        status: "missing_end_date",
        shouldUpdateStatus: true,
      };
    }

    const endDate = new Date(organization.subscription_end_date);
    const daysRemaining = Math.ceil(
      (endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
    );

    if (!Number.isFinite(endDate.getTime()) || endDate <= now) {
      return {
        isValid: false,
        status: "expired",
        daysRemaining: daysRemaining,
        shouldUpdateStatus: true,
      };
    }

    return {
      isValid: true,
      status: "valid",
      daysRemaining: daysRemaining,
    };
  }

  // Expired or cancelled status
  if (organization.subscription_status === "expired") {
    return {
      isValid: false,
      status: "expired",
    };
  }

  if (organization.subscription_status === "cancelled") {
    return {
      isValid: false,
      status: "cancelled",
    };
  }

  return {
    isValid: false,
    status: "unknown",
  };
}

/**
 * Get upgrade recommendation based on current needs
 */
export function getUpgradeRecommendation(
  organization: Organization,
  needs: {
    needsMoreMembers?: boolean;
    needsMoreAdmins?: boolean;
    needsSMS?: boolean;
    needsAdvancedReporting?: boolean;
    needsMultiBranch?: boolean;
    needsAPIAccess?: boolean;
  },
): { recommendedPlan: string; reasons: string[] } {
  const currentPlan = organization.subscription_plan || "trial";
  const currentTier = SUBSCRIPTION_PLANS[currentPlan]?.tier;

  const reasons: string[] = [];

  if (needs.needsMultiBranch || needs.needsAPIAccess) {
    reasons.push("Multi-branch management and API access");
    return { recommendedPlan: "premium", reasons };
  }

  if (
    needs.needsMoreMembers ||
    needs.needsMoreAdmins ||
    needs.needsSMS ||
    needs.needsAdvancedReporting
  ) {
    if (currentTier === "trial" || currentTier === "basic") {
      if (needs.needsMoreMembers) reasons.push("Support for up to 500 members");
      if (needs.needsMoreAdmins) reasons.push("Up to 5 admin users");
      if (needs.needsSMS) reasons.push("SMS notifications");
      if (needs.needsAdvancedReporting) reasons.push("Advanced reporting");
      return { recommendedPlan: "standard", reasons };
    }
  }

  if (currentTier === "trial") {
    reasons.push("Full feature access");
    return { recommendedPlan: "basic", reasons };
  }

  return { recommendedPlan: currentPlan, reasons: [] };
}

/**
 * Format feature restriction message for UI
 */
export function getFeatureRestrictionMessage(access: FeatureAccess): string {
  if (access.canAccess) return "";

  let message =
    access.reason || "This feature is not available on your current plan";
  if (access.upgradeRequired) {
    const planName =
      access.upgradeRequired === "standard" ? "Standard" : "Premium";
    message += `. Upgrade to ${planName} to unlock this feature.`;
  }

  return message;
}
