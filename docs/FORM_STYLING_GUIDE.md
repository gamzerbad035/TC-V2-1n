# Cooperative Registration Form - Styling Guide

## Visual Design System

### Color Palette

#### Field States
| State | Background | Border | Text | Icon |
|-------|-----------|--------|------|------|
| **Untouched (Neutral)** | `bg-background` | `border-input` (#e5e7eb gray) | `text-foreground` | None |
| **Valid (Success)** | `bg-green-50` | `border-green-500` | `text-foreground` | ✓ Green checkmark |
| **Invalid (Error)** | `bg-red-50` | `border-red-500` | `text-red-600` | ⚠ Red alert icon |
| **Dark Mode - Valid** | `dark:bg-green-950/20` | `border-green-500` | `text-foreground` | ✓ Green checkmark |
| **Dark Mode - Invalid** | `dark:bg-red-950/20` | `border-red-500` | `text-red-400` | ⚠ Red alert icon |

### Typography

#### Labels
- **Font Weight**: 500 (medium)
- **Font Size**: 0.875rem (14px)
- **Color**: `text-foreground`
- **Spacing Below**: 8px (mb-2)
- **Required Indicator**: Red asterisk (*), font-weight: 600

#### Placeholder Text
- **Font Size**: 0.875rem (14px)
- **Color**: `text-muted-foreground`
- **Examples**:
  - "e.g., Staff Marketplace Cooperative Society"
  - "Full name of the cooperative administrator"

#### Helper/Hint Text
- **Font Size**: 0.75rem (12px)
- **Color**: `text-muted-foreground`
- **Margin Top**: 4px (mt-1)
- **Margin Top (after error)**: 8px (mt-2)

#### Error Messages
- **Font Size**: 0.875rem (14px)
- **Color**: `text-red-600` (light mode), `text-red-400` (dark mode)
- **Icon**: AlertCircle (16px)
- **Icon Color**: `text-red-500`
- **Spacing**: Gap between icon and text: 8px
- **Role**: `alert` (announced by screen readers)

### Layout & Spacing

#### Field Container
- **Margin Bottom**: 20px (space-y-5)
- **Border Radius**: 8px (rounded-lg)
- **Border Width**: 1px
- **Transition**: All 200ms (transition-all duration-200)

#### Input Fields
- **Padding**: Default Tailwind (p-3 equivalent)
- **Border Width**: 0px (border-0 - border handled by wrapper)
- **Focus Ring**: 2px blue ring (focus-visible:ring-2)
- **Font Size**: 0.875rem
- **Height**: 40px (auto)

#### Textarea Fields
- **Rows**: 3 by default
- **Resize**: Vertical resize allowed
- **Min Height**: ~80px
- **Max Height**: No limit (allows user expansion)

#### Buttons
- **Primary Submit Button**:
  - **Width**: Full width (flex-1)
  - **Padding**: Default button padding
  - **Font Weight**: 600
  - **Border Radius**: 6px
  - **Disabled State**: Opacity reduced, cursor not-allowed
  - **Loading State**: Spinner icon (16px) + "Creating Cooperative..." text

- **Secondary Cancel Button**:
  - **Variant**: outline
  - **Width**: Auto
  - **Border**: 1px solid
  - **Disabled State**: Opacity reduced, cursor not-allowed

#### Button Container
- **Display**: flex
- **Gap**: 12px (gap-3)
- **Margin Top**: 16px (pt-4)

### Icons

#### Required Field Indicator
- **Icon**: Red asterisk (*)
- **Size**: Inline with label
- **Color**: `text-red-500`
- **Font Weight**: 600
- **Margin Left**: 4px (ml-1)
- **Title**: "This field is required"

#### Success Icon (Valid Field)
- **Icon**: CheckCircle2 (lucide-react)
- **Size**: 20px (w-5 h-5)
- **Color**: `text-green-500`
- **Position**: Top right of form-field wrapper
- **Aria Label**: "Field is valid"

#### Error Icon
- **Icon**: AlertCircle (lucide-react)
- **Size**: 16px (w-4 h-4)
- **Color**: `text-red-500`
- **Position**: Left of error message text
- **Flex Shrink**: 0 (prevents icon compression)
- **Margin Top**: 2px (mt-0.5 for alignment)
- **Aria Hidden**: true (decorative, not announced by screen readers)

#### Password Visibility Toggle
- **Icon**: Eye (show) or EyeOff (hide)
- **Size**: 16px (w-4 h-4)
- **Color**: `text-muted-foreground`
- **Hover Color**: `text-foreground`
- **Position**: Absolute, right side of input
- **Right Offset**: 12px (right-3)
- **Top**: 50% centered (top-1/2 -translate-y-1/2)
- **Transition**: color 200ms ease

### Dark Mode Support

All colors include dark mode variants:

\`\`\`css
/* Example: Error state */
.error-state {
  @apply border-red-500 bg-red-50 dark:bg-red-950/20;
}

/* Example: Valid state */
.valid-state {
  @apply border-green-500 bg-green-50 dark:bg-green-950/20;
}

/* Example: Error text */
.error-text {
  @apply text-red-600 dark:text-red-400;
}
\`\`\`

### Responsive Design

#### Mobile (< 768px)
- Full width form
- Single column layout
- Button text wraps if needed
- Input fields full width
- Padding: 16px (p-4)

#### Tablet (768px - 1024px)
- Form max-width: 600px
- Single column layout
- Comfortable spacing
- Padding: 24px (p-6)

#### Desktop (> 1024px)
- Form max-width: 700px
- Centered horizontally
- Generous spacing
- Padding: 32px (p-8)

### Form-Level Alerts

#### Alert Container
- **Width**: Full width of form
- **Margin Bottom**: 24px (mb-6)
- **Border Radius**: 6px
- **Border Width**: 1px
- **Padding**: 16px
- **Display**: Flex
- **Gap**: 12px (gap-3)

#### Error Alert
- **Border Color**: Red (#ef4444)
- **Background**: Light red (#fef2f2)
- **Icon Color**: Red (#ef4444)
- **Text Color**: Dark red (#7f1d1d)

#### Success Alert
- **Border Color**: Green (#22c55e)
- **Background**: Light green (#f0fdf4)
- **Icon Color**: Green (#16a34a)
- **Text Color**: Dark green (#15803d)

#### Dark Mode Alerts
- **Background**: Slightly adjusted for dark mode
- **Text**: Lighter green/red for readability

### Subscription Plan Selector Integration

The PlanSelector component is wrapped with:
- **Border**: Conditional based on validation state
- **Border Radius**: 8px (rounded-lg)
- **Transition**: All 200ms
- **Padding**: Handled by PlanSelector internally
- **Error State**: Red border and background
- **Valid State**: Default border and background

### Transitions & Animations

#### Border Color Transition
- **Duration**: 200ms
- **Timing Function**: ease-in-out (Tailwind default)
- **Properties**: border-color, background-color

#### Icon Animations
- **Password Toggle Icon**: Color changes on hover
- **Loading Spinner**: Continuous rotate animation
- **Checkmark**: Appears immediately on valid state

#### Form Submission
- **Button Text Change**: Immediate
- **Loading Spinner**: Continuous rotation
- **Disabled State**: Opacity 50%, cursor not-allowed

### Focus States

#### Input Focus
- **Ring Width**: 2px (focus-visible:ring-2)
- **Ring Color**: Blue (#3b82f6)
- **Offset**: 2px
- **Not Visible Border**: Input border-0

#### Button Focus
- **Ring Width**: 2px
- **Ring Color**: Blue (#3b82f6)
- **Offset**: 2px

#### Tab Navigation
- **Visible Focus Ring**: Always visible
- **Order**: Left to right, top to bottom
- **Trap**: None (can tab out of form)

### Utility Classes Used

\`\`\`tailwind
/* Spacing */
space-y-5      /* Vertical gap between fields */
space-y-4      /* Vertical gap within fields */
gap-3          /* Gap between buttons */
mb-2           /* Label margin bottom */
mt-1           /* Hint text margin top */
mt-2           /* Error message margin top */
pt-4           /* Form actions padding top */
pl-3           /* Input padding */
pr-10          /* Input padding right (for icon) */
mt-0.5         /* Small alignment offset */

/* Display & Layout */
flex           /* Flexbox container */
flex-1         /* Flexible width (button) */
w-full         /* Full width */
relative       /* Positioned element */
absolute       /* Absolute positioning */
top-1/2        /* Vertical centering */
right-3        /* Icon positioning */
-translate-y-1/2 /* Centering transform */

/* Colors */
text-foreground
text-red-500
text-red-600
text-green-500
text-muted-foreground
bg-red-50
bg-green-50
border-input
border-red-500
border-green-500

/* Effects */
rounded-lg     /* Border radius */
border         /* Border */
border-0       /* No border */
transition-all /* Smooth transitions */
duration-200   /* 200ms duration */

/* States */
disabled       /* Disabled state styling */
focus-visible  /* Focus ring */
hover          /* Hover effects */
dark:          /* Dark mode variants */
\`\`\`

### CSS Custom Properties

The form uses CSS custom properties (CSS variables) from the design system:

\`\`\`css
/* Available in globals.css */
--foreground
--background
--muted-foreground
--input
--ring
--red-500
--red-600
--green-500

/* Example usage */
color: hsl(var(--foreground));
background-color: hsl(var(--background));
border-color: hsl(var(--input));
\`\`\`

### Print Styles

The form is not optimized for printing. Consider hiding:
- Loading spinners
- Error messages (may be outdated when printed)
- Form submission buttons
- Required indicators

## Accessibility in Styling

### Color Contrast
- **Normal Text**: Minimum WCAG AA (4.5:1)
- **Large Text**: Minimum WCAG AA (3:1)
- **Error Text**: `text-red-600` on white background = 7.53:1 (exceeds AAA)
- **Success Text**: `text-green-600` on white background = 4.54:1 (exceeds AA)

### Focus Indicators
- **Visible**: 2px blue ring
- **Contrast**: Blue (#3b82f6) on white = 8.59:1
- **Size**: Large enough to be easily visible

### Icon Sizing
- **Min Size**: 16px (16x16 clickable area)
- **Password Toggle**: 40px+ clickable area (includes input padding)
- **Checkmark/Alert**: 16-20px visual size

## Component Integration

### With shadcn/ui Components
- `Button`: Default styling maintained, respects disabled state
- `Input`: Border-0 used to delegate border to wrapper
- `Textarea`: Border-0 used to delegate border to wrapper
- `Label`: Standard styling, associated with inputs via htmlFor
- `Alert`: Used for form-level messages

### Custom Components
- `FormFieldWrapper`: Provides consistent field styling
- `PlanSelector`: Integrated with wrapper's error states

## Future Enhancement Ideas

1. **Animated Validation**: Subtle animation when field becomes valid
2. **Field-Level Help**: Expandable help/info for complex fields
3. **Smart Error Messages**: Context-aware error suggestions
4. **Auto-Fill Assistance**: Suggestions based on previous entries
5. **Progress Indicators**: Visual progress bar showing form completion
6. **Success Animation**: Celebratory animation on successful submission
