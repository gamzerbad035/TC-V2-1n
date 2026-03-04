'use client'

import { ReactNode } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface FormFieldWrapperProps {
  label: string
  required?: boolean
  error?: string
  isValid?: boolean
  hint?: string
  children: ReactNode
  className?: string
  showValidIcon?: boolean
}

/**
 * FormFieldWrapper Component
 * Provides consistent styling, validation states, and accessibility for form fields
 * Includes visual indicators for required fields, validation status, and error messages
 */
export function FormFieldWrapper({
  label,
  required = false,
  error,
  isValid = false,
  hint,
  children,
  className,
  showValidIcon = true,
}: FormFieldWrapperProps) {
  const hasError = Boolean(error)

  return (
    <div className={cn('w-full', className)}>
      <div className="flex items-center justify-between mb-2">
        <label className="text-sm font-medium text-foreground">
          {label}
          {required && (
            <span
              className="ml-1 text-red-500 font-semibold"
              title="This field is required"
              aria-label="required"
            >
              *
            </span>
          )}
        </label>
        {showValidIcon && isValid && !hasError && (
          <CheckCircle2 className="w-5 h-5 text-green-500" aria-label="Field is valid" />
        )}
      </div>

      {/* Wrapper for input with dynamic border color based on validation state */}
      <div
        className={cn(
          'relative rounded-lg border transition-all duration-200',
          hasError
            ? 'border-red-500 bg-red-50 dark:bg-red-950/20'
            : isValid && showValidIcon
              ? 'border-green-500 bg-green-50 dark:bg-green-950/20'
              : 'border-input bg-background'
        )}
      >
        {children}
      </div>

      {/* Error message with icon */}
      {hasError && (
        <div className="flex items-start gap-2 mt-2" role="alert">
          <AlertCircle className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0" aria-hidden="true" />
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        </div>
      )}

      {/* Hint text (only shown when no error) */}
      {hint && !hasError && (
        <p className="text-xs text-muted-foreground mt-1">{hint}</p>
      )}
    </div>
  )
}
