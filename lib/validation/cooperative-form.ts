/**
 * Cooperative Registration Form Validation Utilities
 * Provides comprehensive field validation for all input types
 */

export interface ValidationError {
  field: string
  message: string
  type: 'error' | 'warning'
}

export interface ValidationResult {
  isValid: boolean
  error?: string
}

/**
 * Email validation
 * Validates format and basic structure
 */
export const validateEmail = (email: string): ValidationResult => {
  if (!email || email.trim().length === 0) {
    return { isValid: false, error: 'Email is required' }
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(email)) {
    return { isValid: false, error: 'Please enter a valid email address' }
  }

  if (email.length > 254) {
    return { isValid: false, error: 'Email is too long' }
  }

  return { isValid: true }
}

/**
 * Phone number validation
 * Accepts various phone formats
 */
export const validatePhone = (phone: string): ValidationResult => {
  if (!phone || phone.trim().length === 0) {
    return { isValid: false, error: 'Phone number is required' }
  }

  // Remove common phone formatting characters
  const cleanedPhone = phone.replace(/[\s\-()\.+]/g, '')

  // Check if it contains only digits
  if (!/^\d+$/.test(cleanedPhone)) {
    return { isValid: false, error: 'Phone number must contain only digits and common formatting characters' }
  }

  // Check length (most countries use 10-15 digits)
  if (cleanedPhone.length < 10 || cleanedPhone.length > 15) {
    return { isValid: false, error: 'Phone number must be between 10 and 15 digits' }
  }

  return { isValid: true }
}

/**
 * Text field validation (names, organization names, etc.)
 */
export const validateTextField = (
  value: string,
  fieldName: string,
  options?: {
    minLength?: number
    maxLength?: number
    allowNumbers?: boolean
  }
): ValidationResult => {
  if (!value || value.trim().length === 0) {
    return { isValid: false, error: `${fieldName} is required` }
  }

  const trimmedValue = value.trim()
  const minLength = options?.minLength || 2
  const maxLength = options?.maxLength || 255

  if (trimmedValue.length < minLength) {
    return { isValid: false, error: `${fieldName} must be at least ${minLength} characters long` }
  }

  if (trimmedValue.length > maxLength) {
    return { isValid: false, error: `${fieldName} must not exceed ${maxLength} characters` }
  }

  if (!options?.allowNumbers) {
    // Check for at least one letter (allow special characters and spaces)
    if (!/[a-zA-Z]/.test(trimmedValue)) {
      return { isValid: false, error: `${fieldName} must contain at least one letter` }
    }
  }

  return { isValid: true }
}

/**
 * Password validation
 */
export const validatePassword = (password: string): ValidationResult => {
  if (!password || password.length === 0) {
    return { isValid: false, error: 'Password is required' }
  }

  if (password.length < 8) {
    return { isValid: false, error: 'Password must be at least 8 characters long' }
  }

  if (new TextEncoder().encode(password).length > 72) {
    return { isValid: false, error: 'Password must not exceed 72 bytes' }
  }

  // Check for at least one uppercase letter
  if (!/[A-Z]/.test(password)) {
    return { isValid: false, error: 'Password must contain at least one uppercase letter' }
  }

  // Check for at least one lowercase letter
  if (!/[a-z]/.test(password)) {
    return { isValid: false, error: 'Password must contain at least one lowercase letter' }
  }

  if (!/[^A-Za-z0-9]/.test(password)) {
    return { isValid: false, error: 'Password must contain at least one symbol' }
  }

  // Check for at least one number
  if (!/\d/.test(password)) {
    return { isValid: false, error: 'Password must contain at least one number' }
  }

  return { isValid: true }
}

/**
 * Dropdown/Select validation
 */
export const validateSelect = (value: string | null | undefined, fieldName: string): ValidationResult => {
  if (!value || value.trim().length === 0) {
    return { isValid: false, error: `${fieldName} must be selected` }
  }

  return { isValid: true }
}

/**
 * Checkbox validation (for terms, agreement, etc.)
 */
export const validateCheckbox = (checked: boolean, fieldName: string): ValidationResult => {
  if (!checked) {
    return { isValid: false, error: `You must accept ${fieldName}` }
  }

  return { isValid: true }
}

/**
 * URL validation
 */
export const validateUrl = (url: string, fieldName: string, isRequired: boolean = true): ValidationResult => {
  if (!url || url.trim().length === 0) {
    if (isRequired) {
      return { isValid: false, error: `${fieldName} is required` }
    }
    return { isValid: true }
  }

  try {
    new URL(url)
    return { isValid: true }
  } catch {
    return { isValid: false, error: `${fieldName} must be a valid URL` }
  }
}

/**
 * Numeric field validation
 */
