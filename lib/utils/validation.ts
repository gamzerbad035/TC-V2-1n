/**
 * Validation utilities for form inputs across the CoovantaOS system
 */

/**
 * Strong password validation
 * Requirements:
 * - Minimum 8 characters
 * - At least 1 uppercase letter
 * - At least 1 lowercase letter
 * - At least 1 number
 * - At least 1 special character
 */
export const passwordSymbol = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/

export function validatePassword(password: string): { isValid: boolean; error?: string } {
  if (!password || password.length < 8) {
    return {
      isValid: false,
      error: "Password must be at least 8 characters long",
    }
  }

  if (!/[A-Z]/.test(password)) {
    return {
      isValid: false,
      error: "Password must contain at least 1 uppercase letter",
    }
  }

  if (!/[a-z]/.test(password)) {
    return {
      isValid: false,
      error: "Password must contain at least 1 lowercase letter",
    }
  }

  if (!/[0-9]/.test(password)) {
    return {
      isValid: false,
      error: "Password must contain at least 1 number",
    }
  }

  if (!passwordSymbol.test(password)) {
    return {
      isValid: false,
      error: "Password must contain at least 1 special character (!@#$%^&* etc.)",
    }
  }

  return { isValid: true }
}

/**
 * Age validation - Must be 18 years or older
 */
export function validateAge(dateOfBirth: string | Date): { isValid: boolean; error?: string; age?: number } {
  if (!dateOfBirth) {
    return {
      isValid: false,
      error: "Date of birth is required",
    }
  }

  const dob = typeof dateOfBirth === "string" ? new Date(dateOfBirth) : dateOfBirth
  const today = new Date()

  // Calculate age
  let age = today.getFullYear() - dob.getFullYear()
  const monthDiff = today.getMonth() - dob.getMonth()

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age--
  }

  if (age < 18) {
    return {
      isValid: false,
      error: "You must be at least 18 years old to register",
      age,
    }
  }

  // Reasonable maximum age check (150 years)
  if (age > 150) {
    return {
      isValid: false,
      error: "Please enter a valid date of birth",
      age,
    }
  }

  return { isValid: true, age }
}

/**
 * Get password strength indicator
 */
export function getPasswordStrength(password: string): {
  strength: "weak" | "medium" | "strong"
  score: number
  feedback: string[]
} {
  let score = 0
  const feedback: string[] = []

  if (password.length >= 8) score++
  else feedback.push("Use at least 8 characters")

  if (password.length >= 12) score++

  if (/[a-z]/.test(password)) score++
  else feedback.push("Include lowercase letters")

  if (/[A-Z]/.test(password)) score++
  else feedback.push("Include uppercase letters")

  if (/[0-9]/.test(password)) score++
  else feedback.push("Include numbers")

  if (/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) score++
  else feedback.push("Include special characters")

  let strength: "weak" | "medium" | "strong" = "weak"
  if (score >= 5) strength = "strong"
  else if (score >= 3) strength = "medium"

  return { strength, score, feedback }
}

/**
 * Email validation
 */
export function validateEmail(email: string): { isValid: boolean; error?: string } {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

  if (!email || !emailRegex.test(email)) {
    return {
      isValid: false,
      error: "Please enter a valid email address",
    }
  }

  return { isValid: true }
}

/**
 * Phone number validation (Nigerian format)
 */
export function validatePhoneNumber(phone: string): { isValid: boolean; error?: string } {
  // Remove all non-digit characters
  const cleaned = phone.replace(/\D/g, "")

  // Nigerian phone numbers are 11 digits (starting with 0) or 10 digits (without 0)
  // International format: +234 followed by 10 digits
  if (cleaned.length === 11 && cleaned.startsWith("0")) {
    return { isValid: true }
  }

  if (cleaned.length === 10) {
    return { isValid: true }
  }

  if (cleaned.length === 13 && cleaned.startsWith("234")) {
    return { isValid: true }
  }

  return {
    isValid: false,
    error: "Please enter a valid Nigerian phone number (e.g., 08012345678)",
  }
}
