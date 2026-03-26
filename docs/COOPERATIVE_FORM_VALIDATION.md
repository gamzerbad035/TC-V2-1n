# Cooperative Registration Form - Validation Guide

## Overview

The Cooperative Registration Form has been completely redesigned with comprehensive field-level validation, real-time feedback, and enhanced user experience. This document outlines the validation system, field requirements, and technical implementation.

## Field Requirements

All fields in the cooperative registration form are **mandatory** and must be completed before submission:

### 1. **Cooperative Name** (Required)
- **Type**: Text Input
- **Minimum Length**: 3 characters
- **Maximum Length**: 255 characters
- **Rules**:
  - Must not be empty
  - Must contain at least one letter
  - Cannot be only numbers or special characters
- **Error Messages**:
  - "Cooperative name is required"
  - "Cooperative name must be at least 3 characters long"
  - "Cooperative name must not exceed 255 characters"
  - "Cooperative name must contain at least one letter"
- **Example**: "Staff Marketplace Cooperative Society"

### 2. **Administrator Name** (Required)
- **Type**: Text Input
- **Minimum Length**: 2 characters
- **Maximum Length**: 255 characters
- **Rules**:
  - Must not be empty
  - Must contain at least one letter
  - Whitespace is trimmed
- **Error Messages**:
  - "Administrator name is required"
  - "Administrator name must be at least 2 characters long"
  - "Administrator name must not exceed 255 characters"
  - "Administrator name must contain at least one letter"
- **Example**: "John Okoro"

### 3. **Email Address** (Required)
- **Type**: Email Input
- **Format**: valid@example.com
- **Maximum Length**: 254 characters (RFC 5321)
- **Rules**:
  - Must not be empty
  - Must be a valid email format
  - Must follow RFC standards
  - Used for login credentials delivery
- **Error Messages**:
  - "Email is required"
  - "Please enter a valid email address"
  - "Email is too long"
- **Example**: "admin@cooperative.com"

### 4. **Phone Number** (Required)
- **Type**: Telephone Input
- **Length**: 10-15 digits after cleaning
- **Accepted Formats**:
  - +234 8012345678
  - 08012345678
  - (801) 234-5678
  - +234-801-234-5678
- **Rules**:
  - Must not be empty
  - Must contain 10-15 digits
  - Accepts common formatting characters: spaces, hyphens, dots, parentheses, plus
  - Automatically cleaned before validation
- **Error Messages**:
  - "Phone number is required"
  - "Phone number must contain only digits and common formatting characters"
  - "Phone number must be between 10 and 15 digits"
- **Example**: "+234 801 234 5678"

### 5. **Physical Address** (Required)
- **Type**: Textarea
- **Minimum Length**: 5 characters
- **Maximum Length**: 500 characters
- **Rules**:
  - Must not be empty
  - Must contain sufficient detail for physical location identification
  - Whitespace is trimmed
- **Error Messages**:
  - "Address is required"
  - "Address must be at least 5 characters long"
  - "Address must not exceed 500 characters"
- **Example**: "123 Business Street, Lagos, Nigeria, 100001"

### 6. **Subscription Plan** (Required)
- **Type**: Plan Selector Component
- **Available Options**:
  - Trial Plan
  - Standard Monthly
  - Standard Annual
  - Premium Monthly
  - Premium Annual
- **Rules**:
  - Must select one plan
  - Cannot be empty or null
- **Error Messages**:
  - "Subscription Plan must be selected"
- **Default**: Standard Annual (standard_annual)

### 7. **Default Password** (Required)
- **Type**: Password Input (with visibility toggle)
- **Minimum Length**: 8 characters
- **Maximum Length**: 128 characters
- **Rules**:
  - Must not be empty
  - Must contain at least one uppercase letter (A-Z)
  - Must contain at least one lowercase letter (a-z)
  - Must contain at least one number (0-9)
  - Special characters are optional but recommended
  - Password is sent to cooperative administrator
- **Error Messages**:
  - "Password is required"
  - "Password must be at least 8 characters long"
  - "Password must not exceed 128 characters"
  - "Password must contain at least one uppercase letter"
  - "Password must contain at least one lowercase letter"
  - "Password must contain at least one number"
- **Example**: "SecurePass123!"

## Validation Stages

### Stage 1: Real-Time Field Validation (On Blur)
When a user exits a field:
1. Field is marked as "touched"
2. Validation function runs for that specific field
3. Error message appears if validation fails
4. Field border changes:
   - **Gray**: Initial state or neutral
   - **Green**: Valid input (with checkmark icon)
   - **Red**: Invalid input (with error icon)

### Stage 2: Live Validation (While Typing)
After a field has been touched:
1. Validation runs as user types
2. Error messages update in real-time
3. Visual feedback updates immediately
4. Submit button remains disabled if validation fails

### Stage 3: Final Validation (On Submit)
When user clicks "Create Cooperative":
1. All fields are marked as "touched"
2. Complete form validation occurs
3. All errors are collected and displayed
4. Submit is prevented if any errors exist
5. Clear error message guides user to corrections

## Visual Feedback System

### Required Field Indicators
- Red asterisk (*) appears next to required field labels
- Clear visual hierarchy distinguishes mandatory fields

### Validation Status Indicators
- **Success State (Green)**:
  - Green border on field container
  - Green checkmark icon on the right
  - Light green background
  - Field has been touched and is valid

- **Error State (Red)**:
  - Red border on field container
  - Red alert icon
  - Light red/pink background
  - Error message displays below field with icon
  - Field is marked as touched and contains invalid data

- **Neutral State (Gray)**:
  - Default gray border
  - No icons
  - Standard background color
  - Field is untouched

