# Mobile Optimization Guide

## Overview

TrustCoop has been comprehensively optimized for mobile viewing across all devices. This document outlines the mobile-first design principles, responsive patterns, and best practices implemented throughout the system.

## Mobile-First Approach

### Touch Targets
- All interactive elements (buttons, links, inputs) have a minimum size of 44x44px
- Form inputs are optimized with 16px font size to prevent zoom on iOS
- Proper spacing between clickable elements to prevent accidental taps

### Typography
- Base font size: 16px (prevents iOS auto-zoom)
- Line height: 1.5 for improved readability
- Text size adjustments prevented with `-webkit-text-size-adjust: 100%`
- Responsive text scaling with Tailwind's `text-sm md:text-base lg:text-lg` pattern

### Layout & Spacing
- Responsive padding: `p-4 md:p-6 lg:p-8`
- Safe area insets for notched devices
- Horizontal scroll prevention on body
- Optimized card spacing for mobile

## Responsive Breakpoints

\`\`\`css
/* Tailwind default breakpoints */
sm: 640px   /* Small tablets */
md: 768px   /* Tablets */
lg: 1024px  /* Small desktops */
xl: 1280px  /* Large desktops */
2xl: 1536px /* Extra large screens */
\`\`\`

## Component Patterns

### Navigation
- Hamburger menu for mobile (<768px)
- Full navigation bar on desktop (≥768px)
- Sticky header with backdrop blur
- Mobile-friendly dropdown menus

### Cards & Grids
- Single column on mobile
- 2 columns on tablets
- 3-4 columns on desktop
- Responsive gap sizing

### Forms
- Full-width inputs on mobile
- Stacked form layout on mobile
- Side-by-side on desktop
- Touch-friendly input spacing

### Tables
- Horizontal scroll on mobile with `-webkit-overflow-scrolling: touch`
- Card-based layout alternative for complex tables
- Sticky headers where applicable

## Mobile-Optimized Components

### MobileContainer
Wrapper for page content with responsive padding:
\`\`\`tsx
<MobileContainer maxWidth="2xl">
  {/* Your content */}
</MobileContainer>
\`\`\`

### MobileGrid
Responsive grid system:
\`\`\`tsx
<MobileGrid cols={3} gap="md">
  {/* Grid items */}
</MobileGrid>
\`\`\`

### MobileCard
Optimized card component:
\`\`\`tsx
<MobileCard compact>
  {/* Card content */}
</MobileCard>
\`\`\`

### MobileStack
Vertical spacing utility:
\`\`\`tsx
<MobileStack spacing="md">
  {/* Stacked elements */}
</MobileStack>
\`\`\`

## Best Practices

### 1. Use Semantic HTML
\`\`\`tsx
<main>, <nav>, <header>, <article>, <section>
\`\`\`

### 2. Responsive Images
\`\`\`tsx
<Image 
  src="/image.png" 
  alt="Description"
  width={400}
  height={300}
  className="w-full h-auto"
/>
\`\`\`

### 3. Conditional Rendering
\`\`\`tsx
<div className="hidden md:block">Desktop only</div>
<div className="block md:hidden">Mobile only</div>
\`\`\`

### 4. Flexible Layouts
\`\`\`tsx
<div className="flex flex-col md:flex-row gap-4">
  {/* Stacks on mobile, side-by-side on desktop */}
</div>
\`\`\`

### 5. Touch-Friendly Interactions
\`\`\`tsx
<button className="touch-target">
  {/* Minimum 44x44px */}
</button>
\`\`\`

## Testing Checklist

- [ ] Test on iPhone SE (320px width)
- [ ] Test on iPhone 12/13/14 (390px width)
- [ ] Test on iPad (768px width)
- [ ] Test on iPad Pro (1024px width)
- [ ] Test landscape orientation
- [ ] Test with Chrome DevTools device emulation
- [ ] Verify touch targets are adequate
- [ ] Check text readability
- [ ] Verify no horizontal scroll
- [ ] Test form inputs (no zoom on iOS)
- [ ] Check navigation menu functionality
- [ ] Verify modals/dialogs are full-screen on mobile

## Common Mobile Issues & Solutions

### Issue: Text too small
**Solution:** Use responsive text classes
\`\`\`tsx
className="text-sm md:text-base lg:text-lg"
\`\`\`

### Issue: Elements too close together
**Solution:** Use responsive spacing
\`\`\`tsx
className="space-y-2 md:space-y-4"
\`\`\`

### Issue: Horizontal scroll
**Solution:** Ensure containers have max-width
\`\`\`tsx
className="max-w-full overflow-x-hidden"
\`\`\`

### Issue: Form inputs zoom on iOS
**Solution:** Use 16px minimum font size
\`\`\`css
input { font-size: 16px; }
\`\`\`

### Issue: Buttons too small to tap
**Solution:** Use touch-target utility
\`\`\`tsx
className="touch-target"
\`\`\`

## Performance Considerations

- Use `next/image` for optimized images
- Implement lazy loading for below-fold content
- Minimize CSS/JS bundle size
- Use code splitting for large components
- Enable gzip compression
- Optimize font loading

## Accessibility

- Proper heading hierarchy (h1 → h6)
- Alt text for all images
- ARIA labels for interactive elements
- Keyboard navigation support
- Sufficient color contrast
- Focus indicators

## Resources

- [Tailwind CSS Documentation](https://tailwindcss.com)
- [Next.js Image Optimization](https://nextjs.org/docs/basic-features/image-optimization)
- [Web.dev Mobile UX](https://web.dev/mobile-ux/)
- [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/)
- [Material Design Mobile Guidelines](https://m3.material.io/)
