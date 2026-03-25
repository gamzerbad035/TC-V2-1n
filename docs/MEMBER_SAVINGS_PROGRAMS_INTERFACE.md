# Member Savings Programs Interface - User Guide

## Overview

The member-facing savings programs interface provides a comprehensive, intuitive experience for members to discover, evaluate, and join cooperative savings programs. This system emphasizes clear distinction between browsing available programs and managing personal savings.

## Architecture

### Components

#### 1. **Available Savings Programs Component** (`/components/member/available-savings-programs.tsx`)
- **Purpose**: Browse and join cooperative-created savings programs
- **Features**:
  - Real-time program listing with enrollment status
  - Detailed program information display
  - Instant enrollment with wallet integration
  - Capacity tracking and full program detection
  - Personal target setting

#### 2. **Member Savings Component** (`/components/member/member-savings.tsx`)
- **Purpose**: Manage personal savings goals
- **Features**:
  - Create custom personal savings plans
  - Track progress toward savings goals
  - Deposit and withdrawal management
  - Auto-debit configuration

#### 3. **Member Savings Dashboard** (`/components/member/member-savings-dashboard.tsx`)
- **Purpose**: Unified dashboard with three sections
- **Tabs**:
  1. Browse Programs - View and join cooperative programs
  2. Personal Savings - Manage individual savings goals
  3. My Enrollments - Track joined cooperative programs

### API Endpoints