### Field Status Display
- Hint text appears below untouched fields to provide guidance
- Error text appears below touched fields with validation errors
- Helper text explains password requirements
- Inline password visibility toggle (eye icon)

## Accessibility Features

### ARIA Attributes
- `aria-required="true"` on all required input fields
- `aria-label` on form buttons and icons
- `aria-describedby` linking fields to error/hint messages
- `role="alert"` on error message containers

### Semantic HTML
- Proper `<label>` elements associated with inputs via `id`
- `required` attribute on form controls
- Semantic form structure with clear sections
- Proper heading hierarchy

### Keyboard Navigation
- All fields are keyboard accessible
- Tab order follows logical flow
- Submit button can be focused and activated
- Password visibility toggle can be accessed via keyboard
- Clear focus states for all interactive elements

### Screen Reader Support
- Form labels are announced
- Required status is communicated
- Error messages are announced as alerts
- Field hints and helper text are available via aria-describedby
- Status indicators (icons) have appropriate aria-labels

## User Experience Enhancements

### Form Completion Progress
- Progress indicator shows: "Completed fields: X of 7 required"
- Updates in real-time as fields are filled
- Provides clear feedback on form completion status

### Submit Button State
- **Disabled State**: Button is grayed out and disabled when:
  - Any required field is empty
  - Any field has validation errors
  - Form submission is in progress
- **Enabled State**: Button is active and clickable when:
  - All fields have values
  - All validations pass
  - No submission is in progress
- **Loading State**: Shows spinner and "Creating Cooperative..." text during submission

### Error Handling
- Form-level error alert at top of form
- Field-level error messages below each field
- Clear indication of which fields need correction
- Error prevents form submission

### Password Visibility
- Eye icon toggle to show/hide password
- Users can verify password before submission
- Accessibility-friendly implementation

## API Integration

### Form Submission Endpoint
**POST** `/api/admin/create-cooperative`

### Request Payload
\`\`\`json
{
  "name": "Staff Marketplace Cooperative Society",
  "adminName": "John Okoro",
  "email": "admin@cooperative.com",
  "phone": "+234 8012345678",
  "address": "123 Business Street, Lagos, Nigeria",
  "password": "SecurePassword123",
  "subscriptionPlan": "standard_annual"
}
\`\`\`

### Response
**Success (200)**:
\`\`\`json
{
  "success": true,
  "cooperativeId": "COOP_12345",
  "email": "admin@cooperative.com",
  "message": "Cooperative created successfully"
}
\`\`\`

**Error (400/500)**:
\`\`\`json
{
  "error": "Error message describing the issue"
}
\`\`\`

## Implementation Files

### Core Validation Module
- **Location**: `/lib/validation/cooperative-form.ts`
- **Functions**:
  - `validateCooperativeName()` - Cooperative name validation
  - `validateTextField()` - Generic text field validation
  - `validateEmail()` - Email format validation
  - `validatePhone()` - Phone number validation
  - `validatePassword()` - Password strength validation
  - `validateAddress()` - Address validation
  - `validateSelect()` - Dropdown/select validation
  - `validateCooperativeForm()` - Complete form validation

### Form Component
- **Location**: `/components/owner/create-cooperative-form.tsx`
- **Features**:
  - Field-level state management
  - Real-time validation
  - Touch tracking
  - Error state management
  - Password visibility toggle
  - Submit button disabling logic

### Field Wrapper Component
- **Location**: `/components/cooperative/form-field-wrapper.tsx`
- **Features**:
  - Consistent field styling
  - Validation state rendering
  - Error message display
  - Required indicator
  - Success icon display
  - Hint text

## Testing the Form

### Test Case 1: Successful Submission
1. Fill all fields with valid data
2. Verify all fields show green validation
3. Click "Create Cooperative"
4. Verify success message appears
5. Verify redirect to organizations page

### Test Case 2: Missing Required Field
1. Leave one field empty
2. Click "Create Cooperative"
3. Verify submit button is disabled
4. Verify error message appears
5. Fill the missing field
6. Verify submit becomes enabled

### Test Case 3: Invalid Email
1. Enter invalid email format
2. Blur the email field
3. Verify error message: "Please enter a valid email address"
4. Verify green border changes to red
5. Correct the email
6. Verify field turns green

### Test Case 4: Weak Password
1. Enter password with no uppercase letter
2. Blur the password field
3. Verify specific error message appears
4. Correct the password
5. Verify field validation passes

### Test Case 5: Invalid Phone
1. Enter phone with less than 10 digits
2. Blur the phone field
3. Verify error message appears
4. Add more digits
5. Verify validation passes

## Maintenance and Updates

### Adding New Fields
1. Add validation function to `/lib/validation/cooperative-form.ts`
2. Add field state to component
3. Add FormFieldWrapper in JSX
4. Add field to touched tracking
5. Update form completion progress counter

### Modifying Validation Rules
1. Edit validation function in `/lib/validation/cooperative-form.ts`
2. Update error messages as needed
3. Update documentation
4. Test all affected fields

### Accessibility Improvements
- Keep ARIA attributes in sync with field states
- Test with screen readers regularly
- Maintain proper semantic HTML
- Test keyboard navigation

## Browser Support

- Chrome/Edge 90+
- Firefox 88+
- Safari 14+
- Mobile browsers (iOS Safari, Chrome Mobile)

## Performance Considerations

- Validation runs only on blur and during typing (debounced)
- No unnecessary re-renders of FormFieldWrapper
- Lightweight validation functions
- Minimal DOM manipulation

## Security Notes

- Password is sent to server during registration
- Email is validated and stored securely
- No sensitive data stored in local state beyond necessity
- Form data cleared on successful submission
- HTTPS required for all API communication
