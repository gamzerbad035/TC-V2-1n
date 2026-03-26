# Cooperative Form - Quick Reference Card

## Field Specifications at a Glance

| Field | Type | Min | Max | Rules | Error Count |
|-------|------|-----|-----|-------|-----------|
| **Cooperative Name** | Text | 3 | 255 | Letters required | 4 |
| **Admin Name** | Text | 2 | 255 | Letters required | 4 |
| **Email** | Email | - | 254 | RFC format | 3 |
| **Phone** | Tel | 10 | 15 | Digits only | 3 |
| **Address** | TextArea | 5 | 500 | Letters/numbers | 3 |
| **Plan** | Select | - | - | Required selection | 1 |
| **Password** | Password | 8 | 128 | Upper+Lower+Number | 5 |

## Validation Functions Quick Reference

\`\`\`typescript
// Import
import {
  validateEmail,
  validatePhone,
  validatePassword,
  validateTextField,
  validateCooperativeForm,
  validateAddress,
  validateSelect,
} from '@/lib/validation/cooperative-form'

// Usage
const emailResult = validateEmail("user@example.com")
if (!emailResult.isValid) {
  console.error(emailResult.error)
}

// Complete form
const errors = validateCooperativeForm(formData)
if (errors.length > 0) {
  errors.forEach(err => {
    console.error(`${err.field}: ${err.message}`)
  })
}
\`\`\`

## FormFieldWrapper Usage

\`\`\`typescript
<FormFieldWrapper
  label="Field Name"
  required={true}
  error={touched.field ? fieldErrors.field : undefined}
  isValid={touched.field && !fieldErrors.field}
  hint="Helper text"
  showValidIcon={true}
>
  <Input
    value={value}
    onChange={(e) => updateValue(e.target.value)}
    onBlur={(e) => validateField(e.target.value)}
    required
    aria-required="true"
  />
</FormFieldWrapper>
\`\`\`

## Component States

### Validation States
- **Untouched**: Gray border, no icon, hint text visible
- **Valid**: Green border, ✓ checkmark, green background
- **Invalid**: Red border, ⚠ alert icon, red background

### Submit Button States
- **Disabled**: Any field empty or has error
- **Enabled**: All fields valid and filled
- **Loading**: Shows spinner during submission

## Form Completion Checklist

- [ ] All 7 fields filled
- [ ] No field error messages
- [ ] Submit button is enabled
- [ ] Green checkmarks on all fields
- [ ] Form completion shows "7 of 7"

## Error Handling Quick Guide

\`\`\`typescript
// Field-level error
error={touched.email ? fieldErrors.email : undefined}

// Form-level error
{error && (
  <Alert variant="destructive">
    <AlertDescription>{error}</AlertDescription>
  </Alert>
)}

// Check if form valid
const isValid = validateCooperativeForm(formData).length === 0
\`\`\`

## Accessibility Checklist

- [ ] `aria-required="true"` on required inputs
- [ ] `aria-label` on buttons and icons
- [ ] `aria-describedby` on inputs pointing to error/hint
- [ ] `role="alert"` on error containers
- [ ] `required` attribute on form controls
- [ ] Focus ring visible on all interactive elements
- [ ] Keyboard navigation works (Tab order)
- [ ] Color contrast WCAG AA minimum

## Password Requirements Mnemonic

**MUST** contain:
- **M**inimum 8 characters
- **U**ppercase letter (A-Z)
- **S**mall letter (a-z)
- **T**op digit (0-9)

Optional: Special characters for extra strength

## Phone Format Examples

✅ Valid formats:
- `+234 8012345678`
- `08012345678`
- `(801) 234-5678`
- `+234-801-234-5678`

❌ Invalid formats:
- `123456789` (only 9 digits)
- `abc8012345678` (contains letters)
- `+234 80 1234567890` (16 digits)

## Email Format Validation

✅ Valid:
- `admin@cooperative.com`
- `user.name+tag@example.co.uk`
- `user_name@subdomain.example.com`

❌ Invalid:
- `admin@cooperative` (no TLD)
- `@cooperative.com` (no local part)
- `admin cooperative.com` (no @)
- `admin@@cooperative.com` (double @)

## Event Handlers Pattern

\`\`\`typescript
// On change (update state + validate if touched)
const handleChange = (e, fieldName) => {
  setFormData(prev => ({ ...prev, [fieldName]: e.target.value }))
  if (touched[fieldName]) {
    validateField(fieldName, e.target.value)
  }
}

// On blur (mark touched + validate)
const handleBlur = (fieldName, value) => {
  setTouched(prev => ({ ...prev, [fieldName]: true }))
  validateField(fieldName, value)
}

// On submit (validate all)
const handleSubmit = async (e) => {
  e.preventDefault()
  const errors = validateCooperativeForm(formData)
  if (errors.length === 0) {
    // Submit to API
  }
}
\`\`\`

## File Locations

| Purpose | File |
|---------|------|
| Validation logic | `/lib/validation/cooperative-form.ts` |
| Field wrapper | `/components/cooperative/form-field-wrapper.tsx` |
| Form component | `/components/owner/create-cooperative-form.tsx` |
| Full specs | `/docs/COOPERATIVE_FORM_VALIDATION.md` |
| Design system | `/docs/FORM_STYLING_GUIDE.md` |
| Dev guide | `/docs/FORM_IMPLEMENTATION_GUIDE.md` |
| Summary | `/docs/FORM_UPDATE_SUMMARY.md` |

## Common Tasks

### Add a new field
1. Add to formData state
2. Create validator function (or use existing)
3. Add FormFieldWrapper + Input in JSX
4. Update touched/fieldErrors tracking
5. Add to validateField switch statement
6. Update isSubmitDisabled check

### Change validation rule
Edit the validator function in `/lib/validation/cooperative-form.ts` and update error message

### Style changes
Modify `FormFieldWrapper` or form JSX className attributes (all Tailwind)

### Dark mode
All colors use `dark:` prefix variants - already implemented

## Colors Quick Reference

| Element | Light | Dark |
|---------|-------|------|
| Valid border | `border-green-500` | `border-green-500` |
| Valid background | `bg-green-50` | `dark:bg-green-950/20` |
| Error border | `border-red-500` | `border-red-500` |
| Error background | `bg-red-50` | `dark:bg-red-950/20` |
| Error text | `text-red-600` | `dark:text-red-400` |
| Success text | `text-green-600` | `dark:text-green-400` |
| Focus ring | `ring-blue-500` | `ring-blue-500` |

## Keyboard Shortcuts

| Action | Keys |
|--------|------|
| Focus next field | `Tab` |
| Focus previous field | `Shift` + `Tab` |
| Toggle password visibility | `Tab` to icon + `Enter` |
| Submit form | `Tab` to button + `Enter` or `Ctrl`/`Cmd` + `Enter` |

## Testing Commands

\`\`\`bash
# Run form submission test
npm test -- create-cooperative-form.test.tsx

# Check a11y compliance
npm run a11y

# Build and check bundle size
npm run build

# Start dev server
npm run dev
\`\`\`

## Documentation Map

\`\`\`
/docs/
├── FORM_UPDATE_SUMMARY.md        ← START HERE (executive summary)
├── COOPERATIVE_FORM_VALIDATION.md ← Field specifications
├── FORM_STYLING_GUIDE.md         ← Design system details
├── FORM_IMPLEMENTATION_GUIDE.md  ← Developer's guide
└── FORM_QUICK_REFERENCE.md       ← This file (cheat sheet)
\`\`\`

## When to Use Each Doc

**Need to understand requirements?**
→ See `/docs/COOPERATIVE_FORM_VALIDATION.md`

**Need to modify styling?**
→ See `/docs/FORM_STYLING_GUIDE.md`

**Need to add/change validation?**
→ See `/docs/FORM_IMPLEMENTATION_GUIDE.md` + `/lib/validation/cooperative-form.ts`

**Need high-level overview?**
→ See `/docs/FORM_UPDATE_SUMMARY.md`

**Need quick lookup?**
→ You're reading it! (this file)

## Troubleshooting Table

| Problem | Check | Solution |
|---------|-------|----------|
| Button always disabled | `isSubmitDisabled` logic | Verify all fields initialized |
| Errors not showing | `touched` state + JSX | Field must be touched first |
| Validation runs too often | onChange logic | Add `if (touched)` check |
| Styles not applying | Class names | Check Tailwind CSS configured |
| Password toggle broken | `showPassword` state | Verify input type conditional |
| Phone validation strict | validatePhone() | Check digit count after cleaning |
| Form submitting invalid | validateCooperativeForm() | Run final validation before API call |

## Performance Tips

✅ Good practices:
- Validate only on blur initially
- Validate while typing only after touched
- Use FormFieldWrapper for reusability
- Keep validation functions pure

❌ Avoid:
- Validating on every keystroke (before touch)
- Making API calls in validators
- Complex nested validations
- Re-creating validator functions

## Accessibility Dos & Don'ts

✅ Do:
- Use `aria-required` on required inputs
- Link errors to inputs with `aria-describedby`
- Make color not the only indicator
- Test with keyboard navigation
- Test with screen readers

❌ Don't:
- Rely on color alone for status
- Make focus indicators invisible
- Forget semantic HTML labels
- Use only placeholder for labels
- Make form fields unlabeled

## API Request Example

\`\`\`typescript
const response = await fetch("/api/admin/create-cooperative", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    name: "Cooperative Name",
    adminName: "Admin Name",
    email: "admin@example.com",
    phone: "+234 8012345678",
    address: "Physical address",
    password: "SecurePass123",
    subscriptionPlan: "standard_annual"
  })
})

const data = await response.json()
if (response.ok) {
  // Success: { success, cooperativeId, email, message }
  console.log("Created:", data.cooperativeId)
} else {
  // Error: { error }
  console.error(data.error)
}
\`\`\`

## Quick Debug Checklist

When form not working:
1. ✓ Check browser console for errors
2. ✓ Verify all imports are correct
3. ✓ Check formData state has all fields
4. ✓ Verify touched state updates
5. ✓ Check fieldErrors state updates
6. ✓ Test validators directly in console
7. ✓ Inspect Network tab for API calls
8. ✓ Check browser DevTools for styling issues

## Support Matrix

| Issue Type | Check File |
|-----------|-----------|
| Field validation | `/lib/validation/cooperative-form.ts` |
| Field styling | `/components/cooperative/form-field-wrapper.tsx` |
| Form logic | `/components/owner/create-cooperative-form.tsx` |
| Specs | `/docs/COOPERATIVE_FORM_VALIDATION.md` |
| Design | `/docs/FORM_STYLING_GUIDE.md` |
| Implementation | `/docs/FORM_IMPLEMENTATION_GUIDE.md` |

---

**Last Updated**: 2026-03-04
**Version**: 1.0.0
**Status**: Production Ready ✅
