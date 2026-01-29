import { SUBSCRIPTION_PLANS, type SubscriptionPlan, type SubscriptionStatus } from "./subscription"

/**
 * Valid subscription plan values that match the database constraint
 * organizations_subscription_plan_check
 */
export const VALID_SUBSCRIPTION_PLANS = [
  "trial",
  "basic_monthly",
  "basic_annual",
  "standard_monthly",
  "standard_annual",
  "premium_monthly",
  "premium_annual",
] as const

/**
 * Valid subscription status values that match the database constraint
 */
export const VALID_SUBSCRIPTION_STATUSES = [
  "trial",
  "active",
  "expired",
  "paused",
  "suspended",
  "pending_payment",
  "cancelled",
] as const

/**
 * Type guard to check if a value is a valid subscription plan
 */
export function isValidSubscriptionPlan(plan: unknown): plan is SubscriptionPlan {
  if (typeof plan !== "string") return false
  return VALID_SUBSCRIPTION_PLANS.includes(plan as SubscriptionPlan)
}

/**
 * Type guard to check if a value is a valid subscription status
 */
export function isValidSubscriptionStatus(status: unknown): status is SubscriptionStatus {
  if (typeof status !== "string") return false
  return VALID_SUBSCRIPTION_STATUSES.includes(status as SubscriptionStatus)
}

/**
 * Validation result interface
 */
export interface ValidationResult {
  isValid: boolean
  plan?: SubscriptionPlan
  status?: SubscriptionStatus
  error?: string
  errorCode?: string
  suggestions?: string[]
}

/**
 * Validates subscription plan and returns detailed validation result
 */
export function validateSubscriptionPlan(plan: unknown): ValidationResult {
  // Check if plan is provided
  if (plan === undefined || plan === null || plan === "") {
    return {
      isValid: false,
      error: "Subscription plan is required",
      errorCode: "PLAN_REQUIRED",
      suggestions: ["Please select a subscription plan to continue"],
    }
  }

  // Check if plan is a string
  if (typeof plan !== "string") {
    return {
      isValid: false,
      error: "Invalid subscription plan format",
      errorCode: "PLAN_INVALID_FORMAT",
      suggestions: ["The subscription plan must be a valid text value"],
    }
  }

  // Check if plan is a valid option
  if (!isValidSubscriptionPlan(plan)) {
    const availablePlans = VALID_SUBSCRIPTION_PLANS.map((p) => {
      const details = SUBSCRIPTION_PLANS[p]
      return `${p} (${details.name})`
    }).join(", ")

    return {
      isValid: false,
      error: `Invalid subscription plan: "${plan}"`,
      errorCode: "PLAN_NOT_FOUND",
      suggestions: [
        "Please select a valid subscription plan",
        `Available plans: ${availablePlans}`,
        "If you're unsure, we recommend starting with the Standard Annual plan",
      ],
    }
  }

  // Validate plan exists in SUBSCRIPTION_PLANS config
  const planDetails = SUBSCRIPTION_PLANS[plan]
  if (!planDetails) {
    return {
      isValid: false,
      error: `Subscription plan "${plan}" is not configured`,
      errorCode: "PLAN_NOT_CONFIGURED",
      suggestions: ["Please contact support if this issue persists"],
    }
  }

  return {
    isValid: true,
    plan: plan,
  }
}

/**
 * Validates subscription status and returns detailed validation result
 */
export function validateSubscriptionStatus(status: unknown): ValidationResult {
  if (status === undefined || status === null || status === "") {
    return {
      isValid: false,
      error: "Subscription status is required",
      errorCode: "STATUS_REQUIRED",
    }
  }

  if (typeof status !== "string") {
    return {
      isValid: false,
      error: "Invalid subscription status format",
      errorCode: "STATUS_INVALID_FORMAT",
    }
  }

  if (!isValidSubscriptionStatus(status)) {
    return {
      isValid: false,
      error: `Invalid subscription status: "${status}"`,
      errorCode: "STATUS_NOT_FOUND",
      suggestions: [`Valid statuses: ${VALID_SUBSCRIPTION_STATUSES.join(", ")}`],
    }
  }

  return {
    isValid: true,
    status: status,
  }
}

