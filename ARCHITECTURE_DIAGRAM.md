# Cooperative Form Validation - Architecture Diagram

## System Architecture

\`\`\`
┌─────────────────────────────────────────────────────────────────┐
│                    Browser / Client Side                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │         CreateCooperativeForm Component                  │  │
│  │  (/components/owner/create-cooperative-form.tsx)        │  │
│  │                                                          │  │
│  │  State Management:                                       │  │
│  │  • formData (7 fields)                                  │  │
│  │  • fieldErrors (validation errors)                      │  │
│  │  • touched (which fields user interacted with)          │  │
│  │  • showPassword (toggle)                                │  │
│  │  • isLoading (submission state)                         │  │
│  │  • error/success (form-level feedback)                  │  │
│  │                                                          │  │
│  │  ┌────────────────────────────────────────────────┐    │  │
│  │  │         Form Field Rendering Loop              │    │  │
│  │  │                                                │    │  │
│  │  │  ┌──────────────────────────────────────────┐ │    │  │
│  │  │  │  FormFieldWrapper Component              │ │    │  │
│  │  │  │  (/components/cooperative/form-field-   │ │    │  │
│  │  │  │   wrapper.tsx)                          │ │    │  │
│  │  │  │                                          │ │    │  │
│  │  │  │  Props:                                  │ │    │  │
│  │  │  │  • label: Field name                     │ │    │  │
│  │  │  │  • required: Boolean                     │ │    │  │
│  │  │  │  • error: Error message                  │ │    │  │
│  │  │  │  • isValid: Validation state             │ │    │  │
│  │  │  │  • hint: Helper text                     │ │    │  │
│  │  │  │  • children: Input component             │ │    │  │
│  │  │  │                                          │ │    │  │
│  │  │  │  Renders:                                │ │    │  │
│  │  │  │  ✓ Label with required asterisk          │ │    │  │
│  │  │  │  ✓ Input field with color-coded border   │ │    │  │
│  │  │  │  ✓ Green checkmark (if valid)            │ │    │  │
│  │  │  │  ✓ Red error icon + message (if invalid) │ │    │  │
│  │  │  │  ✓ Hint text (if no error)               │ │    │  │
│  │  │  └──────────────────────────────────────────┘ │    │  │
│  │  │                                                │    │  │
│  │  │  Field 1: Cooperative Name → Wrapper         │    │  │
│  │  │  Field 2: Administrator Name → Wrapper       │    │  │
│  │  │  Field 3: Email Address → Wrapper            │    │  │
│  │  │  Field 4: Phone Number → Wrapper             │    │  │
│  │  │  Field 5: Physical Address → Wrapper         │    │  │
│  │  │  Field 6: Subscription Plan → Wrapper        │    │  │
│  │  │  Field 7: Default Password → Wrapper         │    │  │
│  │  └────────────────────────────────────────────────┘    │  │
│  │                                                          │  │
│  │  Event Handlers:                                        │  │
│  │  • handleFieldChange() - onChange event                │  │
│  │  • handleFieldBlur() - onBlur event                    │  │
│  │  • handleSubmit() - onSubmit event                     │  │
│  │  • validateField() - Single field validation           │  │
│  │                                                          │  │
│  │  Button Logic:                                          │  │
│  │  • isFormValid() - Check entire form                   │  │
│  │  • isSubmitDisabled - Disable if not valid             │  │
│  └──────────────────────────────────────────────────────────┘  │
│                          ↕                                      │
│              ┌───────────────────────┐                         │
│              │  Validation Module    │                         │
│              │(/lib/validation/      │                         │
│              │cooperative-form.ts)   │                         │
│              │                       │                         │
│              │ Validators:           │                         │
│              │ • validateName()      │                         │
│              │ • validateTextField() │                         │
│              │ • validateEmail()     │                         │
│              │ • validatePhone()     │                         │
│              │ • validatePassword()  │                         │
│              │ • validateAddress()   │                         │
│              │ • validateSelect()    │                         │
│              │ • validateForm()      │                         │
│              │                       │                         │
│              │ Returns:              │                         │
│              │ {                     │                         │
│              │   isValid: boolean,   │                         │
│              │   error?: string      │                         │
│              │ }                     │                         │
│              └───────────────────────┘                         │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                            ↕
                    (API Call on Submit)
                            ↕
┌─────────────────────────────────────────────────────────────────┐
│                    Server / API Side                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  POST /api/admin/create-cooperative                            │
│  ├─ Request Body: {                                            │
│  │    name: string                                             │
│  │    email: string                                            │
│  │    phone: string                                            │
│  │    address: string                                          │
│  │    adminName: string                                        │
│  │    password: string                                         │
│  │    subscriptionPlan: string                                 │
│  │  }                                                          │
│  │                                                             │
│  └─ Response: {                                               │
│      success: true,                                           │
│      cooperativeId: string,                                   │
│      email: string,                                           │
│      message: string                                          │
│    }                                                          │
│      or                                                       │
│    {                                                          │
│      error: string                                            │
│    }                                                          │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
\`\`\`

---

## Data Flow Diagram

\`\`\`
User Interacts
    ↓
┌─ onFocus ──────────────────────────────────┐
│                                             │
└─ onChange → Check if touched → Validate    │
│             (only if touched)                │
│                                             │
└─ onBlur ──────────────────────────────────┐
            │                                 │
            ├─ Mark as touched               │
            │                                 │
            └─ Run validation                │
                    ↓                         │
        ┌───────────────────────┐           │
        │ Validation Result:    │           │
        │ { isValid, error? }   │           │
        └───────────────────────┘           │
                    ↓                         │
        Store in fieldErrors state           │
                    ↓                         │
        Update UI with error or ✓            │
                    ↓                         │
                Update touched state         │
                    ↓                         │
                Re-render component          │
                    ↓                         │
        Update isFormValid() check            │
                    ↓                         │
        Enable/Disable submit button          │
                    ↓                         │
    User Continues Filling Form ─────────────┘
                    ↓
            User Clicks Submit
                    ↓
    ┌─ Mark ALL fields as touched ──┐
    │                                │
    │ ┌────────────────────────────┐│
    │ │ Validate Entire Form       ││
    │ │ (All 7 fields)             ││
    │ └────────────────────────────┘│
    │         ↓                      │
    │  Check for any errors         │
    │         ↓                      │
    │  Errors? ──────► Display Errors
    │  │      └─ Stay on page        │
    │  │                             │
    │  No errors                     │
    │  │                             │
    │  └─────────────────────────────┘
                    ↓
        Disable submit button
        Show loading spinner
                    ↓
        Send POST request to API
                    ↓
        ┌─────────────────────┐
        │  API Response       │
        ├─────────────────────┤
        │ Success? ─────┬──→ Show success message
        │               │     Reset form
        │               │     Redirect
        │               │
        │               └──→ Show error message
        │                    Stay on page
        └─────────────────────┘
\`\`\`

---

## Validation Flow Chart

\`\`\`
┌─────────────────────────────┐
│  Field Value Changes        │
└──────────────┬──────────────┘
               ↓
      ┌────────────────────┐
      │ Was field touched? │
      └────┬────────────┬──┘
           │            │
          No           Yes
           │            │
           │            ↓
           │     ┌──────────────────┐
           │     │ Run Validation   │
           │     └──┬────────────┬──┘
           │        │            │
           │      Pass         Fail
           │        │            │
           │        ↓            ↓
           │   Clear errors  Set error message
           │        │            │
           └────┬───┴────────┬───┘
                ↓            ↓
        Update field state  Show error UI
                ↓            ↓
        Checkmark ✓       Alert ⚠️
                ↓            ↓
         Update isFormValid()
                ↓
        Enable/Disable submit
\`\`\`

---

## Component Hierarchy

\`\`\`
CreateCooperativeForm
│
├─ Alert (Error)
│  ├─ AlertCircle Icon
│  └─ Error Message
│
├─ Alert (Success)
│  ├─ CheckCircle Icon
│  └─ Success Message
│
├─ Form Fields (7x)
│  ├─ FormFieldWrapper
│  │  ├─ Label
│  │  │  ├─ Field Name Text
│  │  │  └─ Required Asterisk (*)
│  │  │
│  │  ├─ Input/Textarea Container
│  │  │  ├─ Dynamic Border Color
│  │  │  ├─ Input Element
│  │  │  └─ (Password: Eye Icon Toggle)
│  │  │
│  │  ├─ Validation Icon (if touched)
│  │  │  ├─ CheckCircle (if valid) ✓
│  │  │  └─ (Hidden if invalid)
│  │  │
│  │  └─ Feedback Text (if touched)
│  │     ├─ Error Message (if invalid)
│  │     │  ├─ AlertCircle Icon
│  │     │  └─ Error Text
│  │     │
│  │     └─ Hint Text (if valid)
│  │        └─ Helper Text
│  │
│  └─ PlanSelector
│     ├─ Plan Options
│     └─ Selection Display
│
├─ Progress Indicator
│  └─ "X of 7 fields completed"
│
└─ Form Actions
   ├─ Submit Button
   │  ├─ Loading Spinner (if submitting)
   │  └─ Text ("Creating..." or "Create")
   │
   └─ Cancel Button
\`\`\`

---

## State Management Structure

\`\`\`
FormState = {
  // Form Data (7 fields)
  formData: {
    name: string,                    // Cooperative Name
    adminName: string,               // Administrator Name
    email: string,                   // Email Address
    phone: string,                   // Phone Number
    address: string,                 // Physical Address
    password: string,                // Default Password
    subscriptionPlan: SubscriptionPlan  // Plan Selection
  },

  // Validation State
  fieldErrors: {
    [fieldName: string]: string      // Error messages per field
  },

  // Interaction State
  touched: {
    [fieldName: string]: boolean     // Which fields user interacted with
  },

  // UI State
  isLoading: boolean,                // Form submission state
  error: string | null,              // Form-level error
  success: {                         // Success info
    cooperativeId: string,
    email: string
  } | null,

  // Password State
  showPassword: boolean              // Toggle password visibility
}
\`\`\`

---

## Validation Rules Matrix

\`\`\`
┌──────────────────┬─────────────┬─────────────┬──────────────────┐
│ Field            │ Min Length  │ Max Length  │ Validation Rule  │
├──────────────────┼─────────────┼─────────────┼──────────────────┤
│ Coop Name        │ 3           │ 255         │ Alphanumeric     │
│ Admin Name       │ 2           │ 255         │ Name format      │
│ Email            │ 5           │ 254         │ RFC 5322         │
│ Phone            │ 10 digits   │ 20          │ International    │
│ Address          │ 10          │ 500         │ Complete addr.   │
│ Password         │ 8           │ 128         │ Complex (ULNS)   │
│ Plan             │ N/A         │ N/A         │ Must select      │
└──────────────────┴─────────────┴─────────────┴──────────────────┘

Where:
U = Uppercase letter
L = Lowercase letter
N = Number
S = Special character
\`\`\`

---

## Error State Handling

\`\`\`
┌─────────────────────────────────────────────┐
│         Field in Error State                │
├─────────────────────────────────────────────┤
│                                             │
│  Visual Indicators:                         │
│  • Red border around input (border-red-500) │
│  • Light red background (bg-red-50)         │
│  • Red alert icon (⚠️)                      │
│                                             │
│  Message Display:                           │
│  • Error message appears below field        │
│  • Uses smaller font (text-sm)              │
│  • Red text color (text-red-600)            │
│  • Specific to the validation rule          │
│                                             │
│  Examples:                                  │
│  • "Email is required"                      │
│  • "Please enter a valid email address"     │
│  • "Password must contain uppercase letter" │
│                                             │
│  State Management:                          │
│  • Error stored in fieldErrors[fieldName]   │
│  • Cleared when validation passes           │
│  • Re-triggers on every validation          │
│                                             │
└─────────────────────────────────────────────┘
\`\`\`

---

## Success State Handling

\`\`\`
┌─────────────────────────────────────────────┐
│        Field in Success State               │
├─────────────────────────────────────────────┤
│                                             │
│  Visual Indicators:                         │
│  • Green border around input (border-green) │
│  • Light green background (bg-green-50)     │
│  • Green checkmark icon (✓)                 │
│                                             │
│  Message Display:                           │
│  • Hint text appears below field            │
│  • Uses smaller gray font (text-muted)      │
│  • Provides guidance to user                │
│                                             │
│  Examples:                                  │
│  • "Enter the official name of your coop"   │
│  • "Full name of the admin"                 │
│  • "Login credentials will be sent here"    │
│                                             │
│  State Management:                          │
│  • No error in fieldErrors                  │
│  • touched[fieldName] is true               │
│  • Input value is non-empty                 │
│                                             │
└─────────────────────────────────────────────┘
\`\`\`

---

## Form Submission Flow

\`\`\`
User Clicks Submit
        ↓
┌─────────────────────┐
│ preventDefault()    │ Prevents page reload
└──────┬──────────────┘
       ↓
┌──────────────────────────────────┐
│ Mark ALL fields as touched       │ Update touched state
└──────┬───────────────────────────┘
       ↓
┌──────────────────────────────────┐
│ Validate entire form             │ Call validateCooperativeForm()
│ (all 7 fields)                   │
└──────┬───────────────────────────┘
       ↓
┌──────────────┬──────────────────┐
│              │                  │
│          Errors?               No
│              │                  │
│             Yes                 │
│              │                  │
│              ↓                  ↓
│    Display errors       ┌───────────────┐
│    Set error alert      │ Set loading    │
│    Focus first error    │ Disable button │
│    Stop submission      └────┬──────────┘
│                              ↓
│                    Send POST request
│                    (API call)
│                              ↓
│                    ┌─────────┴──────────┐
│                    │                    │
│                 Success              Error
│                    │                    │
│                    ↓                    ↓
│            ┌──────────────┐    ┌──────────────┐
│            │ Show success │    │ Show error   │
│            │ message      │    │ message      │
│            │ Reset form   │    │ Keep form    │
│            │ Redirect     │    │ Re-enable    │
│            │ Clear errors │    │ button       │
│            └──────────────┘    └──────────────┘
│
└─────────────────────────────────────────
\`\`\`

---

## Responsive Layout Breakpoints

\`\`\`
Mobile (< 768px)
┌──────────────────┐
│  Single Column   │
│  Full Width      │
│  Large Touch     │
│  Targets         │
├──────────────────┤
│  Cooperative     │
│  Name (full)     │
├──────────────────┤
│  Admin Name      │
│  (full)          │
├──────────────────┤
│  Email (full)    │
├──────────────────┤
│  Phone (full)    │
├──────────────────┤
│  Address (full)  │
├──────────────────┤
│  Plan (full)     │
├──────────────────┤
│  Password (full) │
├──────────────────┤
│  [Submit][Cancel]│
└──────────────────┘

Tablet (768px - 1024px)
┌────────────────────────────┐
│  Two Columns (where space) │
├────────────────┬───────────┤
│ Cooperative    │ Admin     │
│ Name (50%)     │ Name(50%) │
├────────────────┼───────────┤
│ Email (50%)    │ Phone(50%)│
├────────────────┴───────────┤
│ Address (100%)             │
├────────────────┬───────────┤
│ Plan (50%)     │ Password  │
│                │ (50%)     │
├────────────────┴───────────┤
│ [Submit Button] [Cancel]   │
└────────────────────────────┘

Desktop (> 1024px)
┌────────────────────────────────┐
│  Optimized Layout              │
├────────────┬────────────────────┤
│ Coop Name  │ Admin Name         │
│ (40%)      │ (60%)              │
├────────────┴────────────────────┤
│ Email Address (Email)          │
├────────────┬────────────────────┤
│ Phone      │ Subscription Plan  │
│ (40%)      │ (60%)              │
├────────────┴────────────────────┤
│ Physical Address (full)        │
├────────────┬────────────────────┤
│ Password   │ Password Visual    │
│ (100%)     │ Toggle             │
├────────────┴────────────────────┤
│ [Submit Button] [Cancel Button] │
└────────────────────────────────┘
\`\`\`

---

## Color Scheme

\`\`\`
Validation States:
┌─────────────┬──────────────┬─────────────┐
│ State       │ Border Color │ Background  │
├─────────────┼──────────────┼─────────────┤
│ Untouched   │ Gray-300     │ White       │
│ Valid       │ Green-500    │ Green-50    │
│ Invalid     │ Red-500      │ Red-50      │
│ Disabled    │ Gray-200     │ Gray-50     │
└─────────────┴──────────────┴─────────────┘

Icon Colors:
• Required: Red-500 (*)
• Valid: Green-500 (✓)
• Error: Red-500 (⚠️)
• Info: Gray-400 (ℹ️)

Text Colors:
• Label: Foreground
• Error: Red-600
• Hint: Muted-Foreground
• Success: Green-600
\`\`\`

---

This architecture ensures a clean, maintainable, and scalable validation system for the cooperative registration form.