#### 1. `/api/member/savings-programs/available` (GET)
\`\`\`typescript
// Fetch all active savings programs from the cooperative
// Returns programs with enrollment status and availability
Response: {
  id: string
  name: string
  description: string
  contribution_frequency: string
  minimum_contribution: number
  maximum_contribution: number
  interest_rate: number
  program_duration_months: number
  max_participants: number
  current_participants: number
  lock_in_period_days: number
  isEnrolled: boolean  // Member's enrollment status
  isFull: boolean      // Program capacity status
  canJoin: boolean     // Eligibility to join
  spotsRemaining: number | null
}
\`\`\`

#### 2. `/api/member/savings-enrollments` (POST)
\`\`\`typescript
// Enroll member in a savings program
Request: {
  program_id: string
  member_id: string
  organization_id: string
  enrolled_amount: number
  target_amount?: number | null
}

Process:
1. Validates member session
2. Checks wallet balance
3. Verifies no duplicate enrollment
4. Deducts from wallet
5. Creates enrollment record
6. Records contribution
7. Updates program participant count
8. Returns enrollment confirmation
\`\`\`

## User Experience Flow

### 1. Discovering Programs

**Browse Programs Tab** displays all available savings programs with:
- Program name and description
- Contribution requirements (min/max, frequency)
- Interest rates and benefits
- Duration and lock-in periods
- Current participation stats
- Enrollment status badges

**Visual Indicators:**
- ✅ **Green Badge**: "Enrolled" - Member already joined
- 🔴 **Gray Badge**: "Full" - No spots available
- ⚠️ **Alert**: "Only X spots remaining!" - Low availability warning

### 2. Evaluating Programs

**Details Dialog** provides comprehensive information:
- **Contribution Details**: Frequency, min/max amounts, interest rates
- **Program Terms**: Duration, lock-in period
- **Participation Info**: Current/max participants, spots remaining, progress bar
- **Maturity Benefits**: Program-specific benefits and rewards

### 3. Joining Programs

**Enrollment Dialog** guides members through:
1. **Program Summary**: Quick review of key terms
2. **Wallet Balance Display**: Available funds
3. **Initial Contribution**: Required minimum amount
4. **Personal Target** (Optional): Set individual savings goal
5. **Lock-in Warning**: Clear notice if applicable
6. **Confirmation**: Immediate enrollment with wallet deduction

**Validation:**
- Minimum contribution enforcement
- Maximum contribution limits
- Wallet balance verification
- Duplicate enrollment prevention
- Capacity checking

### 4. Managing Enrollments

**My Enrollments Tab** shows:
- Active program enrollments
- Contribution history
- Progress toward personal targets
- Quick contribution actions
- Enrollment status tracking

## Key Features

### Real-Time Updates
- Programs refresh on tab focus
- Enrollment status updates immediately
- Participant counts sync automatically
- Cache-busting prevents stale data

### Security & Authorization
- Session-based authentication via JWT
- Member ID verification on all requests
- Cross-member access prevention
- Organization scoping

### User-Friendly Design
- Clean card-based layout
- Color-coded frequency badges
- Progress bars for visual tracking
- Responsive grid system
- Contextual alerts and warnings

### Financial Safeguards
- Wallet balance validation
- Contribution limit enforcement
- Clear transaction confirmations
- Detailed error messaging

## Program Attributes Displayed

### Essential Information
| Attribute | Display | Purpose |
|-----------|---------|---------|
| Name | Card title | Program identification |
| Description | Card subtitle | Program purpose |
| Contribution Frequency | Badge | Payment schedule |
| Min/Max Contribution | Currency format | Required amounts |
| Interest Rate | Percentage | Earnings potential |
| Duration | Months | Time commitment |
| Lock-in Period | Days | Withdrawal restrictions |
| Participants | Ratio | Capacity status |

### Computed Values
- **Spots Remaining**: `max_participants - current_participants`
- **Enrollment Status**: Based on member's active enrollments
- **Join Eligibility**: `!isEnrolled && !isFull`
- **Progress**: `(current / target) * 100`

## Technical Implementation

### Authentication Flow
\`\`\`typescript
1. Get member session via getMemberSession()
2. Verify session.memberId exists
3. Fetch member's organization_id
4. Scope all queries to organization
5. Check enrollment status per program
\`\`\`

### Enrollment Transaction
\`\`\`typescript
1. Validate contribution amount
2. Check wallet balance (member_wallets table)
3. Create enrollment record (member_program_enrollments)
4. Record contribution (savings_contributions)
5. Deduct from wallet (atomic update)
6. Log transaction (transactions table)
7. Increment program participants
8. Return success confirmation
\`\`\`

### State Management
- Component-level state with hooks
- Automatic refresh on success
- Toast notifications for feedback
- Loading states during API calls
- Error handling with user-friendly messages

## Best Practices

### For Developers
1. Always use `createAdminClient()` for wallet operations
2. Implement atomic transactions for financial operations
3. Validate all monetary inputs on both client and server
4. Use cache-busting for critical financial data
5. Provide clear, actionable error messages

### For Cooperative Administrators
1. Set clear minimum/maximum contributions
2. Define realistic participant limits
3. Write descriptive program benefits
4. Use appropriate lock-in periods
5. Monitor program fill rates

### For Members
1. Review all program terms before joining
2. Understand lock-in period implications
3. Set realistic personal targets
4. Maintain adequate wallet balance
5. Track enrollments regularly

## Error Handling

### Common Errors & Solutions

| Error | Cause | Solution |
|-------|-------|----------|
| "Insufficient wallet balance" | Not enough funds | Add funds to wallet |
| "Already enrolled" | Duplicate enrollment attempt | View "My Enrollments" tab |
| "Program is full" | No capacity remaining | Wait or join different program |
| "Below minimum contribution" | Amount too low | Enter higher amount |
| "Unauthorized" | Session expired | Re-login |

## Future Enhancements

1. **Auto-contribution**: Scheduled automatic contributions
2. **Program recommendations**: AI-based suggestions
3. **Contribution reminders**: Email/SMS notifications
4. **Progress sharing**: Social features for motivation
5. **Withdrawal requests**: Structured withdrawal process
6. **Program reviews**: Member feedback system
7. **Historical analytics**: Contribution trends and insights

## Testing Checklist

### Functional Tests
- [ ] Browse programs loads correctly
- [ ] Enrollment dialog opens with correct data
- [ ] Wallet balance validates before enrollment
- [ ] Duplicate enrollment prevented
- [ ] Full program cannot be joined
- [ ] Personal target saves correctly
- [ ] Enrollment updates all tables
- [ ] Participant count increments
- [ ] Success notification displays
- [ ] Tabs switch without data loss

### Edge Cases
- [ ] Zero wallet balance
- [ ] Exact minimum contribution
- [ ] Exact maximum contribution
- [ ] Last spot in program
- [ ] Concurrent enrollments
- [ ] Network errors
- [ ] Session expiration mid-enrollment

## Conclusion

The member savings programs interface provides a complete, secure, and user-friendly experience for discovering and participating in cooperative savings initiatives. The clear separation between browsing programs, managing personal savings, and tracking enrollments ensures members can effectively manage their financial goals.