/**
 * Get the initial subscription status based on the plan
 */
export function getInitialSubscriptionStatus(plan: SubscriptionPlan): SubscriptionStatus {
  if (plan === "trial") {
    return "trial"
  }
  return "pending_payment"
}

/**
 * Normalize a potentially invalid plan to a valid default
 */
export function normalizeSubscriptionPlan(plan: unknown, defaultPlan: SubscriptionPlan = "standard_annual"): SubscriptionPlan {
  const validation = validateSubscriptionPlan(plan)
  return validation.isValid && validation.plan ? validation.plan : defaultPlan
}

/**
 * Format validation error for user display
 */
export function formatValidationError(validation: ValidationResult): string {
  if (validation.isValid) return ""

  let message = validation.error || "Validation failed"

  if (validation.suggestions && validation.suggestions.length > 0) {
    message += "\n\n" + validation.suggestions.join("\n")
  }

  return message
}

/**
 * Get user-friendly error message for database constraint violations
 */
export function getConstraintViolationMessage(errorMessage: string): string {
  if (errorMessage.includes("organizations_subscription_plan_check")) {
    return "The selected subscription plan is invalid. Please choose from the available plans: Trial, Basic, Standard, or Premium (monthly or annual)."
  }

  if (errorMessage.includes("organizations_subscription_status_check")) {
    return "The subscription status is invalid. Please contact support if this issue persists."
  }

  if (errorMessage.includes("organizations_email_key")) {
    return "This organization email is already registered. Please use a different email address."
  }

  if (errorMessage.includes("organizations_cooperative_id_key")) {
    return "A cooperative with this ID already exists. Please try again."
  }

  if (errorMessage.includes("organizations_slug_key")) {
    return "This organization name is already taken. Please choose a different name."
  }

  // Default message
  return "An error occurred while creating your organization. Please check your information and try again."
}

/**
 * Comprehensive validation for organization creation
 */
export interface OrganizationValidationInput {
  orgName: string
  officialEmail: string
  subscriptionPlan: unknown
  adminName: string
  adminEmail: string
  password: string
}

export interface OrganizationValidationResult {
  isValid: boolean
  errors: { field: string; message: string }[]
  normalizedPlan?: SubscriptionPlan
}

export function validateOrganizationCreation(input: OrganizationValidationInput): OrganizationValidationResult {
  const errors: { field: string; message: string }[] = []

  // Validate organization name
  if (!input.orgName || input.orgName.trim().length < 3) {
    errors.push({
      field: "orgName",
      message: "Organization name must be at least 3 characters long",
    })
  }

  // Validate official email
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!input.officialEmail || !emailRegex.test(input.officialEmail)) {
    errors.push({
      field: "officialEmail",
      message: "Please enter a valid organization email address",
    })
  }

  // Validate subscription plan
  const planValidation = validateSubscriptionPlan(input.subscriptionPlan)
  if (!planValidation.isValid) {
    errors.push({
      field: "subscriptionPlan",
      message: planValidation.error || "Invalid subscription plan",
    })
  }

  // Validate admin name
  if (!input.adminName || input.adminName.trim().length < 2) {
    errors.push({
      field: "adminName",
      message: "Administrator name must be at least 2 characters long",
    })
  }

  // Validate admin email
  if (!input.adminEmail || !emailRegex.test(input.adminEmail)) {
    errors.push({
      field: "adminEmail",
      message: "Please enter a valid administrator email address",
    })
  }

  // Validate password
  if (!input.password || input.password.length < 8) {
    errors.push({
      field: "password",
      message: "Password must be at least 8 characters long",
    })
  }

  return {
    isValid: errors.length === 0,
    errors,
    normalizedPlan: planValidation.isValid ? planValidation.plan : undefined,
  }
}
