# Cooperative Registration Form - Visual Overview

## Form Layout & Structure

\`\`\`
┌─────────────────────────────────────────────────────────────────┐
│                  COOPERATIVE REGISTRATION FORM                  │
└─────────────────────────────────────────────────────────────────┘

[Status Alerts - if any errors or success]

SECTION 1: COOPERATIVE INFORMATION
────────────────────────────────────────────────────────────────

┌─ Cooperative Name * ─────────────────────────────────────────┐ ✓
│                                                               │
│  [placeholder: e.g., Staff Marketplace Cooperative Society] │
└─ Helper: Enter the official name of your cooperative ────────┘

┌─ Administrator Name * ───────────────────────────────────────┐ ✓
│                                                               │
│  [placeholder: Full name of the cooperative administrator]  │
└─ Helper: Full name of the person managing this account ──────┘

SECTION 2: CONTACT INFORMATION
────────────────────────────────────────────────────────────────

┌─ Email Address * ───────────────────────────────────────────┐ ✓
│                                                               │
│  [placeholder: admin@cooperative.com]                       │
└─ Helper: Login credentials will be sent to this email ──────┘

┌─ Phone Number * ────────────────────────────────────────────┐ ✓
│                                                               │
│  [placeholder: +234 XXX XXX XXXX]                           │
└─ Helper: Include country code (e.g., +234) ──────────────────┘

┌─ Physical Address * ────────────────────────────────────────┐ ✓
│                                                               │
│  [textarea placeholder: Street address, city, state...]    │
│                                                               │
└─ Helper: Complete physical address of the organization ──────┘

SECTION 3: ACCOUNT SETUP
────────────────────────────────────────────────────────────────

Subscription Plan *

┌──────────────────────────────────────────────────────────┐
│  [TRIAL]  [STANDARD-MO]  [STANDARD-YR]  [PREMIUM-MO]... │
│  Selected: STANDARD-YR                                   │
└──────────────────────────────────────────────────────────┘

┌─ Default Password * ────────────────────────────────────────┐ ✓
│                                                               │
│  [password input] [👁️ eye icon to toggle visibility]       │
└─ Helper: Must have uppercase, lowercase, number, 8+ chars ──┘

SECTION 4: FORM ACTIONS
────────────────────────────────────────────────────────────────

┌──────────────────────────────┐  ┌──────────────┐
│  Create Cooperative          │  │  Cancel      │
│  (or: ⟳ Creating...)         │  │              │
└──────────────────────────────┘  └──────────────┘

Completed fields: 7 of 7 required

\`\`\`

## Field States Visual

### Untouched Field (Initial State)
\`\`\`
┌─ Cooperative Name * ────────────────────────────────────────┐
│                                                               │
│  [placeholder text]                                         │
└─────────────────────────────────────────────────────────────┘
  Helper text appears here in gray
\`\`\`

### Valid Field (After Correct Input & Blur)
\`\`\`
┌─ Email Address * ──────────────────────────────────────┐ ✓
│                                                         │
│  user@cooperative.com                                 │
└────────────── Green border, light green background ───┘
  Helper text updates or success icon visible
\`\`\`

### Invalid Field (After Incorrect Input & Blur)
\`\`\`
┌─ Email Address * ──────────────────────────────────────┐ ⚠
│                                                         │
│  invalid-email                                        │
└────────────────── Red border, light red background ───┘
⚠ Please enter a valid email address
  (Red text with alert icon)
\`\`\`

## Validation State Flow

### State 1: Field Untouched
\`\`\`
Field: [                    ]
Border: Gray (#e5e7eb)
Icon: None
Text: Hint text (gray)
\`\`\`

### State 2: User Focuses & Types
\`\`\`
Field: [Jo     ]
Border: Gray (unchanged until blur)
Icon: None
Text: Hint text visible
Background: Standard
\`\`\`

### State 3: User Blurs (Leaves Field)
\`\`\`
Field: [Jo     ]
Border: Gray → Red OR Green (depending on validity)
Icon: ⚠ or ✓ appears
Text: Error OR hint text
Background: Light red or light green
\`\`\`

### State 4: User Types Again (After Blur)
\`\`\`
Field: [John   ]
Border: Updates in real-time
Icon: Updates in real-time
Text: Updates in real-time
Background: Updates in real-time
\`\`\`

## Error Message Display

### Single Field Error
\`\`\`
┌─ Email Address * ──────────────────────────────────────┐ ⚠
│                                                         │
│  invalid@example                                      │
└────────────────── Red border, light red background ───┘
⚠ Please enter a valid email address
  (icon + red text)
\`\`\`

### Multiple Field Errors
\`\`\`
[Top Form Alert]
┌─────────────────────────────────────────────────────┐
│ ⚠ Please correct the highlighted errors below      │
└─────────────────────────────────────────────────────┘

[Field 1 Error]
┌─ Cooperative Name * ───────────────────────────────┐ ⚠
│                                                     │
│  X                                                 │
└────────────────────────────────────────────────────┘
⚠ Cooperative name is required

[Field 2 Error]
┌─ Email Address * ──────────────────────────────────┐ ⚠
│                                                     │
│  bad-email                                         │
└────────────────────────────────────────────────────┘
⚠ Please enter a valid email address
\`\`\`

## Success State

### Form Submitted Successfully
\`\`\`
┌──────────────────────────────────────────────────────┐
│ ✓ Cooperative created successfully!                 │
│ Cooperative ID: COOP_12345                          │
│ Login credentials have been sent to admin@coop.com  │
└──────────────────────────────────────────────────────┘
(Green border, light green background)

[Form fields cleared]
[Button returns to normal "Create Cooperative" text]
[User redirected after 3 seconds]
\`\`\`

## Color Scheme Reference

### Default/Neutral State
\`\`\`
Border: #e5e7eb (gray-300)
Background: #ffffff (white)
Text: #000000 (black)
\`\`\`

### Valid State (Green)
\`\`\`
Border: #22c55e (green-500)
Background: #f0fdf4 (green-50)
Icon: ✓ #22c55e (green-500)
Text: #000000 (black)
\`\`\`

### Invalid State (Red)
\`\`\`
Border: #ef4444 (red-500)
Background: #fef2f2 (red-50)
Icon: ⚠ #ef4444 (red-500)
Error Text: #dc2626 (red-600)
\`\`\`

### Dark Mode Valid
\`\`\`
Border: #22c55e (green-500)
Background: rgba(5, 150, 105, 0.1) (green-950/20)
Icon: ✓ #22c55e (green-500)
Text: #ffffff (white)
\`\`\`

### Dark Mode Invalid
\`\`\`
Border: #ef4444 (red-500)
Background: rgba(127, 29, 29, 0.2) (red-950/20)
Icon: ⚠ #ef4444 (red-500)
Error Text: #f87171 (red-400)
\`\`\`

## Responsive Design

### Mobile (< 768px)
\`\`\`
┌─────────────────────────┐
│  COOPERATIVE FORM       │
│                         │
│ [Field 1 - full width] │
│ [Field 2 - full width] │
│ [Field 3 - full width] │
│ [Field 4 - full width] │
│ [Field 5 - full width] │
│ [Plan selector - full]  │
│ [Field 6 - full width] │
│                         │
│ [Button - full width]   │
│ [Button - full width]   │
└─────────────────────────┘
\`\`\`

### Tablet (768px - 1024px)
\`\`\`
┌──────────────────────────────────────┐
│         COOPERATIVE FORM             │
│                                      │
│ [Field 1 - centered max-width]      │
│ [Field 2 - centered max-width]      │
│ [Field 3 - centered max-width]      │
│ [Field 4 - centered max-width]      │
│ [Field 5 - centered max-width]      │
│ [Plan selector - centered]           │
│ [Field 6 - centered max-width]      │
│                                      │
│ [Buttons side by side]               │
└──────────────────────────────────────┘
\`\`\`

### Desktop (> 1024px)
\`\`\`
┌────────────────────────────────────────────────────┐
│              COOPERATIVE FORM                       │
│                                                    │
│  [Field 1 - max-width: 700px, centered]           │
│  [Field 2 - max-width: 700px, centered]           │
│  [Field 3 - max-width: 700px, centered]           │
│  [Field 4 - max-width: 700px, centered]           │
│  [Field 5 - max-width: 700px, centered]           │
│  [Plan selector - max-width: 700px, centered]     │
│  [Field 6 - max-width: 700px, centered]           │
│                                                    │
│  [Buttons - side by side, max-width: 700px]       │
└────────────────────────────────────────────────────┘
\`\`\`

## Icon Usage Throughout Form

### Label Icons
\`\`\`
Cooperative Name *
└─ * = Red asterisk for required field

Email Address *
└─ * = Red asterisk for required field
\`\`\`

### Status Icons (Right Side)
\`\`\`
Valid Field:       ✓ (CheckCircle2 icon, green)
Invalid Field:     ⚠ (AlertCircle icon, red)
Untouched Field:   (no icon)
\`\`\`

### Error Message Icons
\`\`\`
Error Container:
⚠ Please enter a valid email address
│
└─ AlertCircle icon in red (#ef4444)
\`\`\`

### Password Field Icons
\`\`\`
Password Input:    [••••••••] [👁️]
                               │
                               └─ Eye icon to toggle visibility
                                  (toggle between 👁️ and eye-off)
\`\`\`

### Button Icons
\`\`\`
Submit Button:
Before: "Create Cooperative"
During: "⟳ Creating Cooperative..." (spinner animation)

Cancel Button:
"Cancel"
\`\`\`

## Accessibility Visual Indicators

### Focus States
\`\`\`
Focused Input:
┌─ Email Address * ──────────────────────────────┐
│                                                 │
│  [Input with blue ring] ◄────── 2px blue ring  │
│                                 #3b82f6        │
└─────────────────────────────────────────────────┘

Focused Button:
┌──────────────────┐
│ Create Coop...   │  ◄──── Blue ring outline
└──────────────────┘
\`\`\`

### Required Field Indication
\`\`\`
Three visual cues:
1. Red asterisk (*) in label
2. aria-required attribute (screen reader)
3. Context in help text
\`\`\`

### Error Indication
\`\`\`
Multiple cues for visibility:
1. Red border
2. Red alert icon
3. Red text message
4. Color + icon + text = redundant indicators
\`\`\`

## Progress Indicator

### At Bottom of Form
\`\`\`
Completed fields: 3 of 7 required
                  ▁▁▁▁▁▁▁░░░░░░
                  
Completed fields: 7 of 7 required
                  ▁▁▁▁▁▁▁▁▁▁▁▁▁
                  (appears as text, no visual progress bar)
\`\`\`

## Password Requirements Display

### Below Password Field
\`\`\`
Password requirements: (helper text)
✓ At least 8 characters
  ✓ Uppercase letter (A-Z)
  ✓ Lowercase letter (a-z)
  ✓ Number (0-9)
  ○ Special character (optional)
\`\`\`

## Transition States

### Field Border Transition
\`\`\`
Initial:    ┌─ gray ─┐
            │         │
            └─────────┘
            
On Valid:   ┌─ green ─┐ (200ms transition)
            │ green bg│
            └─────────┘

On Invalid: ┌─ red ───┐ (200ms transition)
            │ red bg  │
            └─────────┘
\`\`\`

### Button State Transitions
\`\`\`
Normal:     [Create Cooperative]
            (clickable, blue)

Disabled:   [Create Cooperative]
            (grayed out, not clickable)
            
Loading:    [⟳ Creating Cooperative...]
            (spinner rotates, disabled)

Success:    Form clears, redirects
\`\`\`

## Print View (Not Optimized)

When printed:
- Buttons may not appear
- Colors may print in grayscale
- Loading states won't be visible
- Focus rings disappear
- Error messages may be outdated

## Keyboard Navigation Order

\`\`\`
1. First field (Cooperative Name)
2. Second field (Admin Name)
3. Third field (Email)
4. Fourth field (Phone)
5. Fifth field (Address)
6. Sixth section (Plan selector)
7. Seventh field (Password)
8. Password toggle button (eye icon)
9. Submit button (Create Cooperative)
10. Cancel button
11. Back to top on Tab
\`\`\`

## ASCII Art: Complete Form Example

\`\`\`
╔═════════════════════════════════════════════════════════════════╗
║                                                                 ║
║              COOPERATIVE REGISTRATION FORM                      ║
║                                                                 ║
╠═════════════════════════════════════════════════════════════════╣
║                                                                 ║
║  Cooperative Name *                                         [✓] ║
║  ┌───────────────────────────────────────────────────────────┐ ║
║  │ Staff Marketplace Cooperative Society                    │ ║
║  └─────────────────── green border ──────────────────────────┘ ║
║  Enter the official name of your cooperative                  ║
║                                                                 ║
║  Administrator Name *                                       [✓] ║
║  ┌───────────────────────────────────────────────────────────┐ ║
║  │ John Okoro                                               │ ║
║  └─────────────────── green border ──────────────────────────┘ ║
║  Full name of the person managing this account               ║
║                                                                 ║
║  Email Address *                                            [✓] ║
║  ┌───────────────────────────────────────────────────────────┐ ║
║  │ john.okoro@cooperative.com                               │ ║
║  └─────────────────── green border ──────────────────────────┘ ║
║  Login credentials will be sent to this email                ║
║                                                                 ║
║  Phone Number *                                             [✓] ║
║  ┌───────────────────────────────────────────────────────────┐ ║
║  │ +234 8012345678                                          │ ║
║  └─────────────────── green border ──────────────────────────┘ ║
║  Include country code (e.g., +234)                            ║
║                                                                 ║
║  Physical Address *                                         [✓] ║
║  ┌───────────────────────────────────────────────────────────┐ ║
║  │ 123 Business Street                                      │ ║
║  │ Lagos, Nigeria 100001                                    │ ║
║  │                                                           │ ║
║  └─────────────────── green border ──────────────────────────┘ ║
║  Complete physical address of the organization               ║
║                                                                 ║
║  Subscription Plan *                                            ║
║  ┌───────────────────────────────────────────────────────────┐ ║
║  │ [TRIAL] [STD-MO] [STD-YR*] [PREM-MO] [PREM-YR]         │ ║
║  └───────────────────────────────────────────────────────────┘ ║
║                                                                 ║
║  Default Password *                                         [✓] ║
║  ┌───────────────────────────────────────────────────────┐ [👁] ║
║  │ SecurePassword123!                                   │ │   ║
║  └─────────────────── green border ─────────────────────┘ [   ] ║
║  Must have uppercase, lowercase, number, 8+ chars            ║
║                                                                 ║
║  ┌─────────────────────────────────────────────────────────┐ ║
║  │         Create Cooperative         │     Cancel       │ ║
║  └─────────────────────────────────────────────────────────┘ ║
║                                                                 ║
║  Completed fields: 7 of 7 required                             ║
║                                                                 ║
╚═════════════════════════════════════════════════════════════════╝
\`\`\`

---

This visual guide provides a complete representation of the form's appearance, states, and behavior across different scenarios and screen sizes.