export const validateNumber = (
  value: string | number,
  fieldName: string,
  options?: {
    min?: number
    max?: number
    isInteger?: boolean
  }
): ValidationResult => {
  if (value === '' || value === null || value === undefined) {
    return { isValid: false, error: `${fieldName} is required` }
  }

  const numValue = typeof value === 'string' ? parseFloat(value) : value

  if (isNaN(numValue)) {
    return { isValid: false, error: `${fieldName} must be a valid number` }
  }

  if (options?.isInteger && !Number.isInteger(numValue)) {
    return { isValid: false, error: `${fieldName} must be a whole number` }
  }

  if (options?.min !== undefined && numValue < options.min) {
    return { isValid: false, error: `${fieldName} must be at least ${options.min}` }
  }

  if (options?.max !== undefined && numValue > options.max) {
    return { isValid: false, error: `${fieldName} must not exceed ${options.max}` }
  }

  return { isValid: true }
}

/**
 * Address field validation
 */
export const validateAddress = (address: string, fieldName: string = 'Address'): ValidationResult => {
  if (!address || address.trim().length === 0) {
    return { isValid: false, error: `${fieldName} is required` }
  }

  const trimmedAddress = address.trim()

  if (trimmedAddress.length < 5) {
    return { isValid: false, error: `${fieldName} must be at least 5 characters long` }
  }

  if (trimmedAddress.length > 500) {
    return { isValid: false, error: `${fieldName} must not exceed 500 characters` }
  }

  return { isValid: true }
}

/**
 * Cooperative Name validation (business rules specific)
 */
export const validateCooperativeName = (name: string): ValidationResult => {
  if (!name || name.trim().length === 0) {
    return { isValid: false, error: 'Cooperative name is required' }
  }

  const trimmedName = name.trim()

  if (trimmedName.length < 3) {
    return { isValid: false, error: 'Cooperative name must be at least 3 characters long' }
  }

  if (trimmedName.length > 255) {
    return { isValid: false, error: 'Cooperative name must not exceed 255 characters' }
  }

  // Cooperative name should contain at least one letter
  if (!/[a-zA-Z]/.test(trimmedName)) {
    return { isValid: false, error: 'Cooperative name must contain at least one letter' }
  }

  return { isValid: true }
}

/**
 * Validate entire cooperative form
 */
export interface CooperativeFormData {
  name: string
  adminName: string
  email: string
  phone: string
  address: string
  industry?: string
  membershipFee?: number
  planType?: string
  termsAccepted?: boolean
  password: string
}

export const validateCooperativeForm = (formData: Partial<CooperativeFormData>): ValidationError[] => {
  const errors: ValidationError[] = []

  // Cooperative Name
  const nameResult = validateCooperativeName(formData.name || '')
  if (!nameResult.isValid) {
    errors.push({
      field: 'name',
      message: nameResult.error || 'Invalid cooperative name',
      type: 'error',
    })
  }

  // Admin Name
  const adminNameResult = validateTextField(formData.adminName || '', 'Admin name', {
    minLength: 2,
    maxLength: 255,
  })
  if (!adminNameResult.isValid) {
    errors.push({
      field: 'adminName',
      message: adminNameResult.error || 'Invalid admin name',
      type: 'error',
    })
  }

  // Email
  const emailResult = validateEmail(formData.email || '')
  if (!emailResult.isValid) {
    errors.push({
      field: 'email',
      message: emailResult.error || 'Invalid email',
      type: 'error',
    })
  }

  // Phone
  const phoneResult = validatePhone(formData.phone || '')
  if (!phoneResult.isValid) {
    errors.push({
      field: 'phone',
      message: phoneResult.error || 'Invalid phone number',
      type: 'error',
    })
  }

  // Address
  const addressResult = validateAddress(formData.address || '')
  if (!addressResult.isValid) {
    errors.push({
      field: 'address',
      message: addressResult.error || 'Invalid address',
      type: 'error',
    })
  }

  // Industry (if provided)
  if (formData.industry) {
    const industryResult = validateSelect(formData.industry, 'Industry')
    if (!industryResult.isValid) {
      errors.push({
        field: 'industry',
        message: industryResult.error || 'Please select an industry',
        type: 'error',
      })
    }
  }

  // Plan Type (if provided)
  if (formData.planType) {
    const planResult = validateSelect(formData.planType, 'Plan')
    if (!planResult.isValid) {
      errors.push({
        field: 'planType',
        message: planResult.error || 'Please select a plan',
        type: 'error',
      })
    }
  }

  // Password
  const passwordResult = validatePassword(formData.password || '')
  if (!passwordResult.isValid) {
    errors.push({
      field: 'password',
      message: passwordResult.error || 'Invalid password',
      type: 'error',
    })
  }

  return errors
}
